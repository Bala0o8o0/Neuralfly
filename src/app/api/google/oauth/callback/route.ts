import { NextRequest, NextResponse } from "next/server";

/** Google OAuth callback: exchanges the code with the user's short-lived OAuth secret cookie or server env, then clears all OAuth cookies. */
export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const origin = url.origin;
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  const expectedState = req.cookies.get("nf_gc_state")?.value;
  const verifier = req.cookies.get("nf_gc_verifier")?.value;
  const clientId = req.cookies.get("nf_gc_client")?.value || process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret =
    req.cookies.get("nf_gc_secret")?.value?.trim() || process.env.GOOGLE_CLIENT_SECRET?.trim();

  const clearAuthCookies = (res: NextResponse) => {
    res.cookies.delete("nf_gc_verifier");
    res.cookies.delete("nf_gc_state");
    res.cookies.delete("nf_gc_client");
    res.cookies.delete("nf_gc_secret");
  };

  const done = (params: Record<string, string>) => {
    const target = new URL("/", origin);
    for (const [k, v] of Object.entries(params)) target.searchParams.set(k, v);
    const res = NextResponse.redirect(target);
    clearAuthCookies(res);
    return res;
  };

  if (error) return done({ google: "error", reason: error });
  if (!code || !verifier || !clientId || !state || state !== expectedState) {
    return done({ google: "error", reason: "missing_or_invalid" });
  }
  if (!clientSecret) {
    return done({
      google: "error",
      reason: "client_secret_missing",
    });
  }

  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: `${origin}/api/google/oauth/callback`,
    grant_type: "authorization_code",
    code_verifier: verifier,
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  const data = (await res?.json().catch(() => null)) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
  } | null;

  if (!res?.ok || !data?.access_token) {
    return done({ google: "error", reason: data?.error ?? "exchange_failed" });
  }
  const target = new URL("/", origin);
  target.searchParams.set("google", "connected");
  if (data.expires_in) target.searchParams.set("googleExpiresIn", String(data.expires_in));
  const response = NextResponse.redirect(target);
  clearAuthCookies(response);
  // Tokens are handed to the browser once via short-lived HttpOnly cookies; the client immediately
  // moves them into localStorage Tool Keys and they are not kept server-side.
  const cookieOpts = {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 10,
    secure: origin.startsWith("https://"),
  };
  response.cookies.set("nf_gc_access", data.access_token, cookieOpts);
  if (data.refresh_token) response.cookies.set("nf_gc_refresh", data.refresh_token, cookieOpts);
  if (data.expires_in) response.cookies.set("nf_gc_expires", String(Date.now() + data.expires_in * 1000), cookieOpts);
  return response;
}
