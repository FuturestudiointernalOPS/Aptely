"use client";

import { useId, useState } from "react";
import { usePathname } from "next/navigation";
import { AlertTriangle, CheckCircle2, Loader2, Save } from "lucide-react";
import { changeMyPassword } from "@/lib/api.auth";
import { getClientLocale, t } from "@/lib/i18n";

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 72;

const inputClassName =
  "w-full px-3 py-2.5 rounded-xl bg-[var(--bg-raised)] border border-[var(--border)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]/40";

export function ChangePasswordForm() {
  const locale = getClientLocale(usePathname());
  const tr = (key: string, fallback: string) => t(locale, key, fallback);
  const idPrefix = useId();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(tr("settings.password.tooShort", "Le mot de passe doit contenir au moins 8 caractères."));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(tr("settings.password.mismatch", "Les mots de passe ne correspondent pas."));
      return;
    }
    if (newPassword === currentPassword) {
      setError(tr("settings.password.sameAsCurrent", "Le nouveau mot de passe doit être différent de l'actuel."));
      return;
    }

    setSaving(true);
    try {
      const result = await changeMyPassword(currentPassword, newPassword);
      if (result === "ok") {
        setSuccess(
          tr(
            "settings.password.successOthersRevoked",
            "Mot de passe mis à jour. Vos autres sessions ont été déconnectées.",
          ),
        );
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else if (result === "sessionExpired") {
        setError(tr("settings.password.sessionExpired", "Votre session a expiré. Reconnectez-vous puis réessayez."));
      } else {
        setError(
          tr(
            "settings.password.refused",
            "Impossible de changer le mot de passe : le mot de passe actuel est incorrect ou le nouveau a été refusé.",
          ),
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      {success && (
        <div className="bg-emerald-400/10 border border-emerald-400/20 rounded-xl p-3 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          <p className="text-sm text-emerald-400">{success}</p>
        </div>
      )}
      {error && (
        <div className="bg-red-400/10 border border-red-400/20 rounded-xl p-3 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor={`${idPrefix}-current`} className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
            {tr("settings.password.current", "Mot de passe actuel")}
          </label>
          <input
            id={`${idPrefix}-current`}
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className={inputClassName}
            placeholder="••••••••"
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-new`} className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
            {tr("settings.password.new", "Nouveau mot de passe")}
          </label>
          <input
            id={`${idPrefix}-new`}
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={MIN_PASSWORD_LENGTH}
            maxLength={MAX_PASSWORD_LENGTH}
            className={inputClassName}
            placeholder="••••••••"
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-confirm`} className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
            {tr("settings.password.confirm", "Confirmer le mot de passe")}
          </label>
          <input
            id={`${idPrefix}-confirm`}
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            minLength={MIN_PASSWORD_LENGTH}
            maxLength={MAX_PASSWORD_LENGTH}
            className={inputClassName}
            placeholder="••••••••"
          />
        </div>
        <button
          type="submit"
          disabled={saving || !currentPassword || !newPassword || !confirmPassword}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          {saving ? (
            <><Loader2 className="w-4 h-4 animate-spin" />{tr("settings.password.saving", "Enregistrement...")}</>
          ) : (
            <><Save className="w-4 h-4" />{tr("settings.password.save", "Changer le mot de passe")}</>
          )}
        </button>
      </form>
    </div>
  );
}
