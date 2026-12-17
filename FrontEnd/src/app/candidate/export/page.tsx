"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Share2,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Globe,
  Shield,
  Link2Off,
  Download,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useWorkspace } from "@/lib/workspace";
import { apiFetch, isApiSuccess } from "@/lib/apiHelper";
import { getClientLocale, localizePath, t } from "@/lib/i18n";
import {
  ROUTES,
  createAuthRedirect,
  individualsMyExportApi,
} from "@/lib/routes";
import {
  individualsMyDataExportApi,
  type PublicProfileLink,
} from "@/lib/api.candidatePrivacy";

interface ExportData {
  token: string;
  share_url: string;
  expires_at: string;
  include_cv: boolean;
}

export default function ExportPage() {
  const locale = getClientLocale();
  const router = useRouter();
  const { user, loading } = useAuth();
  const { isPersonal } = useWorkspace();
  const [exportData, setExportData] = useState<ExportData | null>(null);
  const [fetching, setFetching] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [savingCv, setSavingCv] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadStartedRef = useRef(false);

  const applyLink = useCallback(
    (res: unknown): boolean => {
      if (!isApiSuccess(res)) return false;
      const link = res as PublicProfileLink;
      if (!link.active || !link.token) {
        setExportData(null);
        return true;
      }
      setExportData({
        token: link.token,
        share_url:
          typeof window !== "undefined"
            ? `${window.location.origin}${localizePath(`/public/profile/${link.token}`, locale)}`
            : (link.share_url ?? ""),
        expires_at: link.expires_at ?? "",
        include_cv: Boolean(link.include_cv),
      });
      return true;
    },
    [locale],
  );

  const generate = useCallback(async () => {
    setGenerating(true);
    setError(null);
    const res = await apiFetch(individualsMyExportApi, "HR", {
      method: "POST",
    });
    setGenerating(false);
    if (!applyLink(res)) {
      setError(
        t(
          locale,
          "individual.export.generateFailed",
          "Failed to generate share link. Please try again.",
        ),
      );
    }
  }, [applyLink, locale]);

  const revoke = async () => {
    setRevoking(true);
    setError(null);
    const res = await apiFetch(individualsMyExportApi, "HR", {
      method: "DELETE",
    });
    setRevoking(false);
    if (isApiSuccess(res)) {
      setExportData(null);
    } else {
      setError(
        t(
          locale,
          "individual.export.revokeFailed",
          "Impossible de désactiver le lien. Réessayez.",
        ),
      );
    }
  };

  const toggleIncludeCv = async (includeCv: boolean) => {
    setSavingCv(true);
    setError(null);
    const res = await apiFetch(individualsMyExportApi, "HR", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ include_cv: includeCv }),
    });
    setSavingCv(false);
    if (!applyLink(res)) {
      setError(
        t(
          locale,
          "individual.export.includeCvFailed",
          "Impossible d'enregistrer votre choix pour le CV. Réessayez.",
        ),
      );
    }
  };

  const downloadMyData = async () => {
    setDownloading(true);
    setError(null);
    const res = await apiFetch(individualsMyDataExportApi, "HR", {
      method: "GET",
      cache: "no-store",
    });
    setDownloading(false);
    if (!isApiSuccess(res)) {
      setError(
        t(
          locale,
          "individual.export.dataExportFailed",
          "Impossible de préparer l'export de vos données. Réessayez.",
        ),
      );
      return;
    }
    const blob = new Blob([JSON.stringify(res, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aptely-mes-donnees-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace(createAuthRedirect(ROUTES.candidate.export));
      return;
    }
    if (!isPersonal) {
      router.replace(ROUTES.company.dashboard);
      return;
    }
    if (loadStartedRef.current) return;
    loadStartedRef.current = true;
    (async () => {
      const res = await apiFetch(individualsMyExportApi, "HR", {
        method: "GET",
        cache: "no-store",
      });
      if (!applyLink(res)) {
        setError(
          t(
            locale,
            "individual.export.loadFailed",
            "Impossible de charger votre lien de partage. Réessayez.",
          ),
        );
      }
      setFetching(false);
    })();
  }, [loading, user, router, isPersonal, applyLink, locale]);

  const handleCopy = async () => {
    if (!exportData?.share_url) return;
    try {
      await navigator.clipboard.writeText(exportData.share_url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy link:", exportData.share_url);
    }
  };

  if (loading || fetching) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-4 sm:p-6 text-sm text-[var(--text-muted)]">
          {t(locale, "individual.export.loadingLink", "Chargement de votre lien de partage...")}
        </div>
      </div>
    );
  }

  const secondaryBtn =
    "inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors disabled:opacity-50";

  return (
    <div className="py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-4 sm:p-6">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            {t(locale, "individual.export.sectionLabel", "Profile portability")}
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] mt-1">
            {t(locale, "individual.export.title", "Share my profile")}
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            {t(
              locale,
              "individual.export.subtitle",
              "Generate a public link to your Capability Record — no login required for viewers.",
            )}
          </p>
        </div>

        {/* Link card */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 mb-2">
            <Globe className="w-4 h-4 text-[var(--accent)]" />
            <span className="text-sm font-bold text-[var(--text-primary)]">
              {t(locale, "individual.export.publicLink", "Public link")}
            </span>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-400"
            >
              {error}
            </div>
          )}

          {exportData ? (
            <>
              <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-raised)] px-4 py-3 min-w-0">
                <span className="flex-1 min-w-0 truncate text-sm text-[var(--text-secondary)] font-mono">
                  {exportData.share_url}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex-shrink-0 inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />{" "}
                      {t(locale, "individual.export.copied", "Copied")}
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />{" "}
                      {t(locale, "individual.export.copy", "Copy")}
                    </>
                  )}
                </button>
              </div>

              <label className="flex items-start gap-2 text-sm text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5 accent-[var(--accent)]"
                  checked={exportData.include_cv}
                  disabled={savingCv}
                  onChange={(e) => toggleIncludeCv(e.target.checked)}
                />
                <span>
                  {t(locale, "individual.export.includeCv", "Inclure mon CV")}
                  <span className="block text-xs text-[var(--text-muted)]">
                    {t(
                      locale,
                      "individual.export.includeCvHint",
                      "Désactivé par défaut. Si vous cochez cette case, toute personne disposant du lien peut télécharger votre CV.",
                    )}
                  </span>
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-xs text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5" />
                    {t(locale, "individual.export.readOnly", "Read-only")}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={exportData.share_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={secondaryBtn}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />{" "}
                    {t(locale, "individual.export.preview", "Preview")}
                  </a>
                  <button
                    type="button"
                    onClick={generate}
                    disabled={generating}
                    className={secondaryBtn}
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${generating ? "animate-spin" : ""}`}
                    />
                    {t(locale, "individual.export.refreshLink", "Refresh link")}
                  </button>
                  <button
                    type="button"
                    onClick={revoke}
                    disabled={revoking}
                    className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg border border-red-400/20 text-red-400 hover:bg-red-400/10 transition-colors disabled:opacity-50"
                  >
                    <Link2Off className="w-3.5 h-3.5" />
                    {t(locale, "individual.export.revokeLink", "Désactiver le lien")}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-[var(--text-muted)]">
                {t(
                  locale,
                  "individual.export.noActiveLink",
                  "Aucun lien public actif : votre profil n'est pas accessible publiquement.",
                )}
              </p>
              <button
                type="button"
                onClick={generate}
                disabled={generating}
                className="bg-[var(--accent)] text-white rounded-xl px-4 py-2 text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {generating
                  ? t(locale, "individual.export.loading", "Generating your share link...")
                  : t(locale, "individual.export.createLink", "Créer un lien public")}
              </button>
            </div>
          )}
        </div>

        {/* What's included */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-4 sm:p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[var(--accent)]" />
            <span className="text-sm font-bold text-[var(--text-primary)]">
              {t(locale, "individual.export.whatsIncluded", "What's included")}
            </span>
          </div>
          <ul className="space-y-2">
            {[
              t(
                locale,
                "individual.export.included.headline",
                "Professional headline, bio, location & availability",
              ),
              t(locale, "individual.export.included.skills", "Skills list"),
              t(
                locale,
                "individual.export.included.experience",
                "Work experience & education",
              ),
              t(
                locale,
                "individual.export.included.certifications",
                "Certifications & languages",
              ),
              t(
                locale,
                "individual.export.included.proofsLevels",
                "Preuves de compétences (liens) avec leur niveau : Déclaré, Documenté ou Vérifié",
              ),
              t(
                locale,
                "individual.export.included.evidence",
                "Work evidence with impact scores",
              ),
              t(
                locale,
                "individual.export.included.endorsements",
                "Submitted endorsements with ratings",
              ),
            ].map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 text-xs text-[var(--text-secondary)]"
              >
                <span className="mt-0.5 text-[var(--accent)] font-bold">•</span>
                {item}
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-[var(--text-muted)] pt-1 border-t border-[var(--border)]">
            {t(
              locale,
              "individual.export.privacyNote",
              "Contact info, tokens and internal IDs are never exposed.",
            )}
          </p>
        </div>

        {/* My data (GDPR) */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-4 sm:p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-[var(--accent)]" />
            <span className="text-sm font-bold text-[var(--text-primary)]">
              {t(locale, "individual.export.myData", "Mes données")}
            </span>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            {t(
              locale,
              "individual.export.myDataDesc",
              "Téléchargez une copie de vos données : profil, Talent DNA, Vault, recommandations reçues et candidatures.",
            )}
          </p>
          <button
            type="button"
            onClick={downloadMyData}
            disabled={downloading}
            className="border border-[var(--border)] bg-[var(--bg-raised)] text-[var(--text-primary)] rounded-xl px-4 py-2 text-sm font-semibold hover:bg-[var(--bg-surface)] transition-colors disabled:opacity-50"
          >
            {t(locale, "individual.export.downloadData", "Télécharger mes données (JSON)")}
          </button>
        </div>

        {/* Usage tips */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-5 space-y-2">
          <p className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide">
            {t(locale, "individual.export.tips", "Tips")}
          </p>
          <div className="space-y-1.5 text-xs text-[var(--text-muted)]">
            <p>
              {t(
                locale,
                "individual.export.tip1",
                "Share the link with recruiters, clients, or collaborators — no Aptely account needed.",
              )}
            </p>
            <p>
              {t(
                locale,
                "individual.export.tip2",
                "Refreshing generates a new token and invalidates the previous link.",
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
