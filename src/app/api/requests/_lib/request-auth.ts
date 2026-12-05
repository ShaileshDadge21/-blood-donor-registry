import crypto from "node:crypto";
import type { ReadonlyRequestCookies } from "next/dist/server/web/spec-extension/adapters/request-cookies";
import type { NextResponse } from "next/server";

export const OWNED_REQUESTS_COOKIE = "pulseline_owned_requests";
const MAX_OWNED_ENTRIES = 20;

function getSigningSecret(): string | null {
  return process.env.SUPABASE_SECRET_KEY?.trim() || null;
}

function signRequestId(requestId: string, secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(`req-owner:${requestId}`)
    .digest("hex");
}

function parseOwnedEntries(rawCookie: string | undefined): string[] {
  if (!rawCookie) return [];
  return rawCookie
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.includes(":"));
}

/**
 * Checks whether the current caller owns the emergency request either via
 * matching auth user ID or a valid HMAC-signed HttpOnly creator cookie.
 */
export function isRequestCreator(params: {
  requestId: string;
  createdBy: string | null;
  userId: string | null;
  cookieStore: ReadonlyRequestCookies;
}): boolean {
  const { requestId, createdBy, userId, cookieStore } = params;

  if (userId && createdBy && userId === createdBy) {
    return true;
  }

  const secret = getSigningSecret();
  if (!secret) return false;

  const entries = parseOwnedEntries(
    cookieStore.get(OWNED_REQUESTS_COOKIE)?.value
  );
  const expectedSig = signRequestId(requestId, secret);
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  for (const entry of entries) {
    const [entryId, entrySig] = entry.split(":");
    if (entryId !== requestId || !entrySig) continue;

    const actualBuf = Buffer.from(entrySig, "utf8");
    if (
      actualBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(actualBuf, expectedBuf)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Appends an HMAC-signed request ownership entry to an HttpOnly cookie on the response.
 */
export function attachOwnedRequestCookie(
  response: NextResponse,
  requestId: string,
  cookieStore: ReadonlyRequestCookies
): void {
  const secret = getSigningSecret();
  if (!secret) return;

  const existingEntries = parseOwnedEntries(
    cookieStore.get(OWNED_REQUESTS_COOKIE)?.value
  ).filter((entry) => !entry.startsWith(`${requestId}:`));

  const nextEntry = `${requestId}:${signRequestId(requestId, secret)}`;
  const combined = [nextEntry, ...existingEntries].slice(0, MAX_OWNED_ENTRIES);

  response.cookies.set(OWNED_REQUESTS_COOKIE, combined.join(","), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7,
  });
}
