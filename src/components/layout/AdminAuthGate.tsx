"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Database,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  X,
} from "lucide-react";
import { getApiBaseUrl } from "@/lib/adminStore";
import { cn } from "@/lib/utils";

interface AdminAuthGateProps {
  onSignIn: (token: string) => void;
  exiting?: boolean;
}

const CAPABILITIES = [
  {
    icon: ShieldCheck,
    title: "IAM Role-Based Access",
    detail: "Granular View & Manage policies enforced per user ID.",
    tone: "text-[#FFCA20]",
  },
  {
    icon: Database,
    title: "Google Sheets & Drive Storage",
    detail: "Direct Express API backed by Google Sheets DB and Drive storage.",
    tone: "text-sky-400",
  },
  {
    icon: Globe,
    title: "Live Website & Visitor Sync",
    detail: "Manage inquiries, events, CMS content, and visitor analytics.",
    tone: "text-emerald-400",
  },
];

const emptySubscribe = () => () => {};

function useIsHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

const LOCKOUT_STORAGE_KEY = "eq14_admin_login_lockout";

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function AdminAuthGate({ onSignIn, exiting = false }: AdminAuthGateProps) {
  const hydrated = useIsHydrated();
  const [email, setEmail] = useState("admin@equation14.com");
  const [passcode, setPasscode] = useState("");
  const [showPasscode, setShowPasscode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const [lockedUntilMs, setLockedUntilMs] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  // Keep lockout countdown & sessionStorage sync inside timer callbacks (satisfies React Compiler/ESLint rules).
  useEffect(() => {
    const syncCountdown = () => {
      let targetUntil = lockedUntilMs;
      if (!targetUntil) {
        try {
          const raw = window.localStorage.getItem(LOCKOUT_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as { lockedUntilMs?: number };
            if (typeof parsed.lockedUntilMs === "number" && parsed.lockedUntilMs > Date.now()) {
              targetUntil = parsed.lockedUntilMs;
              setLockedUntilMs(targetUntil);
            } else {
              window.localStorage.removeItem(LOCKOUT_STORAGE_KEY);
            }
          }
        } catch {
          // Ignore storage errors in restricted contexts
        }
      }

      if (!targetUntil) {
        setSecondsLeft((prev) => (prev === 0 ? prev : 0));
        return;
      }

      const remaining = Math.ceil((targetUntil - Date.now()) / 1000);
      if (remaining <= 0) {
        setLockedUntilMs(null);
        setSecondsLeft(0);
        setRemainingAttempts(null);
        setError("");
        try {
          window.localStorage.removeItem(LOCKOUT_STORAGE_KEY);
        } catch {
          // Ignore
        }
        return;
      }

      setSecondsLeft(remaining);
    };

    const initialTimer = window.setTimeout(syncCountdown, 0);
    if (!lockedUntilMs) {
      return () => window.clearTimeout(initialTimer);
    }
    const interval = window.setInterval(syncCountdown, 1000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [lockedUntilMs]);

  const isLocked = secondsLeft > 0;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isLocked) return;

    if (!email.trim() || !passcode.trim()) {
      setError("Please enter your work email and password.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), passcode }),
      });

      const json = (await res.json()) as {
        ok?: boolean;
        token?: string;
        error?: string;
        code?: string;
        retryAfterSeconds?: number;
        lockedUntil?: string;
        remainingAttempts?: number;
      };

      if (res.status === 429 || json.code === "RATE_LIMITED") {
        const headerRetry = Number(res.headers.get("Retry-After") || 0);
        const retrySecs =
          typeof json.retryAfterSeconds === "number" && json.retryAfterSeconds > 0
            ? json.retryAfterSeconds
            : headerRetry > 0
              ? headerRetry
              : 900;
        const parsedUntil = json.lockedUntil ? Date.parse(json.lockedUntil) : NaN;
        const untilMs = Number.isFinite(parsedUntil)
          ? parsedUntil
          : Date.now() + retrySecs * 1000;

        setLockedUntilMs(untilMs);
        setSecondsLeft(Math.max(1, Math.ceil((untilMs - Date.now()) / 1000)));
        setRemainingAttempts(0);
        setError(
          json.error ||
            "Too many failed login attempts. Please wait for the cooldown before trying again."
        );
        try {
          window.localStorage.setItem(
            LOCKOUT_STORAGE_KEY,
            JSON.stringify({ lockedUntilMs: untilMs })
          );
        } catch {
          // Ignore
        }
        return;
      }

      if (!res.ok || !json.ok || !json.token) {
        if (typeof json.remainingAttempts === "number") {
          setRemainingAttempts(json.remainingAttempts);
        }
        setError(json.error || "Invalid credentials. Verify your email or password.");
        return;
      }

      setRemainingAttempts(null);
      setLockedUntilMs(null);
      try {
        window.localStorage.removeItem(LOCKOUT_STORAGE_KEY);
      } catch {
        // Ignore
      }
      onSignIn(json.token);
    } catch {
      setError("Unable to reach the backend API. Ensure the Express server is running.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={cn(
        "flex min-h-screen overflow-hidden",
        exiting ? "pointer-events-none fixed inset-0 z-50 bg-transparent" : "relative bg-[#040812]"
      )}
    >
      {/* Left Half flying in from Left -> collides along 60%/40%, exits back Left on login */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 hidden bg-[#070D19] lg:block",
          exiting ? "eq-anim-left-exit" : "eq-anim-left-collide"
        )}
        style={{ clipPath: "polygon(0 0, 60.4% 0, 40.4% 100%, 0 100%)" }}
      >
        <div
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage: "radial-gradient(rgba(148,163,184,0.28) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
        <div className="absolute -top-28 -left-24 h-96 w-96 rounded-full bg-[#0369A1]/22 blur-3xl" />
        <div className="absolute bottom-0 left-1/5 h-80 w-80 rounded-full bg-[#FFCA20]/12 blur-3xl" />
      </div>

      {/* Right Light Half flying in from Right -> exits back Right on login */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 hidden bg-[#F8FAFC] lg:block",
          exiting ? "eq-anim-right-exit" : "eq-anim-right-collide"
        )}
        style={{ clipPath: "polygon(60% 0, 100% 0, 100% 100%, 40% 100%)" }}
      />
      {/* Mobile clean light canvas fallback */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 bg-[#F8FAFC] lg:hidden",
          exiting && "eq-anim-content-exit"
        )}
      />

      {/* Brief Collision Impact Flash right along the Diagonal Seam (fades cleanly to zero) */}
      {!exiting && (
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="eq-anim-impact pointer-events-none absolute inset-0 z-20 hidden h-full w-full lg:block"
        >
          <defs>
            <linearGradient id="eq14-impact-beam" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFCA20" stopOpacity="0.9" />
              <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.9" />
            </linearGradient>
          </defs>
          <line
            x1="60"
            y1="0"
            x2="40"
            y2="100"
            stroke="url(#eq14-impact-beam)"
            strokeWidth="0.65"
          />
        </svg>
      )}

      {/* Main Split Foreground */}
      <div
        className={cn(
          "relative z-10 grid w-full lg:grid-cols-12",
          exiting && "eq-anim-content-exit"
        )}
      >
        {/* Left Dark Content Column (appears right after collision) */}
        <section className="hidden flex-col justify-between px-10 py-11 text-white lg:col-span-5 lg:flex xl:px-14">
          <div
            className={cn("flex items-center gap-3", !exiting && "eq-anim-rise")}
            style={exiting ? undefined : { animationDelay: "0.62s" }}
          >
            <div className="inline-flex items-center justify-center rounded-xl bg-white px-4 py-1.5 shadow-[0_10px_30px_-8px_rgba(255,202,32,0.35)]">
              <Image
                src="/logo.png"
                alt="EQ14"
                width={1536}
                height={1024}
                sizes="150px"
                priority
                className="h-10 w-auto object-contain"
              />
            </div>
            <span className="rounded-full border border-white/15 bg-white/8 px-3 py-1 text-[11px] font-semibold tracking-wider text-slate-300 uppercase">
              Admin Panel
            </span>
          </div>

          <div className="my-auto max-w-md py-8">
            <p
              className={cn(
                "text-xs font-bold tracking-[0.18em] text-[#FFCA20] uppercase",
                !exiting && "eq-anim-gold-tag"
              )}
            >
              EQ14 · Empower. Evolve. Execute.
            </p>
            <h1
              className={cn(
                "mt-3 text-4xl leading-[1.18] font-bold tracking-tight text-white",
                !exiting && "eq-anim-title"
              )}
            >
              EQ14 Admin Panel
            </h1>
            <p
              className={cn(
                "mt-3 text-sm leading-relaxed text-slate-300",
                !exiting && "eq-anim-rise"
              )}
              style={exiting ? undefined : { animationDelay: "0.92s" }}
            >
              Central operations workspace for Corporate Training &amp; Corporate Canvas — inquiries,
              visitor logs, live CMS, and IAM user permissions.
            </p>

            <ul className="mt-8 space-y-4 border-t border-white/10 pt-7">
              {CAPABILITIES.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <li
                    key={item.title}
                    className={cn("flex items-start gap-3", !exiting && "eq-anim-rise")}
                    style={exiting ? undefined : { animationDelay: `${1.04 + idx * 0.11}s` }}
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/6">
                      <Icon className={`h-4 w-4 ${item.tone}`} aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-white">{item.title}</p>
                      <p className="mt-0.5 text-xs text-slate-400">{item.detail}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div
            className={cn(
              "max-w-sm border-t border-white/10 pt-5 text-xs text-slate-400",
              !exiting && "eq-anim-rise"
            )}
            style={exiting ? undefined : { animationDelay: "1.35s" }}
          >
            <p>© {new Date().getFullYear()} EQ14 · Corporate Training &amp; Canvas</p>
          </div>
        </section>

        {/* Right White Half + Centered Login Card */}
        <section className="flex flex-col items-center justify-center px-4 py-10 sm:px-8 lg:col-span-7 lg:pl-16">
          <div
            className={cn(
              "w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_24px_70px_-24px_rgba(15,23,42,0.18)]",
              !exiting && "eq-anim-card"
            )}
          >

            <div className="p-7 sm:p-9">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Image
                    src="/logo.png"
                    alt="EQ14"
                    width={1536}
                    height={1024}
                    sizes="120px"
                    priority
                    className="h-9 w-auto object-contain lg:hidden"
                  />
                  <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                    Sign in to Admin
                  </h2>
                </div>

                <span
                  aria-hidden="true"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600"
                >
                  <Lock className="h-4 w-4" />
                </span>
              </div>

              {!hydrated ? (
                <div className="mt-6 space-y-5" aria-hidden="true">
                  <div>
                    <div className="h-4 w-24 rounded bg-slate-200/80" />
                    <div className="mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70" />
                  </div>
                  <div>
                    <div className="h-4 w-20 rounded bg-slate-200/80" />
                    <div className="mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70" />
                  </div>
                  <div className="h-12 w-full rounded-xl bg-[#0F172A]/85" />
                </div>
              ) : (
              <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                <div>
                  <label
                    htmlFor="admin-email"
                    className="block text-xs font-semibold tracking-wider text-slate-700 uppercase"
                  >
                    Work Email
                  </label>
                  <div className="relative mt-1.5 flex items-center" suppressHydrationWarning>
                    <Mail
                      className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="admin-email"
                      type="email"
                      autoComplete="email"
                      placeholder="name@equation14.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      suppressHydrationWarning
                      className="h-12 w-full rounded-xl border border-slate-300 bg-slate-50/50 pr-10 pl-10 text-sm font-medium text-slate-900 transition-colors focus:border-[#0369A1] focus:bg-white focus:outline-none focus-visible:!outline-none focus:ring-2 focus:ring-[#0369A1]/15"
                    />
                    {email && (
                      <button
                        type="button"
                        aria-label="Clear email"
                        onClick={() => setEmail("")}
                        className="absolute right-2.5 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-passcode"
                    className="block text-xs font-semibold tracking-wider text-slate-700 uppercase"
                  >
                    Password
                  </label>
                  <div className="relative mt-1.5 flex items-center" suppressHydrationWarning>
                    <KeyRound
                      className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="admin-passcode"
                      type={showPasscode ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      suppressHydrationWarning
                      className="h-12 w-full rounded-xl border border-slate-300 bg-slate-50/50 pr-11 pl-10 text-sm font-medium text-slate-900 transition-colors focus:border-[#0369A1] focus:bg-white focus:outline-none focus-visible:!outline-none focus:ring-2 focus:ring-[#0369A1]/15"
                    />
                    <button
                      type="button"
                      aria-label={showPasscode ? "Hide password" : "Show password"}
                      onClick={() => setShowPasscode((prev) => !prev)}
                      className="absolute right-2.5 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
                    >
                      {showPasscode ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {isLocked ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs font-semibold text-amber-900"
                  >
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                    <div className="space-y-1">
                      <p>{error || "Login temporarily rate-limited due to repeated attempts."}</p>
                      <p className="font-mono text-[11px] text-amber-700">
                        Try again in {formatCountdown(secondsLeft)}
                      </p>
                    </div>
                  </div>
                ) : (
                  error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <div className="space-y-0.5">
                        <p>{error}</p>
                        {typeof remainingAttempts === "number" && remainingAttempts > 0 && (
                          <p className="text-[11px] font-medium text-rose-600">
                            {remainingAttempts} {remainingAttempts === 1 ? "attempt" : "attempts"} remaining before 15-minute lockout.
                          </p>
                        )}
                      </div>
                    </div>
                  )
                )}

                <button
                  type="submit"
                  disabled={submitting || isLocked}
                  className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 text-sm font-semibold text-white shadow-[0_10px_25px_-8px_rgba(15,23,42,0.5)] transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#1E293B] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>
                    {isLocked
                      ? `Locked (${formatCountdown(secondsLeft)})`
                      : submitting
                        ? "Logging in..."
                        : "Login"}
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#FFCA20]" aria-hidden="true" />
                </button>

                <p className="flex items-center justify-center gap-1.5 text-center text-[11px] font-medium text-slate-500">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Protected by login rate limiting (max 5 failed attempts / 15 min)</span>
                </p>
              </form>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
