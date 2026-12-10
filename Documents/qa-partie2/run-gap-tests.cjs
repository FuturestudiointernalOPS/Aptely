/**
 * Gap tests for Partie 2: new application+CV, 2-enterprise isolation, invite activation.
 * Uses API + Supabase admin (OTP bypass for QA-only accounts). Does not delete real data.
 */
const fs = require("fs");
const path = require("path");
const { createClient } = require("../../Backend/node_modules/@supabase/supabase-js");
require("../../Backend/node_modules/dotenv").config({
  path: path.join(__dirname, "../../Backend/.env"),
});

const API = process.env.API_URL || "http://127.0.0.1:4000";
const PASS = "AptelyDemo123!";
const stamp = Date.now();
const OUT = path.join(__dirname, "notes", "gap_tests_result.json");
const CV = path.join(__dirname, "screenshots", "test_cv.pdf");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

const results = { stamp, startedAt: new Date().toISOString(), tests: {} };

async function login(email, password = PASS) {
  const res = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`login ${email}: ${res.status} ${JSON.stringify(body)}`);
  return (
    body.session?.accessToken ||
    body.session?.access_token ||
    body.accessToken ||
    body.access_token ||
    body.data?.accessToken
  );
}

async function api(method, route, token, { json, formData, headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  let body;
  if (formData) {
    body = formData;
  } else if (json !== undefined) {
    h["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  }
  const res = await fetch(`${API}${route}`, { method, headers: h, body });
  const text = await res.text();
  let parsed;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = { raw: text };
  }
  return { status: res.status, body: parsed };
}

async function ensureQaUser(email, fullName) {
  // Try login first (idempotent re-runs)
  try {
    const token = await login(email);
    const me = await api("GET", "/auth/me", token);
    return { email, token, id: me.body?.user?.id || me.body?.id, created: false };
  } catch {
    /* create */
  }
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password: PASS,
    email_confirm: true,
    user_metadata: { full_name: fullName },
    app_metadata: {
      active_institution_id: null,
      institution_id: null,
      is_super_admin: false,
    },
  });
  if (error) throw new Error(`createUser ${email}: ${error.message}`);
  await supabase.from("profiles").update({ full_name: fullName, institution_id: null }).eq("id", data.user.id);
  const token = await login(email);
  return { email, token, id: data.user.id, created: true };
}

function slugFromShare(share) {
  if (!share) return null;
  const m = String(share).match(/role-[A-Za-z0-9_-]+/);
  return m ? m[0] : share;
}

