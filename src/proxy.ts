import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hasSupabase, supabaseAnonKey, supabaseUrl } from "@/lib/env";

const open = ["/admin/login", "/client/login"];

/** Keeps sessions fresh and turns signed-out visitors away before a dashboard page runs. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const path = request.nextUrl.pathname;
  let signedIn = false;

  if (hasSupabase) {
    const db = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    signedIn = Boolean((await db.auth.getUser()).data.user);
  }

  const side = path.startsWith("/admin") ? "/admin" : path.startsWith("/client") ? "/client" : null;
  if (side && !signedIn && !open.includes(path)) {
    const to = new URL(`${side}/login`, request.url);
    if (path !== side) to.searchParams.set("next", path);
    const away = NextResponse.redirect(to);
    response.cookies.getAll().forEach((c) => away.cookies.set(c));
    return away;
  }
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/admin/:path*", "/client/:path*", "/auth/:path*", "/api/:path*"] };
