import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { PUBLIC_JWKS } from "@/lib/jwks";

type CookieToSet = { name: string; value: string; options: CookieOptions };

// Keeps the Supabase session fresh and sends signed-out visitors to /login.
export async function middleware(req: NextRequest) {
  if (process.env.AUTH_DISABLED === "1" && process.env.NODE_ENV !== "production") return NextResponse.next();
  const path = req.nextUrl.pathname;
  if (path.startsWith("/api/daily-report") || path.startsWith("/api/ping") || path.startsWith("/_next")) return NextResponse.next();

  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list: CookieToSet[]) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  // getClaims checks the signed token locally and refreshes it when it has expired: no network call per page.
  const { data } = await supabase.auth.getClaims(undefined, { jwks: PUBLIC_JWKS });
  if (!data?.claims && path !== "/login") return NextResponse.redirect(new URL("/login", req.url));
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|icons/|.*\\.(?:svg|png|jpg|ico|webmanifest)$).*)"] };
