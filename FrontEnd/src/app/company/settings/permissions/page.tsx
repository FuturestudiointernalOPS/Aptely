"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check } from "lucide-react";
import {
  getHRMembers,
  getInstitutionSettings,
  getRolePermissions,
  updateRolePermissions,
  type HRMember,
  type InstitutionSettings,
  type RolePermissionsMap,
} from "@/lib/api";
import { useAuth, useRequireInstitution } from "@/lib/auth";
import { roleRank, useWorkspace } from "@/lib/workspace";
import { getClientLocale, t } from "@/lib/i18n";
import { ROUTES } from "@/lib/routes";


type MatrixRole = "OWNER" | "ADMIN" | "MEMBER";

// ─── Permission editor metadata ───────────────────────────────────────────────
// Only two company roles exist: Owner (always full, read-only) and HR (configurable by the Owner).
const EDITABLE_ROLES = ["HR_LEAD"] as const;
// All roles shown as tabs (Owner first, read-only).
const ALL_ROLE_TABS = ["OWNER", ...EDITABLE_ROLES] as const;

const ROLE_LABELS: Record<string, { key: string; fallback: string }> = {
  OWNER: { key: "perm.role.owner", fallback: "Owner" },
  ADMIN: { key: "perm.role.owner", fallback: "Owner" },
  HR_LEAD: { key: "perm.role.hr", fallback: "RH" },
};

const PERMISSION_GROUPS: Array<{
  groupKey: string;
  groupFallback: string;
  perms: Array<{ key: string; fallback: string }>;
}> = [
  {
    groupKey: "perm.group.recruitment",
    groupFallback: "Recrutement",
    perms: [
      { key: "applications.view", fallback: "Voir les candidatures" },
      { key: "applications.decide", fallback: "Décider (accepter / refuser)" },
      { key: "interviews.manage", fallback: "Gérer les entretiens" },
      { key: "offers.manage", fallback: "Gérer les offres" },
      { key: "onboarding.manage", fallback: "Gérer l'onboarding" },
      { key: "communications.send", fallback: "Envoyer des communications" },
      { key: "analytics.view", fallback: "Voir les analyses" },
      { key: "roles.create", fallback: "Créer des fiches de poste" },
      { key: "roles.update", fallback: "Modifier des fiches de poste" },
      { key: "roles.delete", fallback: "Supprimer des fiches de poste" },
    ],
  },
  {
    groupKey: "perm.group.team",
    groupFallback: "Équipe & membres",
    perms: [
      { key: "members.view", fallback: "Voir les membres" },
      { key: "members.invite", fallback: "Inviter des membres" },
      { key: "members.remove", fallback: "Retirer / suspendre des membres" },
      { key: "members.roles", fallback: "Gérer les rôles & permissions" },
    ],
  },
  {
    groupKey: "perm.group.settings",
    groupFallback: "Paramètres",
    perms: [
      { key: "settings.edit", fallback: "Modifier les paramètres de l'institution" },
    ],
  },
  {
    groupKey: "perm.group.employees",
    groupFallback: "Employés",
    perms: [
      { key: "employees.view", fallback: "Voir les employés" },
      { key: "employees.manage", fallback: "Gérer les employés" },
    ],
  },
  {
    groupKey: "perm.group.payroll",
    groupFallback: "Paie",
    perms: [
      { key: "payroll.view", fallback: "Voir la paie" },
      { key: "payroll.manage", fallback: "Gérer la paie" },
    ],
  },
];

function roleFromStatus(status: string | null): MatrixRole {
  if (status === "OWNER") return "OWNER";
  if (status === "ADMIN") return "ADMIN";
  return "MEMBER";
}

function getStatusLabel(status: string, translate: (k: string, f: string) => string) {
  switch (status) {
    case "OWNER":
    case "ADMIN":
      return translate("institution.permissions.status.owner", "Owner");
    case "ACTIVE":
    case "MEMBER":
      return translate("institution.permissions.status.member", "Actif");
    case "PENDING":
      return translate("institution.permissions.status.pending", "Pending");
    case "SUSPENDED":
      return translate("institution.permissions.status.suspended", "Suspended");
    default:
      return status;
  }
}

