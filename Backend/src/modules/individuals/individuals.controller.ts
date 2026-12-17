import { Response } from "express";
import { randomBytes } from "crypto";
import { extname } from "path";
import { AuthenticatedRequest } from "@/middleware/auth.middleware";
import { asyncHandler } from "@/utils/helpers";
import { AppError } from "@/middleware/error.middleware";
import { supabaseAdmin } from "@/config/supabase";
import { env } from "@/config/env";
import { uploadFile, STORAGE_BUCKETS, buildStoragePath } from "@/services/storage.service";
import { computeSkillBadges, isVerifiedEndorsement } from "@/modules/vault/vault.rules";
import { ExportSettingsInput, UpsertIndividualProfileInput } from "./individuals.schema";

/** Share links expire after 7 days; rotate via createExportToken. */
const EXPORT_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const CV_CONTENT_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

type TalentIdentity = { links?: { cv?: string | null; cv_path?: string | null } & Record<string, unknown> } & Record<string, unknown>;

async function getIndividualProfileId(userId: string): Promise<string> {
  const { data, error } = await supabaseAdmin
    .from("individual_profiles")
    .select("id")
    .eq("profile_id", userId)
    .maybeSingle();
  if (error) throw new AppError(500, "Failed to access individual profile");
  if (data) return data.id;
  // Auto-create on first access
  const { data: created, error: createErr } = await supabaseAdmin
    .from("individual_profiles")
    .insert({ profile_id: userId })
    .select("id")
    .single();
  if (createErr || !created) throw new AppError(500, "Failed to initialize individual profile");
  return created.id;
}

// ─── GET /individuals/me ──────────────────────────────────────────────────────

export const getMyIndividualProfile = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const profileId = req.user!.id;

    const { data, error } = await supabaseAdmin
      .from("individual_profiles")
      .select("*")
      .eq("profile_id", profileId)
      .maybeSingle();

    if (error) throw new AppError(500, "Failed to fetch individual profile");

    // Surface the CV the candidate already uploaded via a public application
    // (stored in talent_dna identity links) so forms can prefill instead of
    // asking for the same file again.
    const { data: dna } = await supabaseAdmin
      .from("talent_dna")
      .select("talent_identity")
      .eq("candidate_id", profileId)
      .maybeSingle();
    const identity = (dna?.talent_identity ?? {}) as { links?: { cv?: string; cv_path?: string } };
    // Generate a fresh signed URL from stored path (stored URL expires after 1h)
    let cvUrl: string | null = null;
    if (identity.links?.cv_path) {
      try {
        const { data: signed, error: signErr } = await supabaseAdmin.storage
          .from(STORAGE_BUCKETS.DOCUMENTS)
          .createSignedUrl(identity.links.cv_path, 7 * 24 * 60 * 60); // 7 days
        if (signErr) {
          console.warn("[getMyProfile] sign error:", signErr.message);
        }
        cvUrl = signed?.signedUrl || identity.links.cv || null;
      } catch (err: any) {
        console.warn("[getMyProfile] sign exception:", err?.message);
        cvUrl = identity.links?.cv ?? null;
      }
    } else {
      cvUrl = identity.links?.cv ?? null;
    }

    res.status(200).json({ data: data ? { ...data, cv_url: cvUrl } : (cvUrl ? { cv_url: cvUrl } : null) });
  }
);

// ─── PUT /individuals/me — Upsert ─────────────────────────────────────────────

// ─── POST /individuals/me/upload-cv ───────────────────────────────────────────

