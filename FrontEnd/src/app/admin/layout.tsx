"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { apiFetch } from "@/lib/apiHelper";
import { adminStatsApi, ROUTES } from "@/lib/routes";
import { getClientLocale, localizePath, removeLocalePrefix, t } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { homePathFor, loginRedirectPath, resolveAdminAccess, type AdminAccess } from "@/lib/authGuard";
import { AccessDenied } from "@/components/AccessDenied";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  LayoutDashboard,
  Users,
  Building2,
  BarChart3,
  LogOut,
  ShieldAlert,
} from "lucide-react";

const navItems = [
  { href: ROUTES.admin.root,         labelKey: "admin.nav.overview",     labelFallback: "Vue d'ensemble", icon: LayoutDashboard },
  { href: ROUTES.admin.metrics,      labelKey: "admin.nav.metrics",      labelFallback: "Métriques",      icon: BarChart3 },
  { href: ROUTES.admin.users,        labelKey: "admin.nav.users",        labelFallback: "Utilisateurs",   icon: Users },
  { href: ROUTES.admin.institutions, labelKey: "admin.nav.institutions", labelFallback: "Entreprises",    icon: Building2 },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const [access, setAccess] = useState<AdminAccess | "checking">("checking");
  const [attempt, setAttempt] = useState(0);
  const locale = getClientLocale();
  const pathNoLocale = removeLocalePrefix(pathname);

  useEffect(() => {
    let cancelled = false;
    apiFetch(adminStatsApi).then((data) => {
      if (cancelled) return;
      const result = resolveAdminAccess(data);
      if (result === "login") {
        router.replace(loginRedirectPath(`${window.location.pathname}${window.location.search}`));
        return;
      }
      setAccess(result);
    });
    return () => {
      cancelled = true;
    };
  }, [router, attempt]);

  if (access === "denied") {
    return (
      <div className="min-h-screen bg-[var(--bg-deep)] p-4">
        <AccessDenied homeHref={homePathFor({ hasCompany: Boolean(user?.institutionId) })} />
      </div>
    );
  }

  if (access === "error") {
    return (
      <ErrorState
        className="min-h-screen bg-[var(--bg-deep)]"
        onRetry={() => {
          setAccess("checking");
          setAttempt((n) => n + 1);
        }}
      />
    );
  }

  if (access === "checking") {
    return (
      <div className="min-h-screen bg-[var(--bg-deep)] flex items-center justify-center">
        <div className="w-10 h-10 border-2 border-[var(--border)] border-t-[var(--accent)] rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-deep)] flex">
      {/* Sidebar */}
      <aside className="w-56 shrink-0 border-r border-[var(--border)] bg-[var(--bg-surface)] flex flex-col">
        <div className="px-5 py-5 border-b border-[var(--border)]">
          <div className="flex items-center gap-2">
            <ShieldAlert size={18} className="text-[var(--accent)]" />
            <span className="font-semibold text-sm text-[var(--text-primary)]">Aptely Admin</span>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">{t(locale, "admin.nav.subtitle", "Contrôle de la plateforme")}</p>
        </div>

        <nav className="flex-1 px-2 py-4 flex flex-col gap-1">
          {navItems.map(({ href, labelKey, labelFallback, icon: Icon }) => {
            const active = pathNoLocale === href || (href !== ROUTES.admin.root && pathNoLocale.startsWith(href));
            return (
              <Link
                key={href}
                href={localizePath(href, locale)}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                  active
                    ? "bg-[var(--accent-dim)] text-[var(--accent)] font-medium"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon size={16} />
                {t(locale, labelKey, labelFallback)}
              </Link>
            );
          })}
        </nav>

        <div className="px-2 py-3 border-t border-[var(--border)]">
          <Link
            href={localizePath(ROUTES.candidate.dashboard, locale)}
            className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] transition-colors"
          >
            <LogOut size={16} />
            {t(locale, "admin.backToSpace", "Retour à l'espace")}
          </Link>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-auto">
        {children}
      </main>
    </div>
  );
}