export default function PermissionsMatrixPage() {
  useRequireInstitution();
  const { user } = useAuth();
  const { hasPermission } = useWorkspace();
  const router = useRouter();
  const locale = getClientLocale();
  const translate = (key: string, fallback: string) => t(locale, key, fallback);

  const [institution, setInstitution] = useState<InstitutionSettings | null>(null);
  const [members, setMembers] = useState<HRMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Permission editor state.
  const [matrix, setMatrix] = useState<RolePermissionsMap>({});
  const [selectedRole, setSelectedRole] = useState<string>("HR_LEAD");
  const [dirtyRoles, setDirtyRoles] = useState<Set<string>>(new Set());
  const [savingRole, setSavingRole] = useState<string | null>(null);

  const currentMember = useMemo(
    () => members.find((member) => member.email.toLowerCase() === (user?.email || "").toLowerCase()),
    [members, user?.email]
  );
  const currentRole = roleFromStatus(currentMember?.membershipStatus ?? null);
  // Prefer the actual role (custom label > role_specialization) over the legacy status.
  const currentRoleLabel =
    currentMember?.roleCustomLabel ||
    (currentMember?.roleSpecialization && ROLE_LABELS[currentMember.roleSpecialization]
      ? translate(ROLE_LABELS[currentMember.roleSpecialization].key, ROLE_LABELS[currentMember.roleSpecialization].fallback)
      : getStatusLabel(currentRole, translate));

  // Editing the permission matrix requires members.roles (OWNER/ADMIN by default).
  const canEditPermissions = hasPermission("members.roles");

  // Rank rule (mirrors the backend): only roles strictly below the actor's rank can be
  // configured — an ADMIN cannot rewrite the ADMIN role, i.e. its own permissions.
  const actorRank = useMemo(
    () => roleRank(currentMember?.roleSpecialization ?? currentMember?.membershipStatus ?? null),
    [currentMember]
  );
  // Tabs follow the same rank rule as the backend: only roles strictly below mine are
  // shown (the OWNER tab only to the owner), so an HR lead never sees the admin's rights.
  const visibleRoleTabs = ALL_ROLE_TABS.filter((role) => roleRank(role) < actorRank || (role === "OWNER" && actorRank >= roleRank("OWNER")));
  useEffect(() => {
    if (visibleRoleTabs.length > 0 && !visibleRoleTabs.some((role) => role === selectedRole)) {
      setSelectedRole(visibleRoleTabs[0]);
    }
  }, [visibleRoleTabs, selectedRole]);
  const canEditRole = (role: string) =>
    canEditPermissions && role !== "OWNER" && roleRank(role) < actorRank;

  useEffect(() => {
    const load = async () => {
      try {
        const [memberList, inst, perms] = await Promise.all([
          getHRMembers(),
          getInstitutionSettings(),
          getRolePermissions(),
        ]);
        if (inst.name === "Unknown") {
          router.push(ROUTES.company.settings.onboarding);
          return;
        }
        setMembers(memberList);
        setInstitution(inst);
        setMatrix(perms);
      } catch {
        setFeedback({
          type: "error",
          text: translate("institution.permissions.loadFailed", "Unable to load permissions data."),
        });
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [router]);

  const isPermChecked = (role: string, perm: string): boolean =>
    role === "OWNER" ? true : Boolean(matrix[role]?.[perm]);

  const togglePerm = (role: string, perm: string) => {
    if (!canEditRole(role)) return;
    setMatrix((prev) => ({
      ...prev,
      [role]: { ...(prev[role] ?? {}), [perm]: !prev[role]?.[perm] },
    }));
    setDirtyRoles((prev) => new Set(prev).add(role));
  };

  const handleSavePerms = async (role: string) => {
    if (!canEditRole(role)) return;
    setSavingRole(role);
    const ok = await updateRolePermissions(role, matrix[role] ?? {});
    if (!ok) {
      setFeedback({
        type: "error",
        text: translate("perm.saveFailed", "Échec de l'enregistrement des permissions."),
      });
      setSavingRole(null);
      return;
    }
    setDirtyRoles((prev) => {
      const next = new Set(prev);
      next.delete(role);
      return next;
    });
    setFeedback({ type: "success", text: translate("perm.saved", "Permissions enregistrées.") });
    setSavingRole(null);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in-up">
        <div className="flex items-center gap-3">
          <Link href={ROUTES.company.settings.hr} className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-[var(--text-primary)] font-bold text-xl sm:text-2xl">
              {translate("institution.permissions.title", "Permissions Matrix")}
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              {translate(
                "institution.permissions.subtitle",
                "Clear role rules with explicit owner/admin/member actions."
              )}
            </p>
          </div>
        </div>
        <Link
          href={ROUTES.company.settings.settings}
          className="w-full sm:w-auto text-center px-3 py-2 rounded-xl border border-[var(--border)] text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
        >
          {translate("institution.permissions.goSettings", "Institution settings")}
        </Link>
      </div>

      {institution && (
        <div className="bg-[var(--bg-surface)] border border-[var(--border)] p-5 animate-fade-in-up delay-100">
          <p className="text-xs font-bold uppercase tracking-widest text-[var(--text-muted)] mb-2">
            {translate("institution.permissions.institution", "Institution")}
          </p>
          <p className="text-lg font-bold text-[var(--text-primary)]">{institution.name}</p>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            {translate("institution.permissions.currentRole", "Your current role")}: {currentRoleLabel}
          </p>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl p-3 text-sm font-semibold ${
            feedback.type === "success"
              ? "bg-emerald-400/10 text-emerald-400 border border-emerald-400/20"
              : "bg-red-400/10 text-red-400 border border-red-400/20"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="bg-[var(--bg-surface)] border border-[var(--border)] p-4 sm:p-6 animate-fade-in-up delay-150">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="text-[var(--text-primary)] font-bold">
              {translate("perm.editor.title", "Permissions par rôle")}
            </h2>
            <p className="text-sm text-[var(--text-muted)]">
              {canEditPermissions
                ? translate("perm.editor.subtitle", "Choisissez un rôle, ajustez ses permissions, puis enregistrez.")
                : translate("perm.editor.readOnly", "Lecture seule — seuls les gestionnaires de rôles peuvent modifier.")}
            </p>
          </div>
        </div>

        {/* Role tabs */}
        <div className="flex flex-wrap gap-2 mb-5">
          {visibleRoleTabs.map((role) => {
            const isActive = selectedRole === role;
            const isDirty = dirtyRoles.has(role);
            return (
              <button
                key={role}
                type="button"
                onClick={() => setSelectedRole(role)}
                className={`px-3 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${
                  isActive
                    ? "bg-[var(--accent-dim)] text-[var(--accent)] border-[var(--accent)]/30"
                    : "bg-[var(--bg-raised)] text-[var(--text-secondary)] border-[var(--border)] hover:text-[var(--text-primary)]"
                }`}
              >
                {translate(ROLE_LABELS[role]?.key ?? role, ROLE_LABELS[role]?.fallback ?? role)}
                {isDirty && <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-[var(--accent)] align-middle" />}
              </button>
            );
          })}
        </div>

        {selectedRole === "OWNER" ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-raised)] p-4 text-sm text-[var(--text-secondary)]">
            {translate("perm.editor.ownerNote", "Le propriétaire dispose toujours de toutes les permissions. Ce rôle ne peut pas être restreint.")}
          </div>
        ) : (
          <div className="space-y-5">
            {PERMISSION_GROUPS.map((group) => (
              <div key={group.groupKey}>
                <p className="text-xs font-bold uppercase tracking-widest text-[var(--text-muted)] mb-2">
                  {translate(group.groupKey, group.groupFallback)}
                </p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {group.perms.map((perm) => {
                    const checked = isPermChecked(selectedRole, perm.key);
                    return (
                      <button
                        key={perm.key}
                        type="button"
                        onClick={() => togglePerm(selectedRole, perm.key)}
                        disabled={!canEditRole(selectedRole)}
                        className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left text-sm transition-colors ${
                          checked
                            ? "border-[var(--accent)]/30 bg-[var(--accent-dim)]"
                            : "border-[var(--border)] bg-[var(--bg-raised)]"
                        } ${canEditRole(selectedRole) ? "hover:border-[var(--accent)]/40" : "opacity-80 cursor-not-allowed"}`}
                      >
                        <span className={checked ? "text-[var(--accent)] font-medium" : "text-[var(--text-secondary)]"}>
                          {translate(`perm.label.${perm.key}`, perm.fallback)}
                        </span>
                        <span
                          className={`flex-shrink-0 w-5 h-5 rounded-md border flex items-center justify-center ${
                            checked ? "bg-[var(--accent)] border-[var(--accent)] text-white" : "border-[var(--border)] text-transparent"
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {canEditPermissions && !canEditRole(selectedRole) && (
              <p className="text-xs text-[var(--text-muted)] pt-2">
                {translate("perm.editor.rankReadOnly", "Lecture seule — vous ne pouvez pas modifier un rôle de rang égal ou supérieur au vôtre.")}
              </p>
            )}
            {canEditRole(selectedRole) && (
              <div className="flex items-center justify-end gap-3 pt-2">
                {dirtyRoles.has(selectedRole) && (
                  <span className="text-xs text-[var(--text-muted)]">{translate("perm.editor.unsaved", "Modifications non enregistrées")}</span>
                )}
                <button
                  type="button"
                  onClick={() => void handleSavePerms(selectedRole)}
                  disabled={!dirtyRoles.has(selectedRole) || savingRole === selectedRole}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-[var(--accent)] text-white hover:opacity-90 disabled:opacity-50"
                >
                  {savingRole === selectedRole
                    ? translate("perm.editor.saving", "Enregistrement…")
                    : translate("perm.editor.save", "Enregistrer")}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="bg-[var(--bg-surface)] border border-[var(--border)] p-4 sm:p-6 animate-fade-in-up delay-200">
        <h2 className="text-[var(--text-primary)] font-bold mb-1">
          {translate("perm.members.title", "Gestion des membres")}
        </h2>
        <p className="text-sm text-[var(--text-muted)] mb-3">
          {translate("perm.members.desc", "Changer de rôle, suspendre ou retirer un membre se fait depuis l'espace Équipe — les actions y sont adaptées à votre rang.")}
        </p>
        <Link
          href={ROUTES.company.settings.hr}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold bg-[var(--accent)] text-white hover:opacity-90"
        >
          {translate("perm.members.cta", "Gérer l'équipe")}
        </Link>
      </div>
    </div>
  );
}

