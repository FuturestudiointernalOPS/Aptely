import { Request, Response } from "express";
import { supabaseAdmin } from "@/config/supabase";
import { AppError } from "@/middleware/error.middleware";
import { asyncHandler } from "@/utils/helpers";
import {
  derivePublicOfferFieldsFromFullForm,
  deriveRoleFieldsFromFullForm,
  isRoleOpenForApplications,
} from "./role-form.mapper";

const PAGE_SIZE = 20;
// Upper bound on rows scanned when search filters are applied in memory.
const MAX_FILTERED_SCAN = 1000;

export const discoverRoles = asyncHandler(async (req: Request, res: Response) => {
  const q        = typeof req.query.q        === "string" ? req.query.q.trim()        : "";
  const location = typeof req.query.location === "string" ? req.query.location.trim() : "";
  const type     = typeof req.query.type     === "string" ? req.query.type.trim()     : "";
  const page     = Math.max(1, parseInt(String(req.query.page ?? "1"), 10));
  const offset   = (page - 1) * PAGE_SIZE;

  // Title/location/type live in role_dna.full_form_json (JSONB), so filters run
  // in memory. They must run BEFORE pagination: filtering a single page made a
  // published job unfindable as soon as it was not on the current page, and the
  // total ignored the filters.
  const hasFilters = Boolean(q || location || type);
  let rolesQuery = supabaseAdmin
    .from("roles")
    .select("id, share_link, created_at, role_dna(full_form_json), institution:institutions(name, logo_url)", { count: "exact" })
    .eq("status", "ACTIVE")
    .order("created_at", { ascending: false });
  rolesQuery = hasFilters
    ? rolesQuery.range(0, MAX_FILTERED_SCAN - 1)
    : rolesQuery.range(offset, offset + PAGE_SIZE - 1);
  const { data: rows, error, count } = await rolesQuery;

  if (error) throw new AppError(500, "Failed to fetch roles");

  // Derive fields and filter in-memory (full_form_json lives in JSONB)
  let results = (rows ?? []).map((row: any) => {
    const roleDna  = Array.isArray(row.role_dna) ? row.role_dna[0] : row.role_dna;
    const fullForm = roleDna?.full_form_json ?? {};
    const derived  = deriveRoleFieldsFromFullForm(fullForm);
    const inst     = Array.isArray(row.institution) ? row.institution[0] : row.institution;
    return {
      id:               row.id,
      share_link:       row.share_link,
      created_at:       row.created_at,
      title:            derived.title,
      description:      derived.description,
      location:         derived.location,
      type:             derived.type,
      institution_name: inst?.name ?? null,
      institution_logo: inst?.logo_url ?? null,
    };
  });

  // Client-side filtering on derived fields
  if (q) {
    const lower = q.toLowerCase();
    results = results.filter(
      (r) =>
        r.title.toLowerCase().includes(lower) ||
        (r.description ?? "").toLowerCase().includes(lower) ||
        (r.institution_name ?? "").toLowerCase().includes(lower)
    );
  }
  if (location) {
    const lower = location.toLowerCase();
    results = results.filter((r) => (r.location ?? "").toLowerCase().includes(lower));
  }
  if (type) {
    const lower = type.toLowerCase();
    results = results.filter((r) => (r.type ?? "").toLowerCase().includes(lower));
  }

  res.status(200).json({
    data: hasFilters ? results.slice(offset, offset + PAGE_SIZE) : results,
    total: hasFilters ? results.length : count ?? 0,
    page,
    pageSize: PAGE_SIZE,
  });
});

export const getPublicRole = asyncHandler(async (req: Request, res: Response) => {
  const { shareLink } = req.params;

  const { data, error } = await supabaseAdmin
    .from("roles")
    .select("id, status, share_link, created_at, end_date, show_salary_on_public_offer, role_dna(full_form_json), institution:institutions(name, logo_url)")
    .eq("share_link", shareLink)
    .eq("status", "ACTIVE")
    .maybeSingle();

  if (error || !data) {
    throw new AppError(404, "Role not found or invalid link");
  }

  const roleDna = Array.isArray((data as any).role_dna) ? (data as any).role_dna[0] : (data as any).role_dna;
  const fullForm = roleDna?.full_form_json || {};
  const derived = deriveRoleFieldsFromFullForm(fullForm);
  const endDate = (data as { end_date?: string | null }).end_date ?? derived.endDate;
  const institution = Array.isArray((data as any).institution)
    ? (data as any).institution[0]
    : (data as any).institution;
  const open = isRoleOpenForApplications(data.status, endDate);
  const publicOffer = derivePublicOfferFieldsFromFullForm(fullForm);
  const showSalary = Boolean((data as { show_salary_on_public_offer?: boolean }).show_salary_on_public_offer);

  // Minimal public DTO — never spread the full role row (compensation/DNA internals).
  res.status(200).json({
    status: "success",
    data: {
      id: data.id,
      share_link: data.share_link,
      created_at: data.created_at,
      status: data.status,
      is_open_for_applications: open,
      title: derived.title,
      description: derived.description,
      location: derived.location,
      type: derived.type,
      end_date: endDate,
      application_form: derived.applicationForm,
      skills: publicOffer.skills,
      work_mode: publicOffer.work_mode,
      success_6_months: publicOffer.success_6_months,
      team_size: publicOffer.team_size,
      reporting_to: publicOffer.reporting_to,
      ...(showSalary && publicOffer.salary_range ? { salary_range: publicOffer.salary_range } : {}),
      institution: institution
        ? { name: institution.name ?? null, logo_url: institution.logo_url ?? null }
        : null,
    },
  });
});