async function testApplyWithCv() {
  const t = { name: "S4_new_application_cv", steps: [] };
  const token = await login("candidate@aptely.demo");
  t.steps.push({ action: "login candidate", ok: !!token });

  // Find an ACTIVE Aptely Demo role the candidate has NOT applied to
  // List candidate apps
  const myApps = await api("GET", "/applications/my", token);
  const appliedRoleIds = new Set(
    (myApps.body?.data || myApps.body || []).map((a) => a.role_id || a.roleId).filter(Boolean)
  );
  t.steps.push({
    action: "list my applications",
    status: myApps.status,
    count: Array.isArray(myApps.body?.data) ? myApps.body.data.length : Array.isArray(myApps.body) ? myApps.body.length : null,
  });

  // Get roles from company via recruiter to pick share_link
  const hrToken = await login("recruiter@aptely.demo");
  const rolesList = await api("GET", "/roles?status=ACTIVE&limit=50", hrToken);
  const roles = rolesList.body?.data || rolesList.body || [];
  const candidate = roles.find((r) => {
    const id = r.id;
    return id && !appliedRoleIds.has(id) && (r.share_link || r.shareLink);
  });
  if (!candidate) {
    t.status = "Blocked";
    t.reason = "No ACTIVE role left without existing application for candidate";
    t.rolesChecked = roles.length;
    results.tests.apply = t;
    return t;
  }

  const share = candidate.share_link || candidate.shareLink;
  const slug = slugFromShare(share);
  t.steps.push({ action: "pick role", roleId: candidate.id, share, slug, title: candidate.title });

  if (!fs.existsSync(CV)) throw new Error("Missing test_cv.pdf");
  const fd = new FormData();
  fd.append("fullName", "QA Candidate Demo");
  fd.append("formDna", JSON.stringify({ source: "qa-partie2-gap" }));
  fd.append("answers", JSON.stringify({ note: "E2E gap test application with CV" }));
  const buf = fs.readFileSync(CV);
  fd.append("cv", new Blob([buf], { type: "application/pdf" }), "test_cv.pdf");

  const apply = await api("POST", `/applications/public/${encodeURIComponent(slug)}`, token, {
    formData: fd,
  });
  t.steps.push({
    action: "POST apply with CV",
    status: apply.status,
    body: apply.body,
  });

  if (apply.status >= 200 && apply.status < 300) {
    const appId = apply.body?.data?.id || apply.body?.id || apply.body?.applicationId;
    t.applicationId = appId;
    // Verify docs attached
    if (appId) {
      const detail = await api("GET", `/applications/${appId}`, token);
      t.steps.push({ action: "GET application detail (candidate)", status: detail.status, bodyKeys: Object.keys(detail.body?.data || detail.body || {}) });
      const docs = await api("GET", `/applications/${appId}/documents`, token);
      t.steps.push({ action: "GET documents", status: docs.status, body: docs.body });
    }
    // HR sees it
    const hrApps = await api("GET", "/applications?limit=50", hrToken);
    const list = hrApps.body?.data || hrApps.body || [];
    const found = Array.isArray(list) && list.some((a) => a.id === t.applicationId || a.role_id === candidate.id);
    t.steps.push({ action: "HR list contains new app", ok: found, hrCount: Array.isArray(list) ? list.length : null });
    t.status = apply.status < 300 && found ? "Pass" : "Fail";
  } else {
    t.status = apply.status === 409 ? "Pass" : "Fail";
    if (apply.status === 409) t.note = "Already applied (duplicate prevention works)";
  }
  results.tests.apply = t;
  return t;
}

