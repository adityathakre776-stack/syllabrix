"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, Eye, EyeOff, KeyRound, Lightbulb, Lock, LogIn } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { GoogleSignInButton } from "@/components/auth/google-signin-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import "./lamp-login.css";

interface FireflySeed {
  id: number;
  size: number;
  dur: string;
  del: string;
  x1: string;
  y1: string;
  x2: string;
  y2: string;
  x3: string;
  y3: string;
  x4: string;
  y4: string;
  x5: string;
  y5: string;
}

const FIREFLY_SEEDS: FireflySeed[] = Array.from({ length: 16 }, (_, idx) => {
  const s = (n: number) => ((idx * 37 + n * 53) % 92) + 4;
  return {
    id: idx,
    size: 3 + (idx % 4),
    dur: `${34 + (idx % 6) * 5}s`,
    del: `${(idx % 5) * 0.6}s`,
    x1: `${s(1)}vw`,
    y1: `${s(2)}vh`,
    x2: `${s(3)}vw`,
    y2: `${s(4)}vh`,
    x3: `${s(5)}vw`,
    y3: `${s(6)}vh`,
    x4: `${s(7)}vw`,
    y4: `${s(8)}vh`,
    x5: `${s(9)}vw`,
    y5: `${s(10)}vh`,
  };
});

function LampSearchParamsSync({
  onParams,
}: {
  onParams: (nextPath: string | null) => void;
}) {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const authError = searchParams.get("error");

  useEffect(() => {
    onParams(nextPath);
  }, [nextPath, onParams]);

  useEffect(() => {
    if (authError === "auth_callback_failed") {
      toast.error("Google sign-in could not be verified. Please try again.");
    } else if (authError === "account_inactive") {
      toast.error("Your account is deactivated. Please contact your administrator.");
    } else if (authError === "student_profile_missing") {
      toast.error("Student profile is not active yet. Please contact your administrator.");
    }
  }, [authError]);

  return null;
}

