import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/rate-limit";
import { logAuditEvent } from "@/lib/audit";

const tokenSchema = z.object({
  credential: z.string().min(20).max(8192),
  nonce: z.string().min(8).max(256).optional(),
});

interface GoogleJwk extends crypto.JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

interface CachedCerts {
  keys: GoogleJwk[];
  expiresAt: number;
}

let cachedCerts: CachedCerts | null = null;

async function getGoogleJwks(forceRefresh = false): Promise<GoogleJwk[]> {
  if (!forceRefresh && cachedCerts && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.keys;
  }

  const res = await fetch("https://www.googleapis.com/oauth2/v3/certs", {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error("Unable to fetch Google public certificates.");
  }
  const json = (await res.json()) as { keys?: GoogleJwk[] };
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]) * 1000, 3_600_000) : 300_000;

  cachedCerts = {
    keys: json.keys ?? [],
    expiresAt: Date.now() + ttlMs,
  };
  return cachedCerts.keys;
}

interface VerifiedGoogleClaims {
  email: string;
  emailVerified: boolean;
  fullName: string;
  avatarUrl: string | null;
  sub: string;
}

async function verifyGoogleIdToken(
  credential: string,
  expectedClientId: string,
  rawNonce?: string
): Promise<VerifiedGoogleClaims> {
  const parts = credential.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed Google ID token.");
  }
  const [headerB64, payloadB64, sigB64] = parts;

  const header = JSON.parse(
    Buffer.from(headerB64, "base64url").toString("utf8")
  ) as { alg?: string; kid?: string };
  const payload = JSON.parse(
    Buffer.from(payloadB64, "base64url").toString("utf8")
  ) as {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
    nonce?: string;
  };

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Unsupported Google token signing algorithm.");
  }

  let keys = await getGoogleJwks(false);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await getGoogleJwks(true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) {
    throw new Error("Google signing key not found.");
  }

  const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
  const sigValid = crypto.verify(
    "RSA-SHA256",
    Buffer.from(`${headerB64}.${payloadB64}`),
    publicKey,
    Buffer.from(sigB64, "base64url")
  );
  if (!sigValid) {
    throw new Error("Google ID token signature verification failed.");
  }

  if (payload.iss !== "https://accounts.google.com" && payload.iss !== "accounts.google.com") {
    throw new Error("Invalid Google token issuer.");
  }
  if (payload.aud !== expectedClientId) {
    throw new Error("Google token client ID mismatch.");
  }
  if (typeof payload.exp !== "number" || payload.exp <= Math.floor(Date.now() / 1000)) {
    throw new Error("Google ID token has expired.");
  }
  if (!payload.email_verified || !payload.email) {
    throw new Error("Google email address is not verified.");
  }

  if (payload.nonce || rawNonce) {
    if (!payload.nonce || !rawNonce) {
      throw new Error("Google token nonce missing.");
    }
    const expectedNonceHash = crypto.createHash("sha256").update(rawNonce).digest("hex");
    if (payload.nonce !== expectedNonceHash) {
      throw new Error("Google token nonce verification failed.");
    }
  }

  return {
    email: payload.email.toLowerCase().trim(),
    emailVerified: true,
    fullName: payload.name?.trim() || payload.email.split("@")[0] || "Student",
    avatarUrl: payload.picture || null,
    sub: payload.sub || "",
  };
}

