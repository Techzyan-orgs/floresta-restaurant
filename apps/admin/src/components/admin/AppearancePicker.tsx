"use client";

import { Check, Moon, Palette, Sun } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Modal } from "@shared/components/ui/Modal";
import { THEME_STORAGE_KEY } from "@shared/components/ui/ThemeToggle";
import { ADMIN_THEMES, ADMIN_THEME_KEY, DEFAULT_ADMIN_THEME } from "@/lib/admin/themes";
import { cn } from "@shared/lib/format";
import { useT } from "@/lib/i18n/I18nProvider";

/* Reads the live <html> state, so every picker instance and the pre-paint script agree. */
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-admin-theme"] });
  return () => observer.disconnect();
}
const themeSnapshot = () => document.documentElement.getAttribute("data-admin-theme") ?? DEFAULT_ADMIN_THEME;
const darkSnapshot = () => document.documentElement.classList.contains("dark");

function savedTheme(): string {
  try {
    const raw = localStorage.getItem(ADMIN_THEME_KEY);
    const t = raw === "spicy" ? "chili" : raw; // renamed theme
    return ADMIN_THEMES.some((x) => x.id === t) ? t! : DEFAULT_ADMIN_THEME;
  } catch {
    return DEFAULT_ADMIN_THEME;
  }
}

/** Keeps <html data-admin-theme> in step with the saved choice (needed after client-side navigation into /admin). */
export function useAdminThemeAttribute() {
  useEffect(() => {
    document.documentElement.setAttribute("data-admin-theme", savedTheme());
  }, []);
}

function setTheme(id: string) {
  document.documentElement.setAttribute("data-admin-theme", id);
  try {
    localStorage.setItem(ADMIN_THEME_KEY, id);
  } catch {
    // storage unavailable: applies for this visit only
  }
}

function setDark(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light");
  } catch {
    // storage unavailable: applies for this visit only
  }
}

/** Sidebar button + centred dialog for the admin colour theme and light/dark mode (this device only). */
export function AppearancePicker({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  const current = useSyncExternalStore(subscribe, themeSnapshot, () => DEFAULT_ADMIN_THEME);
  const dark = useSyncExternalStore(subscribe, darkSnapshot, () => false);
  const currentName = ADMIN_THEMES.find((t) => t.id === current)?.name ?? "Floresta";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={compact ? t("appearance.title") : undefined}
        className={cn(
          compact
            ? "rounded-lg border border-line bg-surface-2 p-2 text-ink"
            : "flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-ink-muted transition hover:bg-surface-2 hover:text-ink"
        )}
      >
        {compact ? (
          <Palette className="size-4" aria-hidden />
        ) : (
          <>
            <span className="flex items-center gap-2">
              <Palette className="size-4 text-brand-text" aria-hidden /> {t("appearance.title")}
            </span>
            <span className="truncate text-[10px] font-semibold text-ink-subtle">{currentName}</span>
          </>
        )}
      </button>

      <Modal open={open} onClose={() => setOpen(false)} labelledBy="appearance-title" size="xl">
        <div className="overflow-y-auto">
          <h2 id="appearance-title" className="pr-10 font-display text-xl text-ink">
            {t("appearance.title")}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">{t("appearance.body")}</p>

          <div className="mt-5 flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-ink">{t("appearance.mode")}</span>
            <div className="inline-flex rounded-xl border border-line bg-surface-2 p-1 text-xs font-semibold" role="radiogroup" aria-label={t("appearance.modeLabel")}>
              {[
                { value: false, label: t("appearance.light"), Icon: Sun },
                { value: true, label: t("appearance.dark"), Icon: Moon },
              ].map(({ value, label, Icon }) => (
                <button
                  key={label}
                  type="button"
                  role="radio"
                  aria-checked={dark === value}
                  onClick={() => setDark(value)}
                  className={cn("flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition", dark === value ? "bg-surface text-ink shadow-card" : "text-ink-muted hover:text-ink")}
                >
                  <Icon className="size-3.5" aria-hidden /> {label}
                </button>
              ))}
            </div>
          </div>

          <p className="mt-5 text-sm font-semibold text-ink">{t("appearance.theme")}</p>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t("appearance.theme")}>
            {ADMIN_THEMES.map((theme) => {
              const selected = theme.id === current;
              const [canvas, card, brand, accent] = theme.swatch;
              return (
                <button
                  key={theme.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setTheme(theme.id)}
                  className={cn(
                    "group rounded-2xl border p-2.5 text-left transition",
                    selected ? "border-brand ring-2 ring-brand/30" : "border-line hover:border-line-strong"
                  )}
                >
                  {/* Mini preview of the portal in this theme (light colours) */}
                  <span className="flex h-20 overflow-hidden rounded-xl border border-black/10" style={{ background: canvas }} aria-hidden>
                    <span className="flex w-1/4 flex-col gap-1 border-r border-black/5 p-1.5" style={{ background: card }}>
                      <span className="h-2 w-full rounded-sm" style={{ background: brand }} />
                      <span className="h-1.5 w-3/4 rounded-sm bg-black/10" />
                      <span className="h-1.5 w-2/3 rounded-sm bg-black/10" />
                      <span className="h-1.5 w-3/4 rounded-sm bg-black/10" />
                    </span>
                    <span className="flex flex-1 flex-col gap-1.5 p-2">
                      <span
                        className="text-[11px] font-bold leading-none text-[#111827]"
                        style={{ fontFamily: theme.headingFont === "serif" ? "Georgia, serif" : "var(--font-inter), system-ui, sans-serif" }}
                      >
                        {t("appearance.preview")}
                      </span>
                      <span className="flex gap-1.5">
                        {[0, 1, 2].map((i) => (
                          <span key={i} className="h-6 flex-1 rounded-md border border-black/5" style={{ background: card }}>
                            <span className="m-1 block h-1.5 w-1/2 rounded-sm" style={{ background: i === 1 ? accent : brand, opacity: i === 2 ? 0.35 : 1 }} />
                          </span>
                        ))}
                      </span>
                      <span className="h-2 w-1/3 rounded-sm" style={{ background: brand }} />
                    </span>
                  </span>
                  <span className="mt-2 flex items-start justify-between gap-2">
                    <span>
                      <span className="block text-sm font-semibold text-ink">{theme.name}</span>
                      <span className="block text-xs text-ink-muted">{t.dyn(`theme.${theme.id}`, theme.description)}</span>
                    </span>
                    {selected && (
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand">
                        <Check className="size-3.5" aria-hidden />
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </Modal>
    </>
  );
}
