"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { useWorkspace } from "@/lib/workspace";
import { removeLocalePrefix } from "@/lib/i18n";
import { homePathFor, resolveCompanySpaceAccess } from "@/lib/authGuard";
import { AccessDenied } from "@/components/AccessDenied";

export default function CompanyLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { active, loading } = useWorkspace();
  // The workspace reloads on every token rotation: only the first load may hide the
  // page, otherwise open forms would be unmounted and lose their state.
  const [settled, setSettled] = useState(false);
  if (!loading && !settled) setSettled(true);

  const access = resolveCompanySpaceAccess({
    path: removeLocalePrefix(pathname),
    workspaceLoading: loading && !settled,
    activeKind: active.kind,
  });

  if (access === "loading") {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="w-10 h-10 border-2 border-[var(--border)] border-t-[var(--accent)] rounded-full animate-spin" />
      </div>
    );
  }

  if (access === "denied") {
    return <AccessDenied homeHref={homePathFor({ isSuperAdmin: user?.isSuperAdmin, hasCompany: false })} />;
  }

  return <>{children}</>;
}