export const uploadCv = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const candidateId = req.user!.id;
    const file = (req as unknown as { file?: Express.Multer.File }).file;
    if (!file) throw new AppError(400, "No file provided");

    const allowedMimes = ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
    if (!allowedMimes.includes(file.mimetype)) {
      throw new AppError(415, "Only PDF and Word documents are allowed");
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new AppError(413, "File exceeds 10 MB limit");
    }

    const cleanName = file.originalname.replace(/[^a-zA-Z0-9.\-]/g, "_");
    const path = buildStoragePath(candidateId, `cv-${Date.now()}-${cleanName}`);
    const uploadResult = await uploadFile(STORAGE_BUCKETS.DOCUMENTS, path, file.buffer, file.mimetype);

    // Store CV path in talent_dna (we'll generate fresh signed URLs on read)
    const { data: existing } = await supabaseAdmin
      .from("talent_dna")
      .select("talent_identity")
      .eq("candidate_id", candidateId)
      .maybeSingle();

    const currentIdentity = (existing?.talent_identity ?? {}) as { links?: { cv?: string; cv_path?: string } };
    const updatedIdentity = {
      ...currentIdentity,
      links: { ...(currentIdentity.links || {}), cv: uploadResult.url, cv_path: uploadResult.path },
    };

    await supabaseAdmin
      .from("talent_dna")
      .upsert({ candidate_id: candidateId, talent_identity: updatedIdentity }, { onConflict: "candidate_id" });

    res.status(200).json({ data: { cv_url: uploadResult.url } });
  }
);

// ─── DELETE /individuals/me/cv ───────────────────────────────────────────────

export const deleteCv = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const candidateId = req.user!.id;

    const { data: existing } = await supabaseAdmin
      .from("talent_dna")
      .select("talent_identity")
      .eq("candidate_id", candidateId)
      .maybeSingle();

    if (existing) {
      const currentIdentity = (existing.talent_identity ?? {}) as { links?: { cv?: string; cv_path?: string } };
      const updatedIdentity = {
        ...currentIdentity,
        links: { ...(currentIdentity.links || {}), cv: null, cv_path: null },
      };
      await supabaseAdmin
        .from("talent_dna")
        .upsert({ candidate_id: candidateId, talent_identity: updatedIdentity }, { onConflict: "candidate_id" });
    }

    res.status(200).json({ data: { ok: true } });
  }
);

export const upsertMyIndividualProfile = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const profileId = req.user!.id;
    const body = req.body as UpsertIndividualProfileInput;

    const payload: Record<string, unknown> = { profile_id: profileId };
    if (body.headline !== undefined) payload["headline"] = body.headline;
    if (body.bio !== undefined) payload["bio"] = body.bio;
    if (body.location !== undefined) payload["location"] = body.location;
    if (body.website_url !== undefined) payload["website_url"] = body.website_url || null;
    if (body.linkedin_url !== undefined) payload["linkedin_url"] = body.linkedin_url || null;
    if (body.github_url !== undefined) payload["github_url"] = body.github_url || null;
    if (body.availability !== undefined) payload["availability"] = body.availability;
    if (body.skills !== undefined) payload["skills"] = body.skills;
    if (body.experience !== undefined) payload["experience"] = body.experience;
    if (body.education !== undefined) payload["education"] = body.education;
    if (body.certifications !== undefined) payload["certifications"] = body.certifications;
    if (body.languages !== undefined) payload["languages"] = body.languages;

    const { data, error } = await supabaseAdmin
      .from("individual_profiles")
      .upsert(payload, { onConflict: "profile_id" })
      .select("*")
      .single();

    if (error || !data) throw new AppError(500, "Failed to save individual profile");

    res.status(200).json({ data });
  }
);

// ─── GET /individuals/me/applications ─────────────────────────────────────────