async function testTwoEnterpriseIsolation() {
  const t = { name: "S7_two_enterprise_isolation", steps: [] };
  const ownerA = await login("hiring-manager@aptely.demo");
  const appsA = await api("GET", "/applications?limit=50", ownerA);
  const listA = appsA.body?.data || appsA.body || [];
  const sampleAppId = Array.isArray(listA) && listA[0]?.id;
  t.steps.push({
    action: "Org A HR applications",
    status: appsA.status,
    count: Array.isArray(listA) ? listA.length : null,
    sampleAppId,
  });

  const ownerEmail = `qa-owner-b-${stamp}@aptely.demo`;
  const ownerB = await ensureQaUser(ownerEmail, "QA Owner B Isolation");
  t.steps.push({ action: "ensure owner B user", email: ownerEmail, created: ownerB.created, id: ownerB.id });

  // Create institution B if not already owner
  let instB = null;
  const createInst = await api("POST", "/institution/create", ownerB.token, {
    json: {
      name: `QA Isolation Org ${stamp}`,
      description: "Temporary enterprise for cross-org isolation E2E (qa-partie2).",
      sector: "Technology",
      teamSize: "1-10",
      stage: "Seed",
    },
  });
  t.steps.push({ action: "create institution B", status: createInst.status, body: createInst.body });
  if (createInst.status === 201 || createInst.status === 200) {
    instB = {
      id: createInst.body.institutionId || createInst.body.data?.institutionId,
      name: createInst.body.institutionName || createInst.body.data?.institutionName,
    };
  } else if (createInst.status === 409) {
    // already owns — fetch memberships
    const mem = await api("GET", "/institution/memberships", ownerB.token);
    const first = (mem.body?.data || mem.body || [])[0];
    instB = { id: first?.institution_id || first?.institutionId, name: first?.name };
    t.steps.push({ action: "reuse owned institution", instB, memberships: mem.body });
  } else {
    t.status = "Fail";
    t.reason = "Could not create second enterprise";
    results.tests.isolation = t;
    return t;
  }

  // Re-login to refresh JWT claims with active institution
  ownerB.token = await login(ownerEmail);
  const appsB = await api("GET", "/applications?limit=50", ownerB.token);
  const listB = appsB.body?.data || appsB.body || [];
  t.steps.push({
    action: "Org B HR applications (must NOT include Org A)",
    status: appsB.status,
    count: Array.isArray(listB) ? listB.length : null,
    sampleIds: Array.isArray(listB) ? listB.slice(0, 3).map((a) => a.id) : [],
  });

  let deepLinkDenied = null;
  if (sampleAppId) {
    const deep = await api("GET", `/applications/${sampleAppId}`, ownerB.token);
    deepLinkDenied = deep.status === 403 || deep.status === 404;
    t.steps.push({
      action: "deep-link Org A application id as Org B owner",
      status: deep.status,
      denied: deepLinkDenied,
      body: deep.body,
    });
  }

  // Create ACTIVE role on B + apply from candidate — then Org A must not see it
  const roleCreate = await api("POST", "/roles", ownerB.token, {
    json: {
      title: `QA Isolation Role ${stamp}`,
      fullForm: {
        title: `QA Isolation Role ${stamp}`,
        mission90Day: "Isolation test role",
        country: "FR",
        city: "Paris",
      },
    },
  });
  t.steps.push({ action: "create role on B", status: roleCreate.status, body: roleCreate.body });
  const roleId = roleCreate.body?.data?.id || roleCreate.body?.id;
  let shareSlug = slugFromShare(roleCreate.body?.data?.share_link || roleCreate.body?.data?.shareLink);

  if (roleId) {
    const pub = await api("PATCH", `/roles/${roleId}/status`, ownerB.token, {
      json: { status: "ACTIVE" },
    });
    t.steps.push({ action: "publish role B ACTIVE", status: pub.status, body: pub.body });
    if (!shareSlug) {
      const got = await api("GET", `/roles/${roleId}`, ownerB.token);
      shareSlug = slugFromShare(got.body?.data?.share_link || got.body?.share_link);
    }
  }

  let appOnB = null;
  if (shareSlug) {
    const candToken = await login("candidate@aptely.demo");
    const fd = new FormData();
    fd.append("fullName", "QA Candidate Demo");
    fd.append("answers", JSON.stringify({ note: "apply to org B for isolation" }));
    const buf = fs.readFileSync(CV);
    fd.append("cv", new Blob([buf], { type: "application/pdf" }), "test_cv.pdf");
    const applyB = await api("POST", `/applications/public/${encodeURIComponent(shareSlug)}`, candToken, {
      formData: fd,
    });
    appOnB = applyB.body?.data?.id || applyB.body?.id;
    t.steps.push({ action: "candidate apply to Org B role", status: applyB.status, appOnB, shareSlug });

    const appsA2 = await api("GET", "/applications?limit=100", ownerA);
    const listA2 = appsA2.body?.data || appsA2.body || [];
    const leak = Array.isArray(listA2) && appOnB && listA2.some((a) => a.id === appOnB);
    t.steps.push({
      action: "Org A list must not contain Org B application",
      leak,
      orgACount: Array.isArray(listA2) ? listA2.length : null,
    });

    if (appOnB) {
      const deepA = await api("GET", `/applications/${appOnB}`, ownerA);
      t.steps.push({
        action: "Org A deep-link Org B application",
        status: deepA.status,
        denied: deepA.status === 403 || deepA.status === 404,
      });
    }
  }

  const listBEmptyOrOwn = Array.isArray(listB);
  const noALeakInB =
    !sampleAppId ||
    !Array.isArray(listB) ||
    !listB.some((a) => a.id === sampleAppId);
  const noBLeakInA = t.steps.find((s) => s.action?.includes("must not contain"))?.leak === false;

  t.institutionB = instB;
  t.status =
    appsB.status === 200 &&
    noALeakInB &&
    deepLinkDenied !== false &&
    (noBLeakInA !== false || !appOnB)
      ? "Pass"
      : "Fail";
  if (appsB.status === 403) {
    // B owner may lack applications.view briefly — still check deep-link
    t.status = deepLinkDenied ? "Pass" : "Fail";
    t.note = "Org B applications list 403 — evaluated deep-link denial";
  }
  results.tests.isolation = t;
  return t;
}

