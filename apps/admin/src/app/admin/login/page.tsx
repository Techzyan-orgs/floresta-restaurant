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
import { useT } from "@/lib/i18n/I18nProvider";
import { activeTranslator } from "@/lib/i18n/translate";
import { LanguageSwitcher } from "@/components/admin/LanguageSwitcher";

/** Only same-site admin paths are allowed as the post-login destination. */
function nextPath(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && /^\/admin(\/[a-z-]*)*$/.test(next) && next !== "/admin/login" ? next : "/admin";
}

export default function AdminLoginPage() {
  const router = useRouter();
  const t = useT();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [mfaStep, setMfaStep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [configured, setConfigured] = useState(true);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const captchaRef = useRef<TurnstileHandle>(null);

  // Already signed in (e.g. refresh): finish two-step if needed, else go straight in
  useEffect(() => {
    (async () => {
      if (new URLSearchParams(window.location.search).get("denied")) setError(activeTranslator()("error.notMember"));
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
    if (TURNSTILE_ENABLED && !captcha) return setError(t("error.captcha"));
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
          <span className="mt-3 rounded-full bg-brand-soft px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-soft-ink">{t("shell.portal")}</span>
        </div>

        {!configured ? (
          <Notice tone="info">
            {t("login.notConfigured")}
          </Notice>
        ) : mfaStep ? (
          <form onSubmit={onCode} className="space-y-4">
            <div className="text-center">
              <ShieldCheck className="mx-auto size-8 text-brand-text" aria-hidden />
              <h1 className="mt-2 font-display text-lg font-semibold text-ink">{t("login.mfaTitle")}</h1>
              <p className="mt-1 text-sm text-ink-muted">{t("login.mfaBody")}</p>
            </div>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                aria-label={t("login.codeLabel")}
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
              {busy ? <Spinner /> : <ShieldCheck className="size-4" aria-hidden />} {t("login.verify")}
            </button>
            <button
              type="button"
              onClick={() => void differentAccount()}
              className="w-full text-center text-xs font-medium text-ink-muted hover:text-ink"
            >
              {t("login.differentAccount")}
            </button>
          </form>
        ) : (
          <form onSubmit={onPassword} className="space-y-4">
            <div className="text-center">
              <h1 className="font-display text-lg font-semibold text-ink">{t("login.title")}</h1>
              <p className="mt-1 text-sm text-ink-muted">{t("login.body")}</p>
            </div>
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-xs font-semibold text-ink-muted">
                {t("login.email")}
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
                {t("login.password")}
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
                  placeholder={t("login.password")}
                  className={cn(inputClass, "pl-9")}
                />
              </div>
            </div>
            {TURNSTILE_ENABLED && <TurnstileWidget ref={captchaRef} action="login" onToken={setCaptcha} />}
            {error && <Notice tone="error">{error}</Notice>}
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-2.5 text-sm font-semibold text-on-brand shadow-sm transition hover:bg-brand-hover disabled:opacity-60"
            >
              {busy ? <Spinner /> : <LogIn className="size-4" aria-hidden />} {t("login.signIn")}
            </button>
            <p className="text-center text-[11px] text-ink-subtle">{t("login.forgot")}</p>
          </form>
        )}

        <Link href={`${site.url}/`} className="mt-5 block text-center text-xs font-medium text-ink-muted hover:text-brand-text">
          {t("login.backToSite")}
        </Link>
        <LanguageSwitcher className="mx-auto mt-4 max-w-56" />
      </div>
    </div>
  );
}
