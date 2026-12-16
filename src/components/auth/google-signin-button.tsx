"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

interface PromptMomentNotification {
  isNotDisplayed?: () => boolean;
  getNotDisplayedReason?: () => string;
  isSkippedMoment?: () => boolean;
  getSkippedReason?: () => string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            callback: (res: { credential?: string }) => void;
            nonce?: string;
            use_fedcm_for_prompt?: boolean;
          }) => void;
          renderButton: (
            el: HTMLElement,
            opts: Record<string, string | number>
          ) => void;
          prompt: (listener?: (notification: PromptMomentNotification) => void) => void;
        };
      };
    };
  }
}

interface GoogleSignInButtonProps {
  nextPath?: string | null;
  label?: string;
}

async function generateNoncePair(): Promise<{ raw: string; hashed: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const raw = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const hashed = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
  return { raw, hashed };
}

export function GoogleSignInButton({
  nextPath,
  label = "Continue with Google",
}: GoogleSignInButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [gisReady, setGisReady] = useState(false);
  const [supabaseGoogleEnabled, setSupabaseGoogleEnabled] = useState<boolean>(false);
  const gisContainerRef = useRef<HTMLDivElement | null>(null);
  const nonceRef = useRef<string>("");
  const supaEnabledRef = useRef<boolean>(false);

  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || "";

  useEffect(() => {
    let active = true;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    // 1. Check Supabase native provider status asynchronously without blocking GIS initialization
    if (supabaseUrl && supabaseKey) {
      fetch(`${supabaseUrl}/auth/v1/settings`, {
        headers: { apikey: supabaseKey },
        cache: "no-store",
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((settings: { external?: { google?: boolean } } | null) => {
          if (!active) return;
          const enabled = Boolean(settings?.external?.google);
          supaEnabledRef.current = enabled;
          setSupabaseGoogleEnabled(enabled);
        })
        .catch(() => {});
    }

    if (!googleClientId) return;

    // 2. Initialize official Google Identity Services whenever Google Client ID is set
    const initGis = async () => {
      if (!active || !window.google?.accounts?.id || !gisContainerRef.current) return;
      const { raw, hashed } = await generateNoncePair();
      nonceRef.current = raw;

      window.google.accounts.id.initialize({
        client_id: googleClientId,
        nonce: hashed,
        use_fedcm_for_prompt: true,
        callback: async (response) => {
          if (!response.credential) return;
          setLoading(true);
          try {
            let redirectTo = "/student/dashboard";

            if (supaEnabledRef.current) {
              const supabase = createClient();
              const { error } = await supabase.auth.signInWithIdToken({
                provider: "google",
                token: response.credential,
                nonce: nonceRef.current,
              });
              if (!error) {
                const syncRes = await fetch("/api/auth/oauth-sync", {
                  method: "POST",
                });
                const syncData = await syncRes.json().catch(() => ({}));
                if (!syncRes.ok) {
                  toast.error(syncData.error || "Unable to complete Google sign-in.");
                  setLoading(false);
                  return;
                }
                redirectTo = syncData.redirectTo || redirectTo;
              } else {
                // Fall back to direct server RS256 Google ID token verification
                const verifyRes = await fetch("/api/auth/google-token", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    credential: response.credential,
                    nonce: nonceRef.current,
                  }),
                });
                const verifyData = await verifyRes.json().catch(() => ({}));
                if (!verifyRes.ok) {
                  toast.error(verifyData.error || "Google verification failed.");
                  setLoading(false);
                  return;
                }
                redirectTo = verifyData.redirectTo || redirectTo;
              }
            } else {
              // Direct server RS256 Google ID token verification -> genuine Supabase SSR session
              const verifyRes = await fetch("/api/auth/google-token", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  credential: response.credential,
                  nonce: nonceRef.current,
                }),
              });
              const verifyData = await verifyRes.json().catch(() => ({}));
              if (!verifyRes.ok) {
                toast.error(verifyData.error || "Google sign-in verification failed.");
                setLoading(false);
                return;
              }
              redirectTo = verifyData.redirectTo || redirectTo;
            }

            toast.success("Signed in with Google!");
            const dest =
              nextPath && nextPath.startsWith("/") ? nextPath : redirectTo;
            router.replace(dest);
            router.refresh();
          } catch {
            toast.error("Google authentication error.");
            setLoading(false);
          }
        },
      });

      const parentW = gisContainerRef.current.parentElement?.clientWidth || 320;
      const btnWidth = Math.min(340, Math.max(240, parentW - 4));
      gisContainerRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(gisContainerRef.current, {
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        width: btnWidth,
      });
      setGisReady(true);
    };

    if (window.google?.accounts?.id) {
      initGis();
    } else {
      const existing = document.getElementById("google-gsi-client");
      if (!existing) {
        const script = document.createElement("script");
        script.id = "google-gsi-client";
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.onload = () => initGis();
        document.head.appendChild(script);
      } else {
        existing.addEventListener("load", () => initGis(), { once: true });
      }
    }

    return () => {
      active = false;
    };
  }, [googleClientId, nextPath, router]);

  async function handleFallbackClick() {
    setLoading(true);
    try {
      if (supabaseGoogleEnabled) {
        const supabase = createClient();
        const callbackUrl = new URL("/auth/callback", window.location.origin);
        if (nextPath && nextPath.startsWith("/")) {
          callbackUrl.searchParams.set("next", nextPath);
        }

        const { error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: callbackUrl.toString(),
            queryParams: {
              prompt: "select_account",
            },
          },
        });

        if (error) {
          toast.error(error.message || "Google sign-in failed.");
          setLoading(false);
        }
        return;
      }

      if (window.google?.accounts?.id) {
        window.google.accounts.id.prompt((notification) => {
          if (notification.isNotDisplayed?.() || notification.isSkippedMoment?.()) {
            const reason =
              notification.getNotDisplayedReason?.() ||
              notification.getSkippedReason?.() ||
              "";
            toast.info(
              reason
                ? `Google prompt paused (${reason}). Allow third-party sign-in or add ${window.location.origin} to Authorized JavaScript origins in Google Cloud Console.`
                : `Click the Google button or allow sign-in for ${window.location.origin}.`
            );
            setLoading(false);
          }
        });
        return;
      }

      toast.info(
        googleClientId
          ? "Loading Google Sign-In script… Please try again in a moment."
          : "Configure NEXT_PUBLIC_GOOGLE_CLIENT_ID in environment variables for Google Sign-In."
      );
      setLoading(false);
    } catch {
      toast.error("Unable to start Google sign-in right now.");
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <div
        ref={gisContainerRef}
        className={
          gisReady
            ? "flex w-full justify-center overflow-hidden rounded-lg transition-opacity"
            : "hidden"
        }
      />
      {!gisReady || loading ? (
        <Button
          type="button"
          variant="outline"
          className="w-full gap-2.5 bg-background font-medium"
          onClick={handleFallbackClick}
          disabled={loading}
        >
          <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          <span>{loading ? "Signing in with Google..." : label}</span>
        </Button>
      ) : null}
    </div>
  );
}