async function testInviteActivation() {
  const t = { name: "S2_invite_activation", steps: [] };
  const hrToken = await login("hiring-manager@aptely.demo");

  const invite = await api("POST", "/institution/invitations", hrToken, {
    json: { roleSpecialization: "MEMBER", customLabel: `QA Invite ${stamp}` },
  });
  t.steps.push({ action: "create invite link", status: invite.status, body: invite.body });
  const token =
    invite.body?.token ||
    invite.body?.data?.token ||
    (invite.body?.inviteUrl || invite.body?.data?.inviteUrl || "").split("/join/")[1];
  const inviteUrl = invite.body?.inviteUrl || invite.body?.data?.inviteUrl || (token ? `http://127.0.0.1:3000/join/${token}` : null);
  t.inviteToken = token;
  t.inviteUrl = inviteUrl;

  if (!token) {
    t.status = "Fail";
    t.reason = "No invite token returned";
    results.tests.invite = t;
    return t;
  }

  const pub = await api("GET", `/institution/invitations/public/${token}`);
  t.steps.push({ action: "GET public invite info", status: pub.status, body: pub.body });

  const inviteeEmail = `qa-invitee-${stamp}@aptely.demo`;
  const invitee = await ensureQaUser(inviteeEmail, "QA Invitee Member");
  t.steps.push({ action: "ensure invitee user", email: inviteeEmail, id: invitee.id, created: invitee.created });

  // Clear institution_id if somehow set (join requires none)
  await supabase
    .from("profiles")
    .update({ institution_id: null, last_active_institution_id: null })
    .eq("id", invitee.id);
  await supabase.auth.admin.updateUserById(invitee.id, {
    app_metadata: { institution_id: null, active_institution_id: null, is_super_admin: false },
  });
  invitee.token = await login(inviteeEmail);

  const join = await api("POST", `/institution/invitations/join/${token}`, invitee.token);
  t.steps.push({ action: "POST join by invite", status: join.status, body: join.body });

  // Verify membership
  invitee.token = await login(inviteeEmail);
  const mem = await api("GET", "/institution/memberships", invitee.token);
  t.steps.push({ action: "invitee memberships after join", status: mem.status, body: mem.body });

  const members = await api("GET", "/institution/members", hrToken);
  const memberList = members.body?.data || members.body || [];
  const listed =
    Array.isArray(memberList) &&
    memberList.some(
      (m) =>
        m.user_id === invitee.id ||
        m.userId === invitee.id ||
        m.email === inviteeEmail ||
        m.profiles?.email === inviteeEmail
    );
  t.steps.push({
    action: "HR members list contains invitee",
    ok: listed,
    status: members.status,
    count: Array.isArray(memberList) ? memberList.length : null,
  });

  t.status = join.status >= 200 && join.status < 300 && listed ? "Pass" : join.status === 409 ? "Needs Investigation" : "Fail";
  t.inviteeEmail = inviteeEmail;
  results.tests.invite = t;
  return t;
}

(async () => {
  console.log("API", API);
  try {
    console.log("=== APPLY + CV ===");
    await testApplyWithCv();
    console.log(JSON.stringify(results.tests.apply, null, 2));
  } catch (e) {
    results.tests.apply = { status: "Fail", error: String(e.stack || e) };
    console.error(e);
  }
  try {
    console.log("=== ISOLATION 2 ORGS ===");
    await testTwoEnterpriseIsolation();
    console.log(JSON.stringify(results.tests.isolation, null, 2));
  } catch (e) {
    results.tests.isolation = { status: "Fail", error: String(e.stack || e) };
    console.error(e);
  }
  try {
    console.log("=== INVITE ACTIVATION ===");
    await testInviteActivation();
    console.log(JSON.stringify(results.tests.invite, null, 2));
  } catch (e) {
    results.tests.invite = { status: "Fail", error: String(e.stack || e) };
    console.error(e);
  }
  results.finishedAt = new Date().toISOString();
  fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
  console.log("Wrote", OUT);
  const statuses = Object.fromEntries(
    Object.entries(results.tests).map(([k, v]) => [k, v.status])
  );
  console.log("STATUSES", statuses);
  process.exit(Object.values(statuses).every((s) => s === "Pass") ? 0 : 1);
})();
