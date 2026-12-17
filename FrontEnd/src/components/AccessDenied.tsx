"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { getClientLocale, localizePath, t } from "@/lib/i18n";

/** Full "access denied" card with a link back to the user's own space. */
export function AccessDenied({ homeHref, className = "" }: { homeHref: string; className?: string }) {
  const locale = getClientLocale();

  return (
    <div
      role="alert"
      className={`max-w-md mx-auto mt-20 bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-8 text-center space-y-4 ${className}`}
    >
      <ShieldAlert className="w-10 h-10 text-[var(--text-muted)] mx-auto" />
      <h2 className="text-lg font-bold text-[var(--text-primary)]">
        {t(locale, "access.denied.title", "Accès refusé")}
      </h2>
      <p className="text-sm text-[var(--text-muted)]">
        {t(locale, "access.denied.desc", "Votre rôle ne donne pas accès à cette page.")}
      </p>
      <Link
        href={localizePath(homeHref, locale)}
        className="inline-block rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90 transition-opacity"
      >
        {t(locale, "access.denied.goToMySpace", "Aller à mon espace")}
      </Link>
    </div>
  );
}
