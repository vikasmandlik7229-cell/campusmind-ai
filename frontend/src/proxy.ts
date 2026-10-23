import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const ROLE_PATHS = ["student", "faculty", "librarian", "admin"];

function base64UrlDecode(input: string): string {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  return atob(padded);
}

/** Reads the `role` claim out of the JWT payload without verifying the signature — this is only
 * used to pick which dashboard to redirect to. The actual security boundary is the Express API,
 * which verifies the signature on every request via requireAuth/requireRole. */
function decodeRole(token: string): string | null {
  try {
    const payload = token.split(".")[1];
    const json = JSON.parse(base64UrlDecode(payload)) as { role?: string };
    return typeof json.role === "string" ? json.role.toLowerCase() : null;
  } catch {
    return null;
  }
}

export function proxy(req: NextRequest) {
  const token = req.cookies.get("token")?.value;
  const role = token ? decodeRole(token) : null;
  const { pathname } = req.nextUrl;

  const matchedRolePath = ROLE_PATHS.find((p) => pathname === `/${p}` || pathname.startsWith(`/${p}/`));

  if (matchedRolePath) {
    if (!role) {
      return NextResponse.redirect(new URL("/", req.url));
    }
    // Admin can browse any role's pages for oversight; everyone else is confined to their own.
    if (role !== matchedRolePath && role !== "admin") {
      return NextResponse.redirect(new URL(`/${role}`, req.url));
    }
  } else if (pathname === "/" && role) {
    // Already logged in — skip straight past the login page.
    return NextResponse.redirect(new URL(`/${role}`, req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/student/:path*", "/faculty/:path*", "/librarian/:path*", "/admin/:path*"],
};
