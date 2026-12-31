/**
 * WHAT:   The door lock. Runs BEFORE every page/API request (Next.js 16
 *         calls this a "proxy" — older versions called it middleware).
 * WHY:    Nobody uses the workspace or the API until they sign in.
 *         Page visitors go to /sign-in; API callers get a clean 401.
 * RUN:    Automatic — no command. Just needs Clerk keys in env vars
 *         (see .env.local.example). Without keys the site cannot boot auth.
 * TOKENS: 0 AI tokens. This only checks "is a user signed in?".
 *
 * Beginner note: sign-in/sign-up pages stay public so people CAN log in.
 * Everything else (the app at "/" and every /api/* route) needs a session.
 */
import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export default clerkMiddleware(async (auth, req) => {
  const { userId } = await auth();
  if (userId) return; // signed in → let the request through

  const path = req.nextUrl.pathname;

  // Public pages: the login screens themselves.
  const isPublicPath =
    path.startsWith("/sign-in") || path.startsWith("/sign-up");
  if (isPublicPath) return;

  // API callers get a JSON error, not a web-page redirect.
  if (path.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Please sign in first." },
      { status: 401 },
    );
  }

  // Normal visitors: send them to sign-in, remembering where they wanted
  // to go so Clerk returns them there after login.
  const signInUrl = new URL("/sign-in", req.url);
  signInUrl.searchParams.set(
    "redirect_url",
    path + req.nextUrl.search,
  );
  return NextResponse.redirect(signInUrl);
});

// Which URLs this door lock checks. Standard Clerk matcher:
// skip Next.js internals + static files (images, fonts, css),
// but always check pages and API routes.
export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webm|mp4).*))",
    "/(api|trpc)(.*)",
  ],
};