export async function POST(request: Request) {
  const hdrs = await headers();
  const ip = hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const rl = checkRateLimit(`google-token:${ip}`, 20, 5 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Please wait a moment." },
      { status: 429 }
    );
  }

  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || "";
  if (!googleClientId) {
    return NextResponse.json(
      { error: "Google Client ID is not configured on the server." },
      { status: 503 }
    );
  }
  if (!hasAdminSecretKey()) {
    return NextResponse.json(
      { error: "SUPABASE_SECRET_KEY is required on the server to exchange verified Google sessions." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = tokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid Google credential payload." }, { status: 400 });
  }

  let claims: VerifiedGoogleClaims;
  try {
    claims = await verifyGoogleIdToken(
      parsed.data.credential,
      googleClientId,
      parsed.data.nonce
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to verify Google token." },
      { status: 401 }
    );
  }

  const admin = createAdminClient();

  // Check if user profile already exists and is active
  const { data: existingProfile } = await admin
    .from("profiles")
    .select("id, role, is_active, must_change_password")
    .eq("email", claims.email)
    .maybeSingle();

  if (existingProfile && !existingProfile.is_active) {
    return NextResponse.json({ error: "Account is deactivated." }, { status: 403 });
  }

  if (!existingProfile) {
    // Ensure Auth user exists cleanly with confirmed Google email
    const { error: createErr } = await admin.auth.admin.createUser({
      email: claims.email,
      email_confirm: true,
      user_metadata: {
        full_name: claims.fullName,
        avatar_url: claims.avatarUrl,
        google_sub: claims.sub,
      },
    });
    if (
      createErr &&
      !createErr.message.toLowerCase().includes("already") &&
      !createErr.message.toLowerCase().includes("exists")
    ) {
      return NextResponse.json({ error: createErr.message }, { status: 400 });
    }
  }

  const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: claims.email,
  });

  const hashedToken = linkData?.properties?.hashed_token;
  if (linkErr || !hashedToken) {
    return NextResponse.json(
      { error: linkErr?.message || "Unable to issue verified login session." },
      { status: 500 }
    );
  }

  const supabase = await createClient();
  const { data: otpData, error: otpErr } = await supabase.auth.verifyOtp({
    token_hash: hashedToken,
    type: "magiclink",
  });

  if (otpErr || !otpData.user) {
    return NextResponse.json(
      { error: otpErr?.message || "Session creation failed." },
      { status: 500 }
    );
  }

  const user = otpData.user;
  let profile = existingProfile;

  if (!profile) {
    const assignedRole =
      (user.app_metadata as { role?: string } | undefined)?.role === "admin"
        ? "admin"
        : "student";

    await admin.from("profiles").upsert(
      {
        id: user.id,
        email: claims.email,
        full_name: claims.fullName,
        role: assignedRole,
        avatar_url: claims.avatarUrl,
        is_active: true,
        must_change_password: false,
      },
      { onConflict: "id" }
    );

    if (assignedRole === "student") {
      const year = new Date().getFullYear();
      const shortHex = user.id.replace(/-/g, "").slice(0, 6).toUpperCase();
      const baseUsername = (claims.email.split("@")[0] || "student")
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, "")
        .slice(0, 18);

      const { data: existingStu } = await admin
        .from("students")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!existingStu) {
        await admin.from("students").insert({
          user_id: user.id,
          student_id_code: `SYL-${year}-${shortHex}`,
          username: `${baseUsername}_${shortHex.toLowerCase()}`,
          is_active: true,
        });
      }
    }

    const { data: reloaded } = await admin
      .from("profiles")
      .select("id, role, is_active, must_change_password")
      .eq("id", user.id)
      .maybeSingle();
    profile = reloaded;
  }

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return NextResponse.json({ error: "Account is deactivated." }, { status: 403 });
  }

  await admin
    .from("profiles")
    .update({
      last_login_at: new Date().toISOString(),
      ...(claims.avatarUrl ? { avatar_url: claims.avatarUrl } : {}),
    })
    .eq("id", user.id);

  await logAuditEvent({
    actorUserId: profile.id,
    actorRole: profile.role,
    action: "auth.google_verified_token_login",
    entityType: "profile",
    entityId: profile.id,
  });

  const redirectTo = profile.must_change_password
    ? "/change-password"
    : profile.role === "admin"
      ? "/admin/dashboard"
      : "/student/dashboard";

  return NextResponse.json({
    ok: true,
    role: profile.role,
    redirectTo,
  });
}