export const getMyApplications = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const profileId = req.user!.id;

    const { data, error } = await supabaseAdmin
      .from("applications")
      .select(`
        id,
        status,
        created_at,
        updated_at,
        match_score,
        rejection_feedback_json,
        roles (
          id,
          role_dna (full_form_json),
          institutions (name, logo_url)
        ),
        interviews ( id, status, scheduled_at )
      `)
      .eq("candidate_id", profileId)
      .order("updated_at", { ascending: false });

    if (error) throw new AppError(500, "Failed to fetch applications");

    const applications = (data ?? []).map((app) => {
      const rolesAssoc = app.roles as unknown as {
        id: string;
        role_dna?: Array<{ full_form_json?: Record<string, unknown> }> | { full_form_json?: Record<string, unknown> };
        institutions?: { name: string; logo_url?: string };
      } | null;
      const dna = Array.isArray(rolesAssoc?.role_dna) ? rolesAssoc?.role_dna[0] : rolesAssoc?.role_dna;
      const roleTitle = (dna?.full_form_json?.["title"] as string | undefined) ?? "Untitled Role";

      const interviewAssoc = app.interviews as unknown as Array<{ id: string; status: string; scheduled_at?: string | null }> | { id: string; status: string; scheduled_at?: string | null } | null;
      // An application can have several interviews (e.g. technical + culture):
      // expose them all, ordered by date, instead of only the first one.
      const interviews = (Array.isArray(interviewAssoc) ? interviewAssoc : interviewAssoc ? [interviewAssoc] : [])
        .slice()
        .sort((x, y) => (x.scheduled_at ?? "").localeCompare(y.scheduled_at ?? ""));
      const interview = interviews[0] ?? null;

      return {
        id: app.id,
        status: app.status,
        created_at: app.created_at,
        updated_at: app.updated_at,
        matching_score: app.match_score,
        rejection_feedback: (app as any).rejection_feedback_json ?? null,
        interview_id: interview?.id ?? null,
        interview_status: interview?.status ?? null,
        interview_scheduled_at: interview?.scheduled_at ?? null,
        interviews: interviews.map((i) => ({ id: i.id, status: i.status, scheduled_at: i.scheduled_at ?? null })),
        role: {
          id: rolesAssoc?.id ?? null,
          title: roleTitle,
          institution_name: rolesAssoc?.institutions?.name ?? null,
          institution_logo: rolesAssoc?.institutions?.logo_url ?? null,
        },
      };
    });

    res.status(200).json({ data: applications });
  }
);

// ─── GET /individuals/me/applications/:appId/interview ───────────────────────

export const getMyApplicationInterview = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const profileId = req.user!.id;
    const appId = req.params["appId"] as string;

    // Verify application belongs to this candidate
    const { data: app, error: appErr } = await supabaseAdmin
      .from("applications")
      .select("id")
      .eq("id", appId)
      .eq("candidate_id", profileId)
      .maybeSingle();

    if (appErr || !app) throw new AppError(404, "Application not found");

    const { data, error } = await supabaseAdmin
      .from("interviews")
      .select(`
        id,
        status,
        scheduled_at,
        duration_minutes,
        timezone,
        meeting_provider,
        meeting_link,
        meeting_location,
        booking_token,
        interview_participants ( user_id, role, profiles!user_id ( full_name ) ),
        interviewers ( user_id, role, profiles ( full_name ) )
      `)
      .eq("application_id", appId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw new AppError(500, "Failed to fetch interview");
    if (!data) { res.status(200).json({ data: null }); return; }

    type ParticipantRow = { user_id: string; role: string; profiles?: { full_name: string } | Array<{ full_name: string }> | null };
    const participants = (data.interview_participants as unknown as ParticipantRow[] | undefined) ?? [];
    const legacyIvs = (data.interviewers as unknown as ParticipantRow[] | undefined) ?? [];
    const ivs = participants.length > 0 ? participants : legacyIvs;

    res.status(200).json({
      data: {
        id: data.id,
        status: data.status,
        scheduled_at: data.scheduled_at,
        duration_minutes: data.duration_minutes,
        timezone: data.timezone,
        meeting_provider: data.meeting_provider,
        meeting_link: data.meeting_link,
        meeting_location: data.meeting_location,
        booking_token: data.booking_token,
        interviewers: ivs.map((iv) => {
          const prof = Array.isArray(iv.profiles) ? iv.profiles[0] : iv.profiles;
          return {
            name: prof?.full_name ?? "Interviewer",
            role: iv.role,
          };
        }),
      },
    });
  }
);

// ─── GET /individuals/me/offers ───────────────────────────────────────────────

