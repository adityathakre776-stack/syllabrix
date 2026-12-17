import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function resolveAdminUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ""
  ).trim();
}

function resolveAdminSecretKey(): string {
  return (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();
}

function resolvePublicAnonKey(): string {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ""
  ).trim();
}

export function hasAdminSecretKey(): boolean {
  return Boolean(resolveAdminUrl() && resolveAdminSecretKey());
}

export function createAdminClient(): SupabaseClient {
  const url = resolveAdminUrl();
  const secretKey = resolveAdminSecretKey();

  if (!url || !secretKey) {
    throw new Error(
      "SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) and NEXT_PUBLIC_SUPABASE_URL are not configured in server environment."
    );
  }

  return createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Returns an ephemeral non-persisting public client (used only as fallback when
 * registering via public signup without touching current request cookies).
 */
export function createEphemeralPublicClient(): SupabaseClient {
  const url = resolveAdminUrl();
  const key = resolvePublicAnonKey();

  if (!url || !key) {
    throw new Error("Missing public Supabase credentials.");
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
