"use client";

import { KeyRound, Lock, LogIn, Mail, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { site } from "@shared/config/site";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Notice, Spinner, errorText, inputClass } from "@/components/admin/ui";
import { Logo } from "@shared/components/ui/Logo";
import { TURNSTILE_ENABLED, TurnstileWidget, type TurnstileHandle } from "@shared/components/ui/TurnstileWidget";
import { ApiError, apiGet, apiPost } from "@/lib/api";
import { cn } from "@shared/lib/format";

/** Only same-site admin paths are allowed as the post-login destination. */
function nextPath(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && /^\/admin(\/[a-z-]*)*$/.test(next) && next !== "/admin/login" ? next : "/admin";
}

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [mfaStep, setMfaStep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [forgot, setForgot] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const captchaRef = useRef<TurnstileHandle>(null);

  // Already signed in (e.g. refresh): finish two-step if needed, else go straight in
  useEffect(() => {
    (async () => {
      if (new URLSearchParams(window.location.search).get("denied")) setError("This account is not a staff member of this cafe.");
      try {
        const s = await apiGet<{ signedIn: boolean; mfaPending: boolean }>("auth/session");
        if (s.mfaPending) setMfaStep(true);
        else if (s.signedIn) router.replace(nextPath());
      } catch (err) {
        if (err instanceof ApiError && err.code === "NOT_CONFIGURED") setConfigured(false);
      }
    })();
  }, [router]);

  async function onPassword(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (TURNSTILE_ENABLED && !captcha) return setError("Please complete the security check.");
    setBusy(true);
    setError(null);
    try {
      // The password goes to this portal's own server, which signs in with Supabase; no token reaches the browser
      const res = await apiPost<{ mfa: boolean }>("auth/login", { email: email.trim(), password, captchaToken: captcha });
      setPassword("");
      if (res.mfa) setMfaStep(true);
      else router.replace(nextPath());
    } catch (err) {
      setError(errorText(err));
    } finally {
      captchaRef.current?.reset();
      setCaptcha(null);
      setBusy(false);
    }
  }

  /** Sends a password-reset link (Supabase Auth email) that opens /admin/reset */
  async function onForgot(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter the email address you sign in with.");
    if (TURNSTILE_ENABLED && !captcha) return setError("Please complete the security check.");
    setBusy(true);
    setError(null);
    try {
      // Same answer whether or not the address has an account, so the form can't be used to probe for staff emails
      await apiPost("auth/forgot", { email: email.trim(), captchaToken: captcha });
      setInfo("If that email belongs to a staff account, a link to set a new password is on its way. It works once, for one hour.");
      setForgot(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      captchaRef.current?.reset();
      setCaptcha(null);
      setBusy(false);
    }
  }

  async function onCode(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await apiPost("auth/mfa", { code: code.trim() });
      router.replace(nextPath());
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  async function differentAccount() {
    await apiPost("auth/logout").catch(() => undefined);
    setMfaStep(false);
    setCode("");
    setError(null);
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-canvas p-4">
      <div className="relative w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-raised sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <Logo className="h-28" />
          <span className="mt-3 rounded-full bg-brand-soft px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-soft-ink">Admin Portal</span>
        </div>

        {!configured ? (
          <Notice tone="info">
            The admin portal isn&apos;t configured yet. Add the Supabase keys, <code>NEXT_PUBLIC_CAFE_ID</code> and <code>ADMIN_SESSION_SECRET</code> to <code>.env.local</code>.
          </Notice>
        ) : mfaStep ? (
          <form onSubmit={onCode} className="space-y-4">
            <div className="text-center">
              <ShieldCheck className="mx-auto size-8 text-brand-text" aria-hidden />
              <h1 className="mt-2 font-display text-lg font-semibold text-ink">Two-step verification</h1>
              <p className="mt-1 text-sm text-ink-muted">Enter the 6-digit code from your authenticator app.</p>
            </div>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                aria-label="Authentication code"
                placeholder="123456"
                className={cn(inputClass, "pl-9 text-center font-mono text-lg tracking-[0.4em]")}
              />
            </div>
            {error && <Notice tone="error">{error}</Notice>}
            <button
              type="submit"
              disabled={busy || code.length !== 6}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-2.5 text-sm font-semibold text-on-brand shadow-sm transition hover:bg-brand-hover disabled:opacity-60"
            >
              {busy ? <Spinner /> : <ShieldCheck className="size-4" aria-hidden />} Verify
            </button>
            <button
              type="button"
              onClick={() => void differentAccount()}
              className="w-full text-center text-xs font-medium text-ink-muted hover:text-ink"
            >
              Use a different account
            </button>
          </form>
        ) : forgot ? (
          <form onSubmit={onForgot} className="space-y-4">
            <div className="text-center">
              <h1 className="font-display text-lg font-semibold text-ink">Reset your password</h1>
              <p className="mt-1 text-sm text-ink-muted">We&apos;ll email you a link to choose a new password.</p>
            </div>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required aria-label="Email" placeholder="you@example.com" className={cn(inputClass, "pl-9")} />
            </div>
            {TURNSTILE_ENABLED && <TurnstileWidget ref={captchaRef} action="login" onToken={setCaptcha} />}
            {error && <Notice tone="error">{error}</Notice>}
            <button type="submit" disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-2.5 text-sm font-semibold text-on-brand shadow-sm transition hover:bg-brand-hover disabled:opacity-60">
              {busy ? <Spinner /> : <Mail className="size-4" aria-hidden />} Send reset link
            </button>
            <button type="button" onClick={() => { setForgot(false); setError(null); }} className="w-full text-center text-xs font-medium text-ink-muted hover:text-ink">
              Back to sign in
            </button>
          </form>
        ) : (
          <form onSubmit={onPassword} className="space-y-4">
            <div className="text-center">
              <h1 className="font-display text-lg font-semibold text-ink">Staff sign in</h1>
              <p className="mt-1 text-sm text-ink-muted">Use the email and password the owner set up for you.</p>
            </div>
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-xs font-semibold text-ink-muted">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                  required
                  id="login-email"
                  placeholder="you@example.com"
                  className={cn(inputClass, "pl-9")}
                />
              </div>
            </div>
            <div>
              <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold text-ink-muted">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                  id="login-password"
                  placeholder="Password"
                  className={cn(inputClass, "pl-9")}
                />
              </div>
            </div>
            {TURNSTILE_ENABLED && <TurnstileWidget ref={captchaRef} action="login" onToken={setCaptcha} />}
            {info && <Notice tone="success">{info}</Notice>}
            {error && <Notice tone="error">{error}</Notice>}
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-2.5 text-sm font-semibold text-on-brand shadow-sm transition hover:bg-brand-hover disabled:opacity-60"
            >
              {busy ? <Spinner /> : <LogIn className="size-4" aria-hidden />} Sign in
            </button>
            <button type="button" onClick={() => { setForgot(true); setError(null); setInfo(null); }} className="w-full text-center text-xs font-medium text-brand-text hover:underline">
              Forgot your password?
            </button>
            <p className="text-center text-[11px] text-ink-subtle">Accounts are created by the owner. There is no public sign-up.</p>
          </form>
        )}

        <Link href={`${site.url}/`} className="mt-5 block text-center text-xs font-medium text-ink-muted hover:text-brand-text">
          ← Back to the website
        </Link>
      </div>
    </div>
  );
}