export const getMyOffers = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const profileId = req.user!.id;

    const { data, error } = await supabaseAdmin
      .from("offers")
      .select(`
        id, status, current_version, created_at, updated_at,
        applications!inner (
          id, candidate_id,
          roles ( role_dna ( full_form_json ), institutions ( name ) )
        ),
        offer_versions ( version_no, payload_json, created_at )
      `)
      .eq("applications.candidate_id", profileId)
      .in("status", ["SENT", "ACCEPTED", "REJECTED"])
      .order("updated_at", { ascending: false });

    if (error) throw new AppError(500, "Failed to fetch offers");

    const offers = (data ?? []).map((o) => {
      const appAssoc = o.applications as unknown as {
        id: string;
        candidate_id: string;
        roles?: { role_dna?: Array<{ full_form_json?: Record<string, unknown> }> | { full_form_json?: Record<string, unknown> }; institutions?: { name: string } } | Array<{ role_dna?: Array<{ full_form_json?: Record<string, unknown> }> | { full_form_json?: Record<string, unknown> }; institutions?: { name: string } }>;
      } | null;
      const rolesAssoc = Array.isArray(appAssoc?.roles) ? appAssoc?.roles[0] : appAssoc?.roles;
      const dna = Array.isArray(rolesAssoc?.role_dna) ? rolesAssoc?.role_dna[0] : rolesAssoc?.role_dna;
      const roleTitle = (dna?.full_form_json?.["title"] as string | undefined) ?? "Untitled Role";
      const versions = (o.offer_versions as unknown as Array<{ version_no: number; payload_json: Record<string, unknown>; created_at: string }>) ?? [];
      const latest = versions.sort((a, b) => b.version_no - a.version_no)[0] ?? null;

      return {
        id: o.id,
        status: o.status,
        application_id: appAssoc?.id ?? null,
        role_title: roleTitle,
        institution_name: rolesAssoc?.institutions?.name ?? null,
        payload: latest?.payload_json ?? {},
        created_at: o.created_at,
        updated_at: o.updated_at,
      };
    });

    res.status(200).json({ data: offers });
  }
);

// ─── GET /individuals/me/offers/:offerId ──────────────────────────────────────

export const getMyOffer = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const profileId = req.user!.id;
    const offerId = req.params["offerId"] as string;

    const { data, error } = await supabaseAdmin
      .from("offers")
      .select(`
        id, status, current_version, created_at, updated_at,
        applications!inner ( id, candidate_id, roles ( role_dna ( full_form_json ), institutions ( name ) ) ),
        offer_versions ( version_no, payload_json, change_reason, created_at ),
        offer_negotiations ( id, actor_type, proposed_payload_json, message, status, created_at )
      `)
      .eq("id", offerId)
      .eq("applications.candidate_id", profileId)
      .maybeSingle();

    if (error || !data) throw new AppError(404, "Offer not found");

    res.status(200).json({ data });
  }
);

// ─── Public profile link (Capability Record) ─────────────────────────────────

interface ExportTokenRow {
  token: string;
  expires_at: string;
  include_cv?: boolean | null;
}

function exportLinkPayload(row: ExportTokenRow | null) {
  if (!row || new Date(row.expires_at).getTime() <= Date.now()) return { active: false };
  return {
    active: true,
    token: row.token,
    share_url: `${env.FRONTEND_URL}/public/profile/${row.token}`,
    expires_at: row.expires_at,
    include_cv: Boolean(row.include_cv),
  };
}

// ─── GET /individuals/me/export ───────────────────────────────────────────────

export const getExportToken = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const individualId = await getIndividualProfileId(req.user!.id);

    const { data, error } = await supabaseAdmin
      .from("profile_export_tokens")
      .select("token, expires_at, include_cv")
      .eq("individual_profile_id", individualId)
      .maybeSingle();

    if (error) throw new AppError(500, "Failed to fetch export token");
    res.status(200).json({ data: exportLinkPayload(data) });
  }
);

// ─── POST /individuals/me/export — create shareable Capability Record token ───

export const createExportToken = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const userId = req.user!.id;
    const individualId = await getIndividualProfileId(userId);

    const expiresAt = new Date(Date.now() + EXPORT_TOKEN_TTL_MS).toISOString();
    // A fresh token on every call: regenerating the link invalidates the previous one.
    const { data, error } = await supabaseAdmin
      .from("profile_export_tokens")
      .upsert(
        { individual_profile_id: individualId, token: randomBytes(24).toString("hex"), expires_at: expiresAt },
        { onConflict: "individual_profile_id" }
      )
      .select("token, expires_at, include_cv")
      .single();

    if (error || !data) throw new AppError(500, "Failed to create export token");
    res.status(200).json({ data: exportLinkPayload(data) });
  }
);