export function AnimatedLampLogin() {
  const router = useRouter();
  const [nextPath, setNextPath] = useState<string | null>(null);

  const [lampOn, setLampOn] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const dragStartRef = useRef({ x: 0, y: 0, moved: false });

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  function handlePointerDown(e: React.PointerEvent<HTMLButtonElement>) {
    setDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, moved: false };
    setDragOffset({ x: 0, y: 0 });
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLButtonElement>) {
    if (!dragging) return;
    const dx = Math.max(-35, Math.min(35, (e.clientX - dragStartRef.current.x) * 0.3));
    const dy = Math.min(165, Math.max(0, e.clientY - dragStartRef.current.y) * 0.65);
    if (Math.abs(dx) > 4 || dy > 6) {
      dragStartRef.current.moved = true;
    }
    setDragOffset({ x: dx, y: dy });
  }

  function handlePointerUp() {
    if (!dragging) return;
    const pulled = dragOffset.y > 24 || !dragStartRef.current.moved;
    setDragging(false);
    setDragOffset({ x: 0, y: 0 });
    if (pulled) {
      setLampOn((prev) => !prev);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        toast.error(
          data?.error ||
            (res.status >= 500
              ? "Server configuration error. Verify NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, and SUPABASE_SECRET_KEY in Vercel Environment Variables."
              : `Sign in failed (HTTP ${res.status}).`)
        );
        setLoading(false);
        return;
      }

      toast.success("Signed in successfully!");
      const destination =
        data.mustChangePassword
          ? "/change-password"
          : nextPath && nextPath.startsWith("/")
            ? nextPath
            : data.redirectTo;
      router.replace(destination);
      router.refresh();
    } catch {
      toast.error("Unable to reach authentication service.");
      setLoading(false);
    }
  }

  return (
    <main className={`syllabrix-lamp-room ${lampOn ? "is-on" : ""}`}>
      <Suspense fallback={null}>
        <LampSearchParamsSync onParams={setNextPath} />
      </Suspense>
      <div className="syllabrix-room-light" aria-hidden="true" />

      {lampOn ? (
        <div className="syllabrix-fireflies" aria-hidden="true">
          {FIREFLY_SEEDS.map((f) => (
            <span
              key={f.id}
              className="syllabrix-firefly"
              style={
                {
                  width: `${f.size}px`,
                  height: `${f.size}px`,
                  "--dur": f.dur,
                  "--del": f.del,
                  "--x1": f.x1,
                  "--y1": f.y1,
                  "--x2": f.x2,
                  "--y2": f.y2,
                  "--x3": f.x3,
                  "--y3": f.y3,
                  "--x4": f.x4,
                  "--y4": f.y4,
                  "--x5": f.x5,
                  "--y5": f.y5,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      ) : null}

      {/* Top Bar */}
      <header className="relative z-20 flex items-center justify-between px-6 py-4">
        <BrandLogo
          href="/"
          className="[&_.text-foreground]:text-white [&_.text-muted-foreground]:text-indigo-200"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setLampOn((v) => !v)}
          className="border-white/20 bg-white/10 text-white hover:bg-white/20"
        >
          <Lightbulb className={`size-4 ${lampOn ? "text-amber-300" : "text-slate-300"}`} />
          {lampOn ? "Turn Lamp Off" : "Turn Lamp On"}
        </Button>
      </header>

      {/* Interactive Split Stage */}
      <div className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-4 py-6 lg:grid-cols-12">
        {/* Left: Interactive Pull-String Desk Lamp */}
        <section className="relative flex flex-col items-center justify-center py-8 lg:col-span-6">
          <div
            className={`mb-8 flex flex-col items-center gap-2 text-center transition-all duration-500 ${
              lampOn ? "pointer-events-none opacity-0 -translate-y-4" : "opacity-100"
            }`}
          >
            <span className="text-sm font-medium tracking-wide text-slate-400">
              Pull or click the golden cord to illuminate login
            </span>
            <ArrowDown className="size-4 animate-bounce text-amber-300/80" />
          </div>

          <div className="syllabrix-lamp-container scale-105 sm:scale-110">
            <div className="syllabrix-lamp-glow" />
            <div className="syllabrix-lamp-head" />
            <div className="syllabrix-light-beam" />
            <div className="syllabrix-lamp-stem" />
            <div className="syllabrix-lamp-base" />
            <div className="syllabrix-desk-surface" />

            <svg className="syllabrix-string-svg" aria-hidden="true">
              <path d={`M 0 0 L ${dragOffset.x} ${80 + dragOffset.y}`} />
            </svg>

            <button
              type="button"
              aria-label="Pull lamp cord to toggle login light"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`syllabrix-string-handle ${dragging ? "dragging" : ""}`}
              style={{
                transform: `translate(${dragOffset.x}px, ${dragOffset.y}px)`,
              }}
            />
          </div>
        </section>

        {/* Right: Glowing Glassmorphism Login Card */}
        <section className="flex items-center justify-center lg:col-span-6">
          <div className="syllabrix-lamp-card w-full max-w-md p-7 sm:p-9">
            <div className="syllabrix-glass-line" />

            <div className="mb-6 space-y-1.5 text-center">
              <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-2xl bg-indigo-500/20 text-amber-300 ring-1 ring-amber-300/30">
                <Lock className="size-5" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-white">Welcome Back</h1>
              <p className="text-xs text-slate-300">
                Sign in with Google or your SYLLABRIX credentials
              </p>
            </div>

            <div className="space-y-4">
              <GoogleSignInButton nextPath={nextPath} />

              <div className="relative flex items-center justify-center">
                <span className="h-px w-full bg-white/15" />
                <span className="shrink-0 px-3 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  or continue with email
                </span>
                <span className="h-px w-full bg-white/15" />
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="identifier" className="text-xs text-slate-200">
                    Email, Username, or Student ID
                  </Label>
                  <Input
                    id="identifier"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="student@university.edu or SYL-2026-..."
                    className="border-white/15 bg-white/5 text-white placeholder:text-slate-400 focus-visible:border-amber-300/70 focus-visible:ring-amber-300/30"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password" className="text-xs text-slate-200">
                      Password
                    </Label>
                    <Link
                      href="/forgot-password"
                      className="text-xs font-medium text-amber-300 hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="border-white/15 bg-white/5 pr-10 text-white placeholder:text-slate-400 focus-visible:border-amber-300/70 focus-visible:ring-amber-300/30"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-300 font-bold text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.35)] hover:brightness-105"
                >
                  <LogIn className="size-4" />
                  {loading ? "Signing in..." : "Sign In"}
                </Button>
              </form>

              <div className="space-y-2 border-t border-white/10 pt-4 text-center text-xs text-slate-300">
                <p>
                  New student?{" "}
                  <Link href="/register" className="font-semibold text-amber-300 hover:underline">
                    Create student account
                  </Link>
                </p>
                <p className="flex items-center justify-center gap-1 text-slate-400">
                  <KeyRound className="size-3.5" />
                  First-time deployment?{" "}
                  <Link href="/setup" className="font-medium text-slate-200 hover:underline">
                    Admin Setup
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
