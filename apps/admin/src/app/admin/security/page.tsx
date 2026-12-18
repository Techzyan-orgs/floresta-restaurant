"use client";

/* eslint-disable @next/next/no-img-element -- Supabase returns the TOTP QR code as an SVG data URI */

import { KeyRound, Lock, ShieldCheck, ShieldOff, Smartphone } from "lucide-react";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { Card, CardTitle, Field, Notice, PageHeader, Spinner, errorText, inputClass, useLoader } from "@/components/admin/ui";
import { TURNSTILE_ENABLED, TurnstileWidget, type TurnstileHandle } from "@shared/components/ui/TurnstileWidget";
import { apiGet, apiPost } from "@/lib/api";
import { cn } from "@shared/lib/format";
import { useT } from "@/lib/i18n/I18nProvider";

interface Factor {
  id: string;
  friendly_name?: string;
  status: string;
  created_at: string;
}

/**
 * Spicy Garden /admin/security: authenticator-app two-step verification and password change.
 * Every step runs on the portal's server; passwords are checked there, never in the browser.
 */
export default function SecurityPage() {
  const { user, role } = useAdmin();
  const t = useT();
  const [factors, setFactors] = useState<Factor[] | null>(null);
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  // Removing two-step verification needs the password again
  const [removing, setRemoving] = useState<{ factor: Factor; password: string } | null>(null);
  // So does adding one: otherwise someone at an unlocked screen could bind their own phone
  const [starting, setStarting] = useState<string | null>(null);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const captchaRef = useRef<TurnstileHandle>(null);

  const load = useCallback(async () => {
    try {
      setFactors((await apiGet<{ factors: Factor[] }>("auth/factors")).factors);
    } catch (err) {
      setMessage({ tone: "error", text: errorText(err) });
    }
  }, []);

  useLoader(load);

  const verified = factors?.filter((f) => f.status === "verified") ?? [];

  async function startEnroll(e: FormEvent) {
    e.preventDefault();
    if (starting === null) return;
    setBusy(true);
    setMessage(null);
    try {
      // The server checks the password, then clears half-finished enrolments (Supabase allows only a few pending factors)
      setEnroll(await apiPost<{ id: string; qr: string; secret: string }>("auth/enroll", { password: starting, captchaToken: captcha }));
      setStarting(null);
      setCode("");
    } catch (err) {
      setMessage({ tone: "error", text: errorText(err) });
    } finally {
      captchaRef.current?.reset();
      setBusy(false);
    }
  }

  async function confirmEnroll(e: FormEvent) {
    e.preventDefault();
    if (!enroll) return;
    setBusy(true);
    try {
      await apiPost("auth/enroll-verify", { factorId: enroll.id, code: code.trim() });
    } catch (err) {
      setBusy(false);
      return setMessage({ tone: "error", text: errorText(err) });
    }
    setBusy(false);
    setEnroll(null);
    setMessage({ tone: "success", text: t("sc.onMsg") });
    await load();
  }

  async function remove(e: FormEvent) {
    e.preventDefault();
    if (!removing) return;
    setBusy(true);
    setMessage(null);
    try {
      // Someone at an unlocked, signed-in screen must not be able to switch the protection off:
      // the server checks the password and needs a two-step-verified session
      await apiPost("auth/unenroll", { factorId: removing.factor.id, password: removing.password, captchaToken: captcha });
    } catch (err) {
      setBusy(false);
      return setMessage({ tone: "error", text: errorText(err) });
    } finally {
      captchaRef.current?.reset();
    }
    setBusy(false);
    setRemoving(null);
    setMessage({ tone: "success", text: t("sc.removedMsg") });
    await load();
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (!pw.current) return setMessage({ tone: "error", text: t("sc.errCurrent") });
    if (pw.next.length < 12) return setMessage({ tone: "error", text: t("sc.errLength") });
    if (pw.next !== pw.confirm) return setMessage({ tone: "error", text: t("sc.errMatch") });
    if (pw.next === pw.current) return setMessage({ tone: "error", text: t("sc.errSame") });
    setBusy(true);
    try {
      // The server checks the current password first, so an unattended signed-in screen can't be used to take over the account
      await apiPost("auth/password", { current: pw.current, next: pw.next, captchaToken: captcha });
    } catch (err) {
      setBusy(false);
      return setMessage({ tone: "error", text: errorText(err) });
    } finally {
      captchaRef.current?.reset();
    }
    setBusy(false);
    setPw({ current: "", next: "", confirm: "" });
    setMessage({ tone: "success", text: t("sc.changed") });
  }

  return (
    <div>
      <PageHeader title={t("nav.security")} description={`${user.email} · ${t.dyn(`role.${role}`, `${role[0].toUpperCase()}${role.slice(1)}`)}`} />
      <div className="space-y-4">
        {message && <Notice tone={message.tone}>{message.text}</Notice>}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardTitle icon={<ShieldCheck className="size-4 text-brand-text" aria-hidden />}>{t("sc.twoStep")}</CardTitle>
            {!factors ? (
              <Spinner />
            ) : enroll ? (
              <form onSubmit={confirmEnroll} className="space-y-3">
                <p className="text-sm text-ink-muted">
                  {t("sc.scan")}
                </p>
                <div className="flex justify-center rounded-2xl bg-white p-3">
                  <img src={enroll.qr} alt={t("sc.qrAlt")} className="size-44" />
                </div>
                <p className="break-all text-center font-mono text-[11px] text-ink-subtle">{t("sc.cantScan", { secret: enroll.secret })}</p>
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  aria-label={t("sc.code")}
                  placeholder="123456"
                  className={cn(inputClass, "text-center font-mono text-lg tracking-[0.4em]")}
                />
                <div className="flex gap-2">
                  <button type="submit" disabled={busy || code.length !== 6} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand py-2.5 text-sm font-bold text-on-brand hover:bg-brand-hover disabled:opacity-60">
                    {busy && <Spinner />} {t("sc.turnOn")}
                  </button>
                  <button type="button" onClick={() => setEnroll(null)} className="rounded-xl px-4 text-sm font-semibold text-ink-muted hover:bg-surface-2">
                    {t("common.cancel")}
                  </button>
                </div>
              </form>
            ) : verified.length ? (
              <div className="space-y-3">
                <p className="rounded-xl bg-success-soft px-3 py-2 text-sm font-semibold text-success-ink">{t("sc.on")}</p>
                {verified.map((f) => (
                  <div key={f.id} className="flex items-center justify-between rounded-xl border border-line p-3 text-sm">
                    <span className="flex items-center gap-2 text-ink">
                      <Smartphone className="size-4 text-ink-subtle" aria-hidden /> {f.friendly_name || t("sc.app")}
                    </span>
                    <button type="button" onClick={() => setRemoving({ factor: f, password: "" })} disabled={busy} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-danger-ink hover:bg-danger-soft">
                      <ShieldOff className="size-3.5" aria-hidden /> {t("common.remove")}
                    </button>
                  </div>
                ))}
                {removing && (
                  <form onSubmit={remove} className="space-y-2 rounded-xl border border-danger/30 bg-danger-soft/40 p-3">
                    <p className="text-sm text-ink">{t("sc.offWarning")}</p>
                    <input type="text" name="username" autoComplete="username" value={user.email ?? ""} readOnly hidden />
                    <input
                      type="password"
                      autoComplete="current-password"
                      aria-label={t("sc.yourPassword")}
                      placeholder={t("sc.yourPassword")}
                      value={removing.password}
                      onChange={(e) => setRemoving({ ...removing, password: e.target.value })}
                      className={inputClass}
                    />
                    {TURNSTILE_ENABLED && <TurnstileWidget ref={captchaRef} action="login" onToken={setCaptcha} />}
                    <div className="flex gap-2">
                      <button type="submit" disabled={busy || !removing.password} className="flex items-center gap-2 rounded-xl bg-danger px-4 py-2 text-xs font-bold text-on-danger disabled:opacity-60">
                        {busy && <Spinner />} {t("sc.turnOff")}
                      </button>
                      <button type="button" onClick={() => setRemoving(null)} className="rounded-xl px-3 text-xs font-semibold text-ink-muted hover:bg-surface-2">
                        {t("common.cancel")}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning-ink">{t("sc.off")}</p>
                {starting === null ? (
                  <button type="button" onClick={() => setStarting("")} disabled={busy} className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover disabled:opacity-60">
                    <KeyRound className="size-4" aria-hidden /> {t("sc.setUp")}
                  </button>
                ) : (
                  <form onSubmit={startEnroll} className="space-y-2 rounded-xl border border-line p-3">
                    <p className="text-sm text-ink">{t("sc.enterToStart")}</p>
                    <input type="text" name="username" autoComplete="username" value={user.email ?? ""} readOnly hidden />
                    <input
                      type="password"
                      autoComplete="current-password"
                      aria-label={t("sc.yourPassword")}
                      placeholder={t("sc.yourPassword")}
                      value={starting}
                      onChange={(e) => setStarting(e.target.value)}
                      className={inputClass}
                    />
                    {TURNSTILE_ENABLED && <TurnstileWidget ref={captchaRef} action="login" onToken={setCaptcha} />}
                    <div className="flex gap-2">
                      <button type="submit" disabled={busy || !starting} className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-xs font-bold text-on-brand hover:bg-brand-hover disabled:opacity-60">
                        {busy ? <Spinner /> : <KeyRound className="size-3.5" aria-hidden />} {t("sc.continue")}
                      </button>
                      <button type="button" onClick={() => setStarting(null)} className="rounded-xl px-3 text-xs font-semibold text-ink-muted hover:bg-surface-2">
                        {t("common.cancel")}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </Card>

          <Card>
            <CardTitle icon={<Lock className="size-4 text-brand-text" aria-hidden />}>{t("sc.changeTitle")}</CardTitle>
            <form onSubmit={changePassword} className="space-y-3">
              <input type="text" name="username" autoComplete="username" value={user.email ?? ""} readOnly hidden />
              <Field label={t("sc.current")} htmlFor="pw-current">
                <input id="pw-current" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw((p) => ({ ...p, current: e.target.value }))} className={inputClass} />
              </Field>
              <Field label={t("sc.new")} htmlFor="pw-new" hint={t("sc.newHint")}>
                <input id="pw-new" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw((p) => ({ ...p, next: e.target.value }))} className={inputClass} />
              </Field>
              <Field label={t("sc.repeat")} htmlFor="pw-confirm">
                <input id="pw-confirm" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} className={inputClass} />
              </Field>
              {TURNSTILE_ENABLED && !removing && starting === null && <TurnstileWidget ref={captchaRef} action="login" onToken={setCaptcha} />}
              <button type="submit" disabled={busy || !pw.next || !pw.current} className="flex items-center gap-2 rounded-xl border border-line-strong px-4 py-2.5 text-sm font-bold text-ink hover:bg-surface-2 disabled:opacity-60">
                {busy && <Spinner />} {t("sc.update")}
              </button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
