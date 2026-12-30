import { NextRequest, NextResponse } from "next/server";
import { randomBytes, createHash } from "node:crypto";

const SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/gmail.modify",
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/drive.metadata.readonly",
].join(" ");

function base64Url(bytes: Buffer): string {
  return bytes.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Start Google OAuth PKCE using the user's OWN client id/secret (from Tool Keys or server env). */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    clientId?: string;
    clientSecret?: string;
  } | null;
  const clientId = body?.clientId?.trim() || process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = body?.clientSecret?.trim() || process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId) {
    return NextResponse.json(
      {
        error:
          "Add your Google OAuth Client ID in Settings → Tool Keys first (or set GOOGLE_CLIENT_ID on the server), then click Connect Google.",
      },
      { status: 400 }
    );
  }
  if (!clientSecret) {
    return NextResponse.json(
      {
        error:
          "Add your Google OAuth Client Secret in Settings → Tool Keys first (or set GOOGLE_CLIENT_SECRET on the server), then click Connect Google.",
      },
      { status: 400 }
    );
  }

  const origin = req.nextUrl.origin;
  const redirectUri = `${origin}/api/google/oauth/callback`;
  const verifier = base64Url(randomBytes(32));
  const challenge = base64Url(createHash("sha256").update(verifier).digest());
  const state = base64Url(randomBytes(16));

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES,
    access_type: "offline",
    prompt: "consent",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });

  const res = NextResponse.json({
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
  });
  const cookieOpts = {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 10,
    secure: origin.startsWith("https://"),
  };
  res.cookies.set("nf_gc_verifier", verifier, cookieOpts);
  res.cookies.set("nf_gc_state", state, cookieOpts);
  res.cookies.set("nf_gc_client", clientId, cookieOpts);
  if (body?.clientSecret?.trim()) {
    res.cookies.set("nf_gc_secret", body.clientSecret.trim(), cookieOpts);
  }
  return res;
}
