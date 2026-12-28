import { NextResponse, type NextRequest } from "next/server";

const open = ["/admin/login", "/client/login"];

/**
 * Sends visitors without a session to the login page before a dashboard page runs. This is only
 * for speed and manners: the pages check the session itself, and the database rules check again.
 */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const side = path.startsWith("/admin") ? "/admin" : path.startsWith("/client") ? "/client" : null;
  if (side && !request.cookies.has("mayura_session") && !open.includes(path)) {
    const to = new URL(`${side}/login`, request.url);
    if (path !== side) to.searchParams.set("next", path);
    return NextResponse.redirect(to);
  }
  const response = NextResponse.next({ request });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/admin/:path*", "/client/:path*", "/auth/:path*", "/api/((?!upload).*)"] };