// ─── PATCH /individuals/me/export ─────────────────────────────────────────────

export const updateExportSettings = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const individualId = await getIndividualProfileId(req.user!.id);
    const body = req.body as ExportSettingsInput;

    const { data, error } = await supabaseAdmin
      .from("profile_export_tokens")
      .update({ include_cv: body.include_cv })
      .eq("individual_profile_id", individualId)
      .select("token, expires_at, include_cv")
      .maybeSingle();

    if (error) throw new AppError(500, "Failed to update export settings");
    if (!data) throw new AppError(404, "No public profile link");
    res.status(200).json({ data: exportLinkPayload(data) });
  }
);

// ─── DELETE /individuals/me/export ────────────────────────────────────────────

export const revokeExportToken = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const individualId = await getIndividualProfileId(req.user!.id);

    const { error } = await supabaseAdmin
      .from("profile_export_tokens")
      .delete()
      .eq("individual_profile_id", individualId);

    if (error) throw new AppError(500, "Failed to revoke export token");
    res.status(200).json({ data: { active: false } });
  }
);

async function resolvePublicToken(token: string) {
  const { data: tokenRow, error: tokenErr } = await supabaseAdmin
    .from("profile_export_tokens")
    .select("individual_profile_id, expires_at, include_cv")
    .eq("token", token)
    .maybeSingle();

  if (tokenErr || !tokenRow) throw new AppError(404, "Profile link not found");
  if (tokenRow.expires_at && new Date(tokenRow.expires_at).getTime() <= Date.now()) {
    throw new AppError(410, "Profile link has expired");
  }
  return tokenRow as { individual_profile_id: string; expires_at: string; include_cv?: boolean | null };
}

async function findCvPath(userId: string | undefined): Promise<string | null> {
  if (!userId) return null;
  const { data: dna } = await supabaseAdmin
    .from("talent_dna")
    .select("talent_identity")
    .eq("candidate_id", userId)
    .maybeSingle();
  return ((dna?.talent_identity ?? {}) as TalentIdentity).links?.cv_path ?? null;
}

// ─── GET /public/profile/:token — public Capability Record ───────────────────

export const getPublicProfile = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const tokenRow = await resolvePublicToken(req.params["token"] as string);
    const individualId = tokenRow.individual_profile_id;

    const [profileRes, proofsRes, evidenceRes, endorsementsRes] = await Promise.all([
      supabaseAdmin.from("individual_profiles").select("profile_id, headline, bio, location, availability, skills, experience, education, certifications, languages, website_url, linkedin_url, github_url").eq("id", individualId).maybeSingle(),
      supabaseAdmin.from("skill_proofs").select("skill_name, proof_type, title, description, link_url, created_at").eq("individual_profile_id", individualId).order("created_at", { ascending: false }),
      supabaseAdmin.from("work_evidence").select("title, problem, tools, result, impact_score, created_at").eq("individual_profile_id", individualId).order("created_at", { ascending: false }),
      supabaseAdmin.from("endorsements").select("dimension, rating, comment, submitted_at, email_sent_at").eq("individual_profile_id", individualId).eq("status", "SUBMITTED").order("submitted_at", { ascending: false }),
    ]);

    const { profile_id: userId, ...profile } = (profileRes.data ?? {}) as Record<string, unknown> & { profile_id?: string };
    const proofs = (proofsRes.data ?? []) as Array<{
      skill_name: string;
      proof_type: string;
      title: string;
      description?: string | null;
      link_url?: string | null;
      created_at?: string;
    }>;
    const endorsements = ((endorsementsRes.data ?? []) as Array<{
      dimension: string;
      rating: number | null;
      comment: string | null;
      submitted_at: string | null;
      email_sent_at?: string | null;
    }>).map((e) => ({ ...e, status: "SUBMITTED" }));

    const hasCv = Boolean(tokenRow.include_cv) && Boolean(await findCvPath(userId));

    res.status(200).json({
      data: {
        profile,
        badges: computeSkillBadges(proofs, endorsements),
        skill_proofs: proofs.map((p) => ({
          skill_name: p.skill_name,
          proof_type: p.proof_type,
          title: p.title,
          description: p.description ?? null,
          link_url: p.proof_type === "LINK" ? p.link_url ?? null : null,
          created_at: p.created_at,
        })),
        work_evidence: evidenceRes.data ?? [],
        endorsements: endorsements.map((e) => ({
          dimension: e.dimension,
          rating: e.rating,
          comment: e.comment,
          submitted_at: e.submitted_at,
          verified: isVerifiedEndorsement(e),
        })),
        has_cv: hasCv,
      },
    });
  }
);

