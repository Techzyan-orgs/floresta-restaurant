"use client";

import { KeyRound, Lock, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Notice, Spinner, inputClass } from "@/components/admin/ui";
import { Logo } from "@shared/components/ui/Logo";
import { ApiError, apiGet, apiPost } from "@/lib/api";
import { cn } from "@shared/lib/format";

type Step = "checking" | "invalid" | "code" | "password" | "done";

/**
 * Target of the "Forgot your password?" email (Supabase Auth recovery link).
 *
 * The link arrives with Supabase's one-time sign-in in the address bar
 * (#access_token=…&refresh_token=…&type=recovery). This page hands it to the portal's
 * server straight away and wipes it from the address bar and history; from then on it
 * lives only in the encrypted, HttpOnly session cookie. The server accepts it only when
 * Supabase confirms it AND the token itself records a password-recovery sign-in from
 * the last 15 minutes, so an ordinary session can never be turned into a reset session.
 * Accounts with two-step verification must also enter a code before the new password
 * is accepted.
 * Requires https://<admin host>/admin/reset in Supabase → Auth → URL Configuration → Redirect URLs.
 */
export default function ResetPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("checking");
  const [code, setCode] = useState("");
  const [pw, setPw] = useState({ next: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [configured, setConfigured] = useState(true);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    // The sign-in must not stay in the address bar or the browser history
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
    (async () => {
      try {
        const accessToken = hash.get("access_token");
        const refreshToken = hash.get("refresh_token");
        if (accessToken && refreshToken && hash.get("type") === "recovery") {
          const res = await apiPost<{ mfa: boolean }>("auth/recovery", { accessToken, refreshToken });
          setStep(res.mfa ? "code" : "password");
          return;
        }
        // Reloaded after the link was accepted: carry on where it was
        const s = await apiGet<{ recovery: boolean; mfaPending: boolean }>("auth/session");
        setStep(s.recovery ? (s.mfaPending ? "code" : "password") : "invalid");
      } catch (err) {
        if (err instanceof ApiError && err.code === "NOT_CONFIGURED") setConfigured(false);
        setStep("invalid");
      }
    })();
  }, []);

  async function onCode(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await apiPost("auth/mfa", { code: code.trim() });
      setStep("password");
    } catch {
      setError("That code didn't work. Use the latest 6-digit code from your authenticator app.");
    } finally {
      setBusy(false);
    }
  }

  async function onPassword(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (pw.next.length < 12) return setError("Use at least 12 characters.");
    if (pw.next !== pw.confirm) return setError("The two passwords don't match.");
    setBusy(true);
    setError(null);
    try {
      // Anyone still signed in with the old password is signed out by the server
      await apiPost("auth/set-password", { password: pw.next });
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.code === "LINK_INVALID") return setStep("invalid");
      return setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
    setBusy(false);
    setStep("done");
    setTimeout(() => router.replace("/admin"), 1500);
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas p-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-raised sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <Logo className="h-28" />
          <span className="mt-3 rounded-full bg-brand-soft px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-soft-ink">Admin Portal</span>
        </div>

        {!configured ? (
          <Notice tone="info">The admin portal isn&apos;t configured yet.</Notice>
        ) : step === "checking" ? (
          <p className="flex items-center justify-center gap-2 text-sm text-ink-muted">
            <Spinner /> Checking your link…
          </p>
        ) : step === "invalid" ? (
          <div className="space-y-4 text-center">
            <Notice tone="error">This link has expired or was already used. Ask for a new one from the sign-in page.</Notice>
            <Link href="/admin/login" className="text-sm font-semibold text-brand-text hover:underline">
              Back to sign in
            </Link>
          </div>
        ) : step === "code" ? (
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
            <button type="submit" disabled={busy || code.length !== 6} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-2.5 text-sm font-semibold text-on-brand hover:bg-brand-hover disabled:opacity-60">
              {busy ? <Spinner /> : <ShieldCheck className="size-4" aria-hidden />} Verify
            </button>
          </form>
        ) : step === "password" ? (
          <form onSubmit={onPassword} className="space-y-4">
            <div className="text-center">
              <Lock className="mx-auto size-8 text-brand-text" aria-hidden />
              <h1 className="mt-2 font-display text-lg font-semibold text-ink">Choose a new password</h1>
              <p className="mt-1 text-sm text-ink-muted">At least 12 characters. A short sentence works well.</p>
            </div>
            <input type="password" autoComplete="new-password" aria-label="New password" placeholder="New password" value={pw.next} onChange={(e) => setPw((p) => ({ ...p, next: e.target.value }))} className={inputClass} />
            <input type="password" autoComplete="new-password" aria-label="Repeat new password" placeholder="Repeat new password" value={pw.confirm} onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} className={inputClass} />
            {error && <Notice tone="error">{error}</Notice>}
            <button type="submit" disabled={busy || !pw.next} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-2.5 text-sm font-semibold text-on-brand hover:bg-brand-hover disabled:opacity-60">
              {busy ? <Spinner /> : <Lock className="size-4" aria-hidden />} Save new password
            </button>
          </form>
        ) : (
          <Notice tone="success">Password changed. Opening the admin portal…</Notice>
        )}
      </div>
    </div>
  );
}
