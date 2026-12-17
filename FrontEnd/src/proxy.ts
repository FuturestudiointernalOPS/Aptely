/**
 * APTELY — Next.js proxy entry.
 *
 * Next only looks for middleware/proxy next to `src/app`, i.e. in `src/`: this file is
 * what enables the middleware (dev and `next build --webpack`), while Turbopack dev
 * compiles the root `middleware.ts`. Both must run the same code, so this file only
 * delegates. `config` is read statically by Next and cannot be re-exported.
 */

import type { NextRequest } from "next/server";
import { middleware } from "../middleware";

export function proxy(request: NextRequest) {
  return middleware(request);
}

export const config = {
  matcher: ["/((?!api|_next|favicon.ico|robots.txt|sitemap.xml|.*\\..*).*)"],
};
