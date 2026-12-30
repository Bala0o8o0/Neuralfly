import { NextRequest, NextResponse } from "next/server";

/** Read the one-time Google tokens set by the OAuth callback, then clear them. */
export async function GET(req: NextRequest) {
  const accessToken = req.cookies.get("nf_gc_access")?.value;
  const refreshToken = req.cookies.get("nf_gc_refresh")?.value;
  const expiresAt = req.cookies.get("nf_gc_expires")?.value;
  const res = NextResponse.json({
    connected: Boolean(accessToken),
    accessToken: accessToken ?? "",
    refreshToken: refreshToken ?? "",
    expiresAt: expiresAt ?? "",
  });
  res.cookies.delete("nf_gc_access");
  res.cookies.delete("nf_gc_refresh");
  res.cookies.delete("nf_gc_expires");
  return res;
}
