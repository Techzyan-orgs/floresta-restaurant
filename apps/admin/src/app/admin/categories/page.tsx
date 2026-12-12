"use client";

/* eslint-disable @next/next/no-img-element -- admin thumbnails/previews of arbitrary uploads */

import { ArrowDown, ArrowUp, FolderTree, ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { EmptyState, Field, Loading, ManagerOnly, Notice, PageHeader, Spinner, Toggle, errorText, inputClass, useLoader } from "@/components/admin/ui";
import { Modal } from "@shared/components/ui/Modal";
import categoryImages from "@shared/data/menu/category-images.json";
import { PHOTO_URL, photoSrc, uploadPhoto } from "@/lib/admin/photos";
import { slugify, type CategoryRow } from "@/lib/admin/types";
import { cn } from "@shared/lib/format";
import { apiGet, apiPost } from "@/lib/api";
import { REFRESH_FAILED, revalidateStorefront } from "@/lib/storefront";

interface CatForm {
  isNew: boolean;
  id: string;
  name: string;
  description: string;
  group_name: string;
  is_active: boolean;
  /** Own photo; empty = the bundled default photo (if this category has one) */
  image_url: string;
}

/** The photo bundled with the site for this category (public/images/categories), shown when no own photo is set. */
function defaultPhoto(id: string): string | null {
  return id in categoryImages ? `/images/categories/${id}.webp` : null;
}

const shownPhoto = (id: string, own?: string | null) => {
  const url = own || defaultPhoto(id);
  return url ? photoSrc(url) : null;
};

/** Spicy Garden /admin/categories: menu sections, their order and visibility. */
export default function CategoriesPage() {
  const { isManager } = useAdmin();
  const [cats, setCats] = useState<CategoryRow[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [editing, setEditing] = useState<CatForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiGet<{ categories: CategoryRow[]; counts: Record<string, number> }>("categories");
      setCats(res.categories);
      setCounts(res.counts);
    } catch (err) {
      setMessage({ tone: "error", text: errorText(err) });
    }
  }, []);

  useLoader(load);

  const groups = useMemo(() => [...new Set(cats?.map((c) => c.group_name).filter(Boolean) as string[])], [cats]);

  async function refreshSite() {
    if (!(await revalidateStorefront(["menu"]))) setMessage({ tone: "error", text: REFRESH_FAILED });
  }

  async function move(index: number, dir: -1 | 1) {
    if (!cats) return;
    const j = index + dir;
    if (j < 0 || j >= cats.length) return;
    const next = [...cats];
    [next[index], next[j]] = [next[j], next[index]];
    const renumbered = next.map((c, i) => ({ ...c, sort_order: (i + 1) * 10 }));
    setCats(renumbered);
    const changed = renumbered.filter((c, i) => c.sort_order !== cats[i]?.sort_order || c.id !== cats[i]?.id);
    try {
      await apiPost("categories/reorder", { changes: changed.map((c) => ({ id: c.id, sort_order: c.sort_order })) });
      await refreshSite();
    } catch (err) {
      setMessage({ tone: "error", text: errorText(err) });
      await load();
    }
  }

  async function toggleActive(c: CategoryRow, active: boolean) {
    try {
      await apiPost("categories/active", { id: c.id, active });
    } catch (err) {
      return setMessage({ tone: "error", text: errorText(err) });
    }
    setCats((list) => list?.map((x) => (x.id === c.id ? { ...x, is_active: active } : x)) ?? null);
    await refreshSite();
  }

  async function remove(c: CategoryRow) {
    if (counts[c.id]) return setMessage({ tone: "error", text: `Move or delete the ${counts[c.id]} dishes in “${c.name}” first.` });
    if (!window.confirm(`Delete the category “${c.name}”?`)) return;
    try {
      await apiPost("categories/delete", { id: c.id });
    } catch (err) {
      return setMessage({ tone: "error", text: errorText(err) });
    }
    setCats((list) => list?.filter((x) => x.id !== c.id) ?? null);
    await refreshSite();
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing || !cats) return;
    setFormError(null);
    const name = editing.name.trim();
    if (name.length < 2) return setFormError("Enter a category name.");
    const id = editing.isNew ? slugify(editing.id || name, 60) : editing.id;
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) return setFormError("The short ID must use lowercase letters, numbers and dashes.");
    if (editing.isNew && cats.some((c) => c.id === id)) return setFormError("A category with this ID already exists.");
    const image = editing.image_url.trim();
    if (image && !PHOTO_URL.test(image)) return setFormError("Photo must be uploaded here or be a site path like /images/categories/dal.webp.");
    const row = {
      name: name.slice(0, 80),
      description: editing.description.trim().slice(0, 200) || null,
      group_name: editing.group_name.trim().slice(0, 60) || null,
      is_active: editing.is_active,
      image_url: image || null,
    };
    setSaving(true);
    try {
      await apiPost("categories/save", { isNew: editing.isNew, id, row, sortOrder: (cats.at(-1)?.sort_order ?? 0) + 10 });
    } catch (err) {
      setSaving(false);
      return setFormError(errorText(err));
    }
    setSaving(false);
    setEditing(null);
    setMessage({ tone: "success", text: editing.isNew ? "Category added." : "Category saved." });
    await Promise.all([load(), refreshSite()]);
  }

  const set = <K extends keyof CatForm>(k: K, v: CatForm[K]) => setEditing((f) => (f ? { ...f, [k]: v } : f));

  async function upload(file: File) {
    if (!editing) return;
    setUploading(true);
    setFormError(null);
    try {
      // Category tiles show at ≤80 px (160 px on sharp screens): 480 px is plenty
      const url = await uploadPhoto(`category-${editing.id || editing.name || "menu"}`, file, 480);
      setEditing((f) => (f ? { ...f, image_url: url } : f));
    } catch (err) {
      setFormError(`Upload failed: ${errorText(err)}`);
    } finally {
      setUploading(false);
    }
  }

  const blankForm = (): CatForm => ({ isNew: true, id: "", name: "", description: "", group_name: "", is_active: true, image_url: "" });

  return (
    <div>
      <PageHeader
        title="Categories"
        description="Menu sections in the order they appear on the website. Hidden categories hide all their dishes."
        actions={
          isManager && (
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setEditing(blankForm());
              }}
              className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover"
            >
              <Plus className="size-4" aria-hidden /> New category
            </button>
          )
        }
      />
      <div className="space-y-4">
        {!isManager && <ManagerOnly />}
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
        {!cats ? (
          <Loading />
        ) : cats.length === 0 ? (
          <EmptyState icon={<FolderTree className="size-6" aria-hidden />} title="No categories yet">
            Import the menu SQL or add a category.
          </EmptyState>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            <ul className="divide-y divide-line">
              {cats.map((c, i) => (
                <li key={c.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3", !c.is_active && "opacity-60")}>
                  {isManager && (
                    <div className="flex flex-col">
                      <button type="button" onClick={() => void move(i, -1)} disabled={i === 0} aria-label={`Move ${c.name} up`} className="rounded p-0.5 text-ink-subtle hover:text-ink disabled:opacity-30">
                        <ArrowUp className="size-3.5" aria-hidden />
                      </button>
                      <button type="button" onClick={() => void move(i, 1)} disabled={i === cats.length - 1} aria-label={`Move ${c.name} down`} className="rounded p-0.5 text-ink-subtle hover:text-ink disabled:opacity-30">
                        <ArrowDown className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  )}
                  {shownPhoto(c.id, c.image_url) ? (
                    <img src={shownPhoto(c.id, c.image_url)!} alt="" loading="lazy" className="leaf-shape size-11 shrink-0 object-cover ring-1 ring-line" />
                  ) : (
                    <span className="leaf-shape flex size-11 shrink-0 items-center justify-center bg-surface-2 text-ink-subtle">
                      <ImagePlus className="size-4" aria-hidden />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">
                      {c.name}
                      {c.group_name && <span className="ml-2 rounded-md bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">{c.group_name}</span>}
                    </p>
                    <p className="text-xs text-ink-subtle">
                      {counts[c.id] ?? 0} dishes · <span className="font-mono">{c.id}</span>
                    </p>
                  </div>
                  {isManager && (
                    <div className="flex items-center gap-2">
                      <Toggle size="sm" checked={c.is_active} onChange={(v) => void toggleActive(c, v)} label={`${c.name} visible`} />
                      <button
                        type="button"
                        onClick={() => {
                          setFormError(null);
                          setEditing({
                            isNew: false,
                            id: c.id,
                            name: c.name,
                            description: c.description ?? "",
                            group_name: c.group_name ?? "",
                            is_active: c.is_active,
                            image_url: c.image_url ?? "",
                          });
                        }}
                        aria-label={`Edit ${c.name}`}
                        className="rounded-lg p-2 text-ink-muted hover:bg-surface-2 hover:text-ink"
                      >
                        <Pencil className="size-4" aria-hidden />
                      </button>
                      <button type="button" onClick={() => void remove(c)} aria-label={`Delete ${c.name}`} className="rounded-lg p-2 text-danger-ink hover:bg-danger-soft">
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} labelledBy="cat-form-title">
        {editing && (
          <form onSubmit={save} className="space-y-3">
            <h2 id="cat-form-title" className="pr-10 font-display text-xl font-semibold text-ink">
              {editing.isNew ? "New category" : "Edit category"}
            </h2>
            <Field label="Name" htmlFor="cat-name">
              <input id="cat-name" value={editing.name} onChange={(e) => set("name", e.target.value)} maxLength={80} required placeholder="Chinese Main Course · Chicken" className={inputClass} />
            </Field>
            {editing.isNew && (
              <Field label="Short ID (optional)" htmlFor="cat-id" hint="Used in links. Leave empty to create it from the name. Can't be changed later.">
                <input id="cat-id" value={editing.id} onChange={(e) => set("id", e.target.value.toLowerCase())} placeholder={slugify(editing.name) || "chinese-chicken"} className={cn(inputClass, "font-mono")} />
              </Field>
            )}
            <Field label="Group heading (optional)" htmlFor="cat-group" hint="Groups related sections, e.g. Tandoor or Chinese.">
              <input id="cat-group" list="cat-groups" value={editing.group_name} onChange={(e) => set("group_name", e.target.value)} maxLength={60} className={inputClass} />
              <datalist id="cat-groups">
                {groups.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </Field>
            <Field label="Description (optional)" htmlFor="cat-desc">
              <textarea id="cat-desc" value={editing.description} onChange={(e) => set("description", e.target.value)} maxLength={200} rows={2} className={inputClass} />
            </Field>
            {/* Photo for the category card's leaf tile */}
            <div className="rounded-xl border border-line p-3">
              <span className="mb-2 block text-xs font-semibold text-ink-muted">Photo on the menu card</span>
              <div className="flex items-center gap-3">
                {shownPhoto(editing.id, editing.image_url) ? (
                  <img src={shownPhoto(editing.id, editing.image_url)!} alt="" className="leaf-shape size-16 shrink-0 object-cover ring-1 ring-line" />
                ) : (
                  <span className="leaf-shape flex size-16 shrink-0 items-center justify-center bg-surface-2 text-ink-subtle">
                    <ImagePlus className="size-5" aria-hidden />
                  </span>
                )}
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      disabled={uploading}
                      className="flex items-center gap-1.5 rounded-xl border border-line-strong px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-2 disabled:opacity-60"
                    >
                      {uploading ? <Spinner /> : <ImagePlus className="size-3.5" aria-hidden />} {editing.image_url ? "Replace photo" : "Upload photo"}
                    </button>
                    {editing.image_url && (
                      <button type="button" onClick={() => set("image_url", "")} className="rounded-xl px-3 py-1.5 text-xs font-semibold text-danger-ink hover:bg-danger-soft">
                        {defaultPhoto(editing.id) ? "Use default photo" : "Remove"}
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-ink-subtle">
                    {editing.image_url
                      ? "Your photo is shown on the website."
                      : defaultPhoto(editing.id)
                        ? "Showing the default photo. Upload your own to replace it."
                        : "No photo: the card shows a leaf icon."}{" "}
                    A square photo works best.
                  </p>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void upload(file);
                  }}
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-line p-3">
              <span className="text-sm font-medium text-ink">Visible on the website</span>
              <Toggle checked={editing.is_active} onChange={(v) => set("is_active", v)} label="Category visible" />
            </div>
            {formError && <Notice tone="error">{formError}</Notice>}
            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <button type="button" onClick={() => setEditing(null)} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-ink-muted hover:bg-surface-2">
                Cancel
              </button>
              <button type="submit" disabled={saving || uploading} className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover disabled:opacity-60">
                {saving && <Spinner />} Save
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