// ─── GET /public/profile/:token/cv — CV download, only if the candidate opted in ─

export const getPublicProfileCv = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const tokenRow = await resolvePublicToken(req.params["token"] as string);
    if (!tokenRow.include_cv) throw new AppError(404, "CV not available");

    const { data: individual } = await supabaseAdmin
      .from("individual_profiles")
      .select("profile_id")
      .eq("id", tokenRow.individual_profile_id)
      .maybeSingle();
    const cvPath = await findCvPath(individual?.profile_id);
    if (!cvPath) throw new AppError(404, "CV not available");

    const { data: file, error } = await supabaseAdmin.storage.from(STORAGE_BUCKETS.DOCUMENTS).download(cvPath);
    if (error || !file) throw new AppError(404, "CV not available");

    const ext = extname(cvPath).toLowerCase();
    const contentType = CV_CONTENT_TYPES[ext] ?? "application/octet-stream";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `attachment; filename="cv${CV_CONTENT_TYPES[ext] ? ext : ""}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.status(200).send(Buffer.from(await file.arrayBuffer()));
  }
);

// ─── GET /individuals/me/data-export — RGPD export of the caller's own data ──

export const exportMyData = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const userId = req.user!.id;

    const [accountRes, individualRes, dnaRes, applicationsRes] = await Promise.all([
      supabaseAdmin.from("profiles").select("email, full_name, avatar_url, created_at").eq("id", userId).maybeSingle(),
      supabaseAdmin.from("individual_profiles").select("*").eq("profile_id", userId).maybeSingle(),
      supabaseAdmin.from("talent_dna").select("*").eq("candidate_id", userId).maybeSingle(),
      supabaseAdmin
        .from("applications")
        .select(`
          id, status, created_at, updated_at, match_score, answers, rejection_feedback_json,
          roles ( role_dna ( full_form_json ), institutions ( name ) ),
          interviews ( status, scheduled_at ),
          application_documents ( file_name, file_type, uploaded_at )
        `)
        .eq("candidate_id", userId)
        .order("created_at", { ascending: false }),
    ]);

    if (accountRes.error || individualRes.error || dnaRes.error || applicationsRes.error) {
      throw new AppError(500, "Failed to export data");
    }

    const individualId = (individualRes.data as { id?: string } | null)?.id;
    let vault: Record<string, unknown> = { skill_proofs: [], work_evidence: [], references: [] };
    let endorsements: unknown[] = [];
    let publicLink: unknown = null;
    if (individualId) {
      const [proofsRes, evidenceRes, referencesRes, endorsementsRes, linkRes] = await Promise.all([
        supabaseAdmin.from("skill_proofs").select("skill_name, proof_type, title, description, link_url, file_url, created_at").eq("individual_profile_id", individualId),
        supabaseAdmin.from("work_evidence").select("title, problem, tools, result, impact_score, created_at").eq("individual_profile_id", individualId),
        supabaseAdmin.from("vault_references").select("name, email, company, relationship, notes, created_at").eq("individual_profile_id", individualId),
        supabaseAdmin.from("endorsements").select("endorser_email, endorser_name, dimension, rating, comment, status, requested_at, submitted_at").eq("individual_profile_id", individualId),
        supabaseAdmin.from("profile_export_tokens").select("expires_at, include_cv, created_at").eq("individual_profile_id", individualId).maybeSingle(),
      ]);
      if (proofsRes.error || evidenceRes.error || referencesRes.error || endorsementsRes.error || linkRes.error) {
        throw new AppError(500, "Failed to export data");
      }
      vault = {
        skill_proofs: proofsRes.data ?? [],
        work_evidence: evidenceRes.data ?? [],
        references: referencesRes.data ?? [],
      };
      endorsements = endorsementsRes.data ?? [];
      publicLink = linkRes.data ?? null;
    }

    let talentDna: Record<string, unknown> | null = null;
    if (dnaRes.data) {
      const sections = { ...(dnaRes.data as Record<string, unknown>) };
      delete sections["id"];
      delete sections["candidate_id"];
      const identity = (sections["talent_identity"] ?? null) as TalentIdentity | null;
      if (identity?.links) {
        const links = { ...identity.links };
        delete links.cv;
        delete links.cv_path;
        sections["talent_identity"] = { ...identity, links };
      }
      talentDna = sections;
    }

    type ExportedApplication = {
      id: string;
      status: string;
      created_at: string;
      updated_at: string;
      match_score: number | null;
      answers: unknown;
      rejection_feedback_json: unknown;
      roles: unknown;
      interviews: unknown;
      application_documents: unknown;
    };
    const applications = ((applicationsRes.data ?? []) as unknown as ExportedApplication[]).map((app) => {
      const role = (Array.isArray(app.roles) ? app.roles[0] : app.roles) as {
        role_dna?: Array<{ full_form_json?: Record<string, unknown> }> | { full_form_json?: Record<string, unknown> };
        institutions?: { name: string } | Array<{ name: string }>;
      } | null;
      const dna = Array.isArray(role?.role_dna) ? role?.role_dna[0] : role?.role_dna;
      const institution = Array.isArray(role?.institutions) ? role?.institutions[0] : role?.institutions;
      return {
        id: app.id,
        status: app.status,
        created_at: app.created_at,
        updated_at: app.updated_at,
        match_score: app.match_score,
        answers: app.answers ?? null,
        rejection_feedback: app.rejection_feedback_json ?? null,
        role_title: (dna?.full_form_json?.["title"] as string | undefined) ?? null,
        institution_name: institution?.name ?? null,
        interviews: app.interviews ?? [],
        documents: app.application_documents ?? [],
      };
    });

    res.status(200).json({
      data: {
        exported_at: new Date().toISOString(),
        account: accountRes.data ?? null,
        profile: individualRes.data ?? null,
        talent_dna: talentDna,
        vault,
        endorsements,
        applications,
        public_profile_link: publicLink,
      },
    });
  }
);

// ─── GET /individuals/:userId/profile — HR view of candidate profile ──────────

export const getCandidateProfileForHR = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const targetUserId = req.params["userId"] as string;
    const institutionId = req.user?.institutionId;

    if (!institutionId) {
      throw new AppError(403, "You are not linked to any institution");
    }

    // Scope to the caller's workspace: target must have an application under
    // this institution, or be an active member of it.
    const [appLink, memberLink] = await Promise.all([
      supabaseAdmin
        .from("applications")
        .select("id, roles!inner(institution_id)")
        .eq("candidate_id", targetUserId)
        .eq("roles.institution_id", institutionId)
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from("institution_members")
        .select("id")
        .eq("user_id", targetUserId)
        .eq("institution_id", institutionId)
        .in("status", ["OWNER", "ADMIN", "ACTIVE"])
        .maybeSingle(),
    ]);

    if (!appLink.data && !memberLink.data) {
      throw new AppError(403, "Access denied");
    }

    // Also fetch base profile for name/email
    const [profileRes, baseRes] = await Promise.all([
      supabaseAdmin
        .from("individual_profiles")
        .select("*")
        .eq("profile_id", targetUserId)
        .maybeSingle(),
      supabaseAdmin
        .from("profiles")
        .select("id, full_name, email, avatar_url")
        .eq("id", targetUserId)
        .maybeSingle(),
    ]);

    if (profileRes.error) throw new AppError(500, "Failed to fetch candidate profile");

    res.status(200).json({
      data: {
        ...(profileRes.data ?? {}),
        fullName: baseRes.data?.full_name ?? null,
        email: baseRes.data?.email ?? null,
        avatarUrl: baseRes.data?.avatar_url ?? null,
      }
    });
  }
);
