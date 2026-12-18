"use client";

import { BadgePercent, Copy, KeyRound, Pencil, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { Card, CardTitle, EmptyState, Field, Loading, Notice, PageHeader, errorText, inputClass, useLoader } from "@/components/admin/ui";
import { fmtDateTime } from "@/lib/admin/types";
import { cn } from "@shared/lib/format";
import { apiGet, apiPost } from "@/lib/api";
import { useT } from "@/lib/i18n/I18nProvider";
import type { MessageKey } from "@/lib/i18n/en";

type Role = "owner" | "manager" | "staff";

interface Member {
  user_id: string;
  email: string;
  name: string | null;
  role: Role;
  added_at: string;
  last_sign_in_at: string | null;
  two_step: boolean;
  is_you: boolean;
}

const ROLES: { value: Role; label: MessageKey; can: MessageKey }[] = [
  { value: "staff", label: "role.staff", can: "st.canStaff" },
  { value: "manager", label: "role.manager", can: "st.canManager" },
  { value: "owner", label: "role.owner", can: "st.canOwner" },
];

/**
 * Owner-only: who can sign in to this portal. Reads and role changes go through
 * api.*_cafe_member_v1 (owner check in the database). Adding someone goes
 * through the Supabase Edge Function "staff-accounts", which also creates their
 * login when they don't have one; the service-role key stays inside Supabase.
 */
export default function StaffPage() {
  const { role } = useAdmin();
  const t = useT();
  const isOwner = role === "owner";
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [discLimit, setDiscLimit] = useState<string | null>(null);
  const [savingLimit, setSavingLimit] = useState(false);
  const [newRole, setNewRole] = useState<Role>("staff");
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [handover, setHandover] = useState<{ email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiGet<{ members: Member[]; discountLimit: number | null }>("staff");
      setMembers(res.members);
      setDiscLimit(res.discountLimit === null ? null : String(res.discountLimit));
    } catch (e) {
      setError(errorText(e));
      setMembers([]);
    }
  }, []);
  useLoader(isOwner ? load : noop);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setHandover(null);
    const addr = email.trim().toLowerCase();
    const who = name.replace(/\s+/g, " ").trim();
    if (!who) return setError(t("st.errName"));
    if (members?.some((m) => m.email.toLowerCase() === addr)) {
      return setError(t("st.errOnTeam", { email: addr }));
    }
    setAdding(true);
    try {
      // The server calls the staff-accounts Edge Function with the owner's own (server-held) token
      const data = await apiPost<{ account_created: boolean; temporary_password: string | null }>("staff/add", { email: addr, role: newRole, name: who });
      setEmail("");
      setName("");
      if (data?.temporary_password) {
        setHandover({ email: addr, password: data.temporary_password });
        setCopied(false);
      } else {
        setSuccess(t("st.hadAccount", { who, email: addr, role: t(`role.${newRole}`) }));
      }
      await load();
    } catch (e2) {
      setError(errorText(e2));
    } finally {
      setAdding(false);
    }
  };

  const save = async (m: Member, next: Role, newName: string, message: string) => {
    setBusyId(m.user_id);
    setError(null);
    setSuccess(null);
    try {
      await apiPost("staff/save", { email: m.email, role: next, name: newName });
      setSuccess(message);
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusyId(null);
    }
  };

  const askName = (m: Member) => window.prompt(t("st.namePrompt", { email: m.email }), m.name ?? "")?.replace(/\s+/g, " ").trim().slice(0, 60);

  const changeRole = async (m: Member, next: Role) => {
    if (next === m.role) return;
    if (next === "owner" && !window.confirm(t("st.confirmOwner", { email: m.email }))) return;
    const who = m.name ?? askName(m);
    if (!who) return setError(t("st.nameFirst"));
    await save(m, next, who, t("st.nowRole", { who, role: t(`role.${next}`) }));
  };

  const rename = async (m: Member) => {
    const who = askName(m);
    if (!who || who === m.name) return;
    await save(m, m.role, who, t("st.savedName", { who }));
  };

  const saveLimit = async (e: FormEvent) => {
    e.preventDefault();
    const pct = Number(discLimit);
    if (discLimit === null || discLimit.trim() === "" || !Number.isFinite(pct) || pct < 0 || pct > 100) return setError(t("st.errPct"));
    setSavingLimit(true);
    setError(null);
    setSuccess(null);
    try {
      await apiPost("staff/discount-limit", { pct });
      setSuccess(pct > 0 ? t("st.limitSet", { pct }) : t("st.limitZero"));
    } catch (e2) {
      setError(errorText(e2));
    } finally {
      setSavingLimit(false);
    }
  };

  const remove = async (m: Member) => {
    if (!window.confirm(t("st.confirmRemove", { who: m.name ?? m.email }))) return;
    setBusyId(m.user_id);
    setError(null);
    setSuccess(null);
    try {
      await apiPost("staff/remove", { userId: m.user_id });
      setSuccess(t("st.removed", { who: m.name ?? m.email }));
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusyId(null);
    }
  };

  const copyHandover = async () => {
    if (!handover) return;
    try {
      await navigator.clipboard.writeText(
        `Floresta admin portal: ${window.location.origin}/admin/login\nEmail: ${handover.email}\nTemporary password: ${handover.password}\nPlease change it after signing in (Account Security).`
      );
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div>
      <PageHeader title={t("nav.staff")} description={t("st.description")} />

      {!isOwner ? (
        <Notice tone="info">{t("st.ownerOnly")}</Notice>
      ) : !members ? (
        <Loading label={t("st.loading")} />
      ) : (
        <div className="space-y-5">
          {error && <Notice tone="error">{error}</Notice>}
          {success && <Notice tone="success">{success}</Notice>}

          {handover && (
            <Card className="border-brand/40 bg-brand-soft/40">
              <CardTitle icon={<KeyRound className="size-4 text-brand-text" aria-hidden />}>{t("st.createdTitle")}</CardTitle>
              <p className="text-sm text-ink-muted">
                {t("st.onceBefore")} <strong className="text-ink">{t("st.once")}</strong>
                {t("st.onceAfter", { email: handover.email })}
              </p>
              <dl className="mt-3 grid gap-2 rounded-xl border border-line bg-surface p-3 text-sm sm:grid-cols-[auto_1fr]">
                <dt className="font-semibold text-ink-muted">{t("st.signInPage")}</dt>
                <dd className="break-all text-ink">{typeof window !== "undefined" ? `${window.location.origin}/admin/login` : "/admin/login"}</dd>
                <dt className="font-semibold text-ink-muted">{t("st.email")}</dt>
                <dd className="break-all text-ink">{handover.email}</dd>
                <dt className="font-semibold text-ink-muted">{t("st.tempPassword")}</dt>
                <dd className="font-mono text-base font-bold tracking-wide text-ink">{handover.password}</dd>
              </dl>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={copyHandover}
                  className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-on-brand transition hover:bg-brand-hover"
                >
                  <Copy className="size-4" aria-hidden /> {copied ? t("common.copied") : t("st.copyDetails")}
                </button>
                <button
                  type="button"
                  onClick={() => setHandover(null)}
                  className="rounded-xl border border-line px-4 py-2 text-sm font-semibold text-ink-muted transition hover:bg-surface-2"
                >
                  {t("st.hide")}
                </button>
              </div>
            </Card>
          )}

          <Card>
            <CardTitle icon={<UserPlus className="size-4 text-brand-text" aria-hidden />}>{t("st.addTitle")}</CardTitle>
            <form onSubmit={add} className="grid gap-3 sm:grid-cols-[1fr_1fr_10rem_auto] sm:items-end">
              <Field label={t("st.name")} htmlFor="staff-name">
                <input
                  id="staff-name"
                  required
                  autoComplete="off"
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Rahul Das"
                  className={inputClass}
                />
              </Field>
              <Field label={t("st.email")} htmlFor="staff-email">
                <input
                  id="staff-email"
                  type="email"
                  required
                  autoComplete="off"
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className={inputClass}
                />
              </Field>
              <Field label={t("st.role")} htmlFor="staff-role">
                <select id="staff-role" value={newRole} onChange={(e) => setNewRole(e.target.value as Role)} className={inputClass}>
                  {ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {t(r.label)}
                    </option>
                  ))}
                </select>
              </Field>
              <button
                type="submit"
                disabled={adding}
                className="flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-on-brand shadow-sm transition hover:bg-brand-hover disabled:opacity-60"
              >
                <UserPlus className="size-4" aria-hidden /> {adding ? t("st.adding") : t("st.add")}
              </button>
            </form>
            <ul className="mt-3 grid gap-1 text-xs text-ink-muted sm:grid-cols-3">
              {ROLES.map((r) => (
                <li key={r.value}>
                  <strong className="text-ink">{t(r.label)}:</strong> {t(r.can)}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] text-ink-subtle">
              {t("st.newPeople")}
            </p>
          </Card>

          {discLimit !== null && (
            <Card>
              <CardTitle icon={<BadgePercent className="size-4 text-brand-text" aria-hidden />}>{t("st.discTitle")}</CardTitle>
              <form onSubmit={saveLimit} className="flex flex-wrap items-end gap-3">
                <Field label={t("st.discField")} htmlFor="staff-disc">
                  <input
                    id="staff-disc"
                    inputMode="decimal"
                    value={discLimit}
                    onChange={(e) => setDiscLimit(e.target.value.replace(/[^\d.]/g, ""))}
                    className={cn(inputClass, "w-28")}
                  />
                </Field>
                <button
                  type="submit"
                  disabled={savingLimit}
                  className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-on-brand shadow-sm transition hover:bg-brand-hover disabled:opacity-60"
                >
                  {savingLimit ? t("common.saving") : t("common.save")}
                </button>
              </form>
              <p className="mt-2 text-[11px] text-ink-subtle">
                {t("st.discNote")}
              </p>
            </Card>
          )}

          <Card>
            <CardTitle icon={<Users className="size-4 text-brand-text" aria-hidden />}>{t("st.team", { n: members.length })}</CardTitle>
            {members.length === 0 ? (
              <EmptyState icon={<Users className="size-6" aria-hidden />} title={t("st.noOne")} />
            ) : (
              <ul className="divide-y divide-line">
                {members.map((m) => (
                  <li key={m.user_id} className={cn("flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between", busyId === m.user_id && "opacity-60")}>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 break-all text-sm font-semibold text-ink">
                        {m.name ?? <span className="italic text-ink-subtle">{t("st.noName")}</span>}
                        <button
                          type="button"
                          onClick={() => void rename(m)}
                          disabled={busyId === m.user_id}
                          aria-label={t("st.editNameFor", { email: m.email })}
                          title={t("st.editName")}
                          className="rounded-lg p-1 text-ink-subtle transition hover:bg-surface-2 hover:text-brand-text"
                        >
                          <Pencil className="size-3.5" aria-hidden />
                        </button>
                        {m.is_you && <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold uppercase text-brand-soft-ink">{t("st.you")}</span>}
                        {m.two_step && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[10px] font-bold text-success-ink">
                            <ShieldCheck className="size-3" aria-hidden /> {t("st.twoStep")}
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 break-all text-xs text-ink-muted">{m.email}</p>
                      <p className="mt-0.5 text-xs text-ink-subtle">
                        {t("st.added", { when: fmtDateTime(m.added_at) })} · {m.last_sign_in_at ? t("st.lastSignIn", { when: fmtDateTime(m.last_sign_in_at) }) : t("st.neverSignedIn")}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="sr-only" htmlFor={`role-${m.user_id}`}>
                        {t("st.roleFor", { email: m.email })}
                      </label>
                      <select
                        id={`role-${m.user_id}`}
                        value={m.role}
                        disabled={m.is_you || m.role === "owner" || busyId === m.user_id}
                        onChange={(e) => void changeRole(m, e.target.value as Role)}
                        className={cn(inputClass, "w-32")}
                        title={m.is_you ? t("st.ownRole") : m.role === "owner" ? t("st.ownerRole") : undefined}
                      >
                        {ROLES.map((r) => (
                          <option key={r.value} value={r.value}>
                            {t(r.label)}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => void remove(m)}
                        disabled={m.is_you || m.role === "owner" || busyId === m.user_id}
                        aria-label={t("st.removeLabel", { email: m.email })}
                        title={m.is_you ? t("st.removeSelf") : m.role === "owner" ? t("st.removeOwner") : t("st.removeFromTeam")}
                        className="rounded-xl border border-line p-2 text-danger transition hover:bg-danger/10 disabled:opacity-40"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

async function noop() {}
