"use client";

/* eslint-disable @next/next/no-img-element -- admin thumbnails/previews of arbitrary uploads */

import { Flame, ImagePlus, Pencil, Plus, RotateCcw, Search, Star, Trash2, UtensilsCrossed, X } from "lucide-react";
import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { EmptyState, Field, Loading, Notice, PageHeader, Spinner, Toggle, errorText, inputClass, useLoader } from "@/components/admin/ui";
import { Modal } from "@shared/components/ui/Modal";
import { num, slugify, type CategoryRow, type MenuItemRow } from "@/lib/admin/types";
import { cn, formatINR } from "@shared/lib/format";
import { PHOTO_URL, photoSrc, uploadPhoto } from "@/lib/admin/photos";
import { apiGet, apiPost } from "@/lib/api";
import { REFRESH_FAILED, revalidateStorefront } from "@/lib/storefront";
import { DietMark } from "@shared/components/ui/DietMark";


interface VariantForm {
  id: string;
  label: string;
  price: string;
  diet: "" | "veg" | "nonveg";
  is_available: boolean;
}

interface ItemForm {
  isNew: boolean;
  id: string;
  name: string;
  category_id: string;
  description: string;
  portion: string;
  diet: "veg" | "nonveg";
  price: string;
  is_available: boolean;
  is_bestseller: boolean;
  is_chefs_pick: boolean;
  is_spicy: boolean;
  is_new: boolean;
  image_url: string;
  tags: string;
  variants: VariantForm[];
}

function toForm(item: MenuItemRow): ItemForm {
  return {
    isNew: false,
    id: item.id,
    name: item.name,
    category_id: item.category_id,
    description: item.description ?? "",
    portion: item.portion ?? "",
    diet: item.diet,
    price: String(num(item.price)),
    is_available: item.is_available,
    is_bestseller: item.is_bestseller,
    is_chefs_pick: item.is_chefs_pick,
    is_spicy: item.is_spicy,
    is_new: item.is_new,
    image_url: item.image_url ?? "",
    tags: item.tags.join(", "),
    variants: [...(item.menu_item_variants ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((v) => ({ id: v.id, label: v.label, price: String(num(v.price)), diet: v.diet ?? "", is_available: v.is_available })),
  };
}

/**
 * Spicy Garden /admin/menu: dishes, prices, variants, photos and sold-out switches.
 * Who may do what is enforced by the database (migration 0019): staff switch dishes
 * on/off at this outlet; managers also edit names, descriptions, photos and flags;
 * only owners add dishes or options, change prices or remove options.
 */
export default function MenuAdminPage() {
  const { isManager, isOwner } = useAdmin();
  const [items, setItems] = useState<MenuItemRow[] | null>(null);
  /** This outlet's sold-out switches (branch_menu_overrides.is_available; null = follow the dish) */
  const [branchAvail, setBranchAvail] = useState<Map<string, boolean>>(new Map());
  /** Dishes removed from the menu (soft-deleted): listed so a manager can bring one back */
  const [removed, setRemoved] = useState<{ id: string; name: string; category_id: string; deleted_at: string }[]>([]);
  const [cats, setCats] = useState<CategoryRow[]>([]);
  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [availFilter, setAvailFilter] = useState<"all" | "available" | "soldout">("all");
  const [editing, setEditing] = useState<ItemForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const m = await apiGet<{
        items: MenuItemRow[];
        categories: CategoryRow[];
        removed: { id: string; name: string; category_id: string; deleted_at: string }[];
        branchAvail: { item_id: string; is_available: boolean }[];
      }>("menu");
      setItems(m.items);
      setCats(m.categories);
      setRemoved(m.removed);
      setBranchAvail(new Map(m.branchAvail.map((x) => [x.item_id, x.is_available])));
    } catch (err) {
      setMessage({ tone: "error", text: errorText(err) });
    }
  }, []);

  useLoader(load);

  /** Available at this outlet: its own switch when set, otherwise the dish's */
  const isAvailable = useCallback((item: MenuItemRow) => branchAvail.get(item.id) ?? item.is_available, [branchAvail]);

  const grouped = useMemo(() => {
    if (!items) return [];
    const q = query.trim().toLowerCase();
    const filtered = items.filter(
      (i) =>
        (catFilter === "all" || i.category_id === catFilter) &&
        (availFilter === "all" || (availFilter === "available" ? isAvailable(i) : !isAvailable(i))) &&
        (!q || i.name.toLowerCase().includes(q) || i.tags.some((t) => t.includes(q)))
    );
    return cats.map((c) => ({ cat: c, items: filtered.filter((i) => i.category_id === c.id) })).filter((g) => g.items.length > 0);
  }, [items, cats, query, catFilter, availFilter, isAvailable]);

  async function quickAvailable(item: MenuItemRow, available: boolean) {
    setBranchAvail((m) => new Map(m).set(item.id, available));
    try {
      // Sold out at THIS outlet (staff may do this too): api.set_item_availability_v2
      await apiPost("menu/availability", { itemId: item.id, available });
      if (!(await revalidateStorefront(["menu"]))) setMessage({ tone: "error", text: REFRESH_FAILED });
    } catch (err) {
      setMessage({ tone: "error", text: errorText(err) });
      await load();
    }
  }

  async function remove(item: MenuItemRow) {
    if (!window.confirm(`Remove “${item.name}” from the menu? Past orders keep their record.`)) return;
    try {
      await apiPost("menu/remove", { itemId: item.id });
    } catch (err) {
      return setMessage({ tone: "error", text: errorText(err) });
    }
    setItems((list) => list?.filter((x) => x.id !== item.id) ?? null);
    setRemoved((list) => [{ id: item.id, name: item.name, category_id: item.category_id, deleted_at: new Date().toISOString() }, ...list]);
    const refreshed = await revalidateStorefront(["menu"]);
    setMessage(refreshed ? { tone: "success", text: `“${item.name}” removed from the menu. You can restore it under “Removed dishes”.` } : { tone: "error", text: REFRESH_FAILED });
  }

  async function restore(item: { id: string; name: string }) {
    // Comes back switched off, so it can be checked before guests see it
    try {
      await apiPost("menu/restore", { itemId: item.id });
    } catch (err) {
      return setMessage({ tone: "error", text: errorText(err) });
    }
    await load();
    const refreshed = await revalidateStorefront(["menu"]);
    setMessage(refreshed ? { tone: "success", text: `“${item.name}” is back on the menu, switched off. Turn it on when it's ready.` } : { tone: "error", text: REFRESH_FAILED });
  }

  async function upload(file: File) {
    if (!editing) return;
    setUploading(true);
    setFormError(null);
    try {
      const url = await uploadPhoto(editing.id || editing.name || "dish", file);
      setEditing((f) => (f ? { ...f, image_url: url } : f));
    } catch (err) {
      setFormError(`Upload failed: ${errorText(err)}`);
    } finally {
      setUploading(false);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing || !items) return;
    setFormError(null);
    const f = editing;
    const name = f.name.trim();
    if (name.length < 2) return setFormError("Enter the dish name.");
    if (!f.category_id) return setFormError("Pick a category.");
    const id = f.isNew ? slugify(f.id || name, 70) : f.id;
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id)) return setFormError("The short ID must use lowercase letters, numbers and dashes.");
    if (f.isNew && items.some((i) => i.id === id)) return setFormError("A dish with this ID already exists. Change the name or ID.");
    if (f.isNew && removed.some((i) => i.id === id)) return setFormError("A removed dish uses this ID. Restore it under “Removed dishes”, or change the name or ID.");
    const variants = f.variants.map((v, idx) => ({ ...v, label: v.label.trim(), id: v.id || slugify(v.label, 38) || `option-${idx + 1}` }));
    for (const v of variants) {
      if (!v.label) return setFormError("Every option needs a name (e.g. Chicken).");
      if (!(Number(v.price) >= 0) || v.price === "") return setFormError(`Enter a price for “${v.label}”.`);
    }
    if (new Set(variants.map((v) => v.id)).size !== variants.length) return setFormError("Two options have the same name.");
    const price = variants.length ? Math.min(...variants.map((v) => Number(v.price))) : Number(f.price);
    if (!Number.isFinite(price) || price < 0 || price >= 100000) return setFormError("Enter a valid price.");
    const image = f.image_url.trim();
    if (image.startsWith("/images/gallery/")) {
      return setFormError("Gallery photos are for the gallery only. Upload a photo of this dish instead.");
    }
    if (image && !PHOTO_URL.test(image)) {
      return setFormError("Upload the dish photo here (or paste the link of one uploaded before).");
    }

    const original = f.isNew ? undefined : items.find((i) => i.id === id);
    const row = {
      category_id: f.category_id,
      name: name.slice(0, 120),
      description: f.description.trim().slice(0, 400) || null,
      portion: f.portion.trim().slice(0, 40) || null,
      diet: f.diet,
      // Prices are the owner's (the database refuses anyone else's change); managers re-save the stored one
      price: isOwner || !original ? price : num(original.price),
      is_bestseller: f.is_bestseller,
      is_chefs_pick: f.is_chefs_pick,
      is_spicy: f.is_spicy,
      is_new: f.is_new,
      image_url: image || null,
      tags: f.tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 12),
    };

    setSaving(true);
    try {
      const storedVariantPrice = new Map((original?.menu_item_variants ?? []).map((v) => [v.id, num(v.price)]));
      // One request: the server writes the dish, its options and the removed options in the same order as before
      await apiPost("menu/save", {
        isNew: f.isNew,
        id,
        row,
        available: f.is_available,
        sortOrder: items.filter((i) => i.category_id === f.category_id).length * 10 + 10,
        // "Available" in the form is this outlet's switch, like the toggle in the list
        setAvailable: !f.isNew && original && f.is_available !== isAvailable(original) ? f.is_available : null,
        variants: variants.map((v, idx) => ({
          id: v.id,
          label: v.label.slice(0, 40),
          price: isOwner ? Number(v.price) : (storedVariantPrice.get(v.id) ?? Number(v.price)),
          diet: v.diet || null,
          is_available: v.is_available,
          sort_order: (idx + 1) * 10,
        })),
      });
      setEditing(null);
      const [, refreshed] = await Promise.all([load(), revalidateStorefront(["menu"])]);
      setMessage(refreshed ? { tone: "success", text: f.isNew ? `“${name}” added to the menu.` : `“${name}” saved.` } : { tone: "error", text: REFRESH_FAILED });
    } catch (err) {
      setFormError(errorText(err));
      await load();
      void revalidateStorefront(["menu"]);
    } finally {
      setSaving(false);
    }
  }

  const set = <K extends keyof ItemForm>(k: K, v: ItemForm[K]) => setEditing((f) => (f ? { ...f, [k]: v } : f));
  const setVariant = (i: number, patch: Partial<VariantForm>) =>
    setEditing((f) => (f ? { ...f, variants: f.variants.map((v, j) => (j === i ? { ...v, ...patch } : v)) } : f));

  const total = items?.length ?? 0;
  const soldOut = items?.filter((i) => !isAvailable(i)).length ?? 0;

  return (
    <div>
      <PageHeader
        title="Menu Items"
        description={items ? `${total} dishes · ${soldOut} sold out. Switch a dish off when it runs out: the website updates instantly.` : undefined}
        actions={
          isOwner && (
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setEditing({
                  isNew: true,
                  id: "",
                  name: "",
                  category_id: catFilter !== "all" ? catFilter : (cats[0]?.id ?? ""),
                  description: "",
                  portion: "",
                  diet: "veg",
                  price: "",
                  is_available: true,
                  is_bestseller: false,
                  is_chefs_pick: false,
                  is_spicy: false,
                  is_new: true,
                  image_url: "",
                  tags: "",
                  variants: [],
                });
              }}
              className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover"
            >
              <Plus className="size-4" aria-hidden /> New dish
            </button>
          )
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search dishes" aria-label="Search dishes" className={cn(inputClass, "pl-9")} />
        </div>
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} aria-label="Category" className={cn(inputClass, "w-auto max-w-64")}>
          <option value="all">All categories</option>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select value={availFilter} onChange={(e) => setAvailFilter(e.target.value as typeof availFilter)} aria-label="Availability" className={cn(inputClass, "w-auto")}>
          <option value="all">All dishes</option>
          <option value="available">Available</option>
          <option value="soldout">Sold out</option>
        </select>
      </div>

      <div className="space-y-4">
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
        {!isManager && (
          <Notice tone="info">You can switch dishes on and off at this outlet when they run out. Only a manager can edit dishes, and only the owner can change prices.</Notice>
        )}
        {isManager && !isOwner && <Notice tone="info">Only the owner can add dishes, add or remove options, or change prices.</Notice>}

        {!items ? (
          <Loading label="Loading menu…" />
        ) : grouped.length === 0 ? (
          <EmptyState icon={<UtensilsCrossed className="size-6" aria-hidden />} title={total ? "No dishes match" : "The menu is empty"}>
            {total ? "Try another search or filter." : "Run the menu import SQL (provisioning/floresta/02_import_menu.sql) or add a dish."}
          </EmptyState>
        ) : (
          grouped.map(({ cat, items: list }) => (
            <section key={cat.id} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
              <h2 className="flex items-center justify-between border-b border-line bg-surface-2/60 px-4 py-2.5 text-sm font-bold text-ink">
                <span>
                  {cat.name} {!cat.is_active && <span className="ml-1 rounded bg-warning-soft px-1.5 py-0.5 text-[10px] text-warning-ink">Hidden category</span>}
                </span>
                <span className="text-xs font-medium text-ink-subtle">{list.length}</span>
              </h2>
              <ul className="divide-y divide-line">
                {list.map((item) => {
                  const variants = [...(item.menu_item_variants ?? [])].sort((a, b) => a.sort_order - b.sort_order);
                  return (
                    <li key={item.id} className={cn("flex items-center gap-3 px-4 py-3", !isAvailable(item) && "bg-surface-2/40")}>
                      {item.image_url ? (
                        <img src={photoSrc(item.image_url)} alt="" className="size-12 shrink-0 rounded-xl object-cover" loading="lazy" />
                      ) : (
                        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-ink-subtle">
                          <UtensilsCrossed className="size-4" aria-hidden />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className={cn("flex flex-wrap items-center gap-1.5 text-sm font-semibold", isAvailable(item) ? "text-ink" : "text-ink-muted line-through")}>
                          <DietMark diet={item.diet} size="sm" />
                          {item.name}
                          {item.portion && <span className="text-xs font-normal text-ink-subtle">· {item.portion}</span>}
                          {item.is_chefs_pick && <Star className="size-3.5 fill-honey-500 text-honey-500" aria-label="Chef's pick" />}
                          {item.is_spicy && <Flame className="size-3.5 text-accent-text" aria-label="Spicy" />}
                        </p>
                        <p className="truncate text-xs text-ink-muted">
                          {variants.length ? variants.map((v) => `${v.label} ${formatINR(num(v.price))}${v.is_available ? "" : " (off)"}`).join(" · ") : formatINR(num(item.price))}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className={cn("hidden text-[11px] font-semibold sm:inline", isAvailable(item) ? "text-success-ink" : "text-danger-ink")}>{isAvailable(item) ? "Available" : "Sold out"}</span>
                        <Toggle checked={isAvailable(item)} onChange={(v) => void quickAvailable(item, v)} label={`${item.name} available`} />
                        {isManager && (
                          <>
                            <button type="button" onClick={() => { setFormError(null); setEditing({ ...toForm(item), is_available: isAvailable(item) }); }} aria-label={`Edit ${item.name}`} className="rounded-lg p-2 text-ink-muted hover:bg-surface-2 hover:text-ink">
                              <Pencil className="size-4" aria-hidden />
                            </button>
                            <button type="button" onClick={() => void remove(item)} aria-label={`Remove ${item.name}`} className="rounded-lg p-2 text-danger-ink hover:bg-danger-soft">
                              <Trash2 className="size-4" aria-hidden />
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}

        {isManager && removed.length > 0 && (
          <details className="rounded-2xl border border-line bg-surface p-4 shadow-card">
            <summary className="cursor-pointer text-sm font-semibold text-ink-muted hover:text-ink">Removed dishes ({removed.length})</summary>
            <ul className="mt-3 divide-y divide-line">
              {removed.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 truncate text-ink-muted">
                    {r.name} <span className="text-xs text-ink-subtle">· {cats.find((c) => c.id === r.category_id)?.name ?? r.category_id}</span>
                  </span>
                  <button type="button" onClick={() => void restore(r)} className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-text hover:bg-brand-soft">
                    <RotateCcw className="size-3.5" aria-hidden /> Restore
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} labelledBy="dish-form-title" size="xl">
        {editing && (
          <form onSubmit={save} className="flex min-h-0 flex-col">
            <h2 id="dish-form-title" className="mb-4 pr-10 font-display text-xl font-semibold text-ink">
              {editing.isNew ? "New dish" : `Edit ${editing.name}`}
            </h2>
            <div className="-mx-1 grid min-h-0 grid-cols-1 gap-3 overflow-y-auto px-1 pb-1 sm:grid-cols-2">
              <Field label="Dish name" htmlFor="d-name" className="sm:col-span-2">
                <input id="d-name" value={editing.name} onChange={(e) => set("name", e.target.value)} maxLength={120} required className={inputClass} />
              </Field>
              {editing.isNew && (
                <Field label="Short ID (optional)" htmlFor="d-id" hint="Created from the name if empty. Can't be changed later." className="sm:col-span-2">
                  <input id="d-id" value={editing.id} onChange={(e) => set("id", e.target.value.toLowerCase())} placeholder={slugify(editing.name) || "chilli-chicken-dry"} className={cn(inputClass, "font-mono")} />
                </Field>
              )}
              <Field label="Category" htmlFor="d-cat">
                <select id="d-cat" value={editing.category_id} onChange={(e) => set("category_id", e.target.value)} required className={inputClass}>
                  {cats.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Diet (egg counts as non-veg)" htmlFor="d-diet">
                <select id="d-diet" value={editing.diet} onChange={(e) => set("diet", e.target.value as ItemForm["diet"])} className={inputClass}>
                  <option value="veg">Veg</option>
                  <option value="nonveg">Non-veg</option>
                </select>
              </Field>
              <Field label="Description (optional)" htmlFor="d-desc" className="sm:col-span-2">
                <textarea id="d-desc" value={editing.description} onChange={(e) => set("description", e.target.value)} maxLength={400} rows={2} className={inputClass} />
              </Field>
              <Field label="Portion (optional)" htmlFor="d-portion" hint="e.g. 8 pcs, 500 ml">
                <input id="d-portion" value={editing.portion} onChange={(e) => set("portion", e.target.value)} maxLength={40} className={inputClass} />
              </Field>
              <Field
                label={editing.variants.length ? "Price (from the cheapest option)" : "Price (₹)"}
                htmlFor="d-price"
                hint={isOwner ? undefined : "Only the owner can change prices."}
              >
                <input
                  id="d-price"
                  type="number"
                  min={0}
                  step="1"
                  value={editing.variants.length ? String(Math.min(...editing.variants.map((v) => Number(v.price) || 0))) : editing.price}
                  onChange={(e) => set("price", e.target.value)}
                  disabled={editing.variants.length > 0 || !isOwner}
                  required={!editing.variants.length}
                  className={inputClass}
                />
              </Field>

              {/* Variants */}
              <div className="rounded-xl border border-line p-3 sm:col-span-2">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink-muted">Options (e.g. Veg / Chicken / Prawn)</span>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => set("variants", [...editing.variants, { id: "", label: "", price: "", diet: "", is_available: true }])}
                      className="flex items-center gap-1 text-xs font-bold text-brand-text hover:underline"
                    >
                      <Plus className="size-3.5" aria-hidden /> Add option
                    </button>
                  )}
                </div>
                {editing.variants.length === 0 ? (
                  <p className="text-xs text-ink-subtle">No options: the dish has one price.</p>
                ) : (
                  <div className="space-y-2">
                    {editing.variants.map((v, i) => (
                      <div key={i} className="flex flex-wrap items-center gap-2">
                        <input value={v.label} onChange={(e) => setVariant(i, { label: e.target.value })} placeholder="Chicken" aria-label="Option name" maxLength={40} className={cn(inputClass, "min-w-28 flex-1")} />
                        <input type="number" min={0} step="1" value={v.price} onChange={(e) => setVariant(i, { price: e.target.value })} disabled={!isOwner} placeholder="₹" aria-label="Option price" className={cn(inputClass, "w-24")} />
                        <select value={v.diet} onChange={(e) => setVariant(i, { diet: e.target.value as VariantForm["diet"] })} aria-label="Option diet" className={cn(inputClass, "w-32")}>
                          <option value="">Same as dish</option>
                          <option value="veg">Veg</option>
                          <option value="nonveg">Non-veg</option>
                        </select>
                        <Toggle size="sm" checked={v.is_available} onChange={(on) => setVariant(i, { is_available: on })} label={`${v.label || "Option"} available`} />
                        {isOwner && (
                          <button type="button" onClick={() => set("variants", editing.variants.filter((_, j) => j !== i))} aria-label="Remove option" className="rounded-lg p-1.5 text-danger-ink hover:bg-danger-soft">
                            <X className="size-4" aria-hidden />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Photo */}
              <div className="rounded-xl border border-line p-3 sm:col-span-2">
                <span className="mb-2 block text-xs font-semibold text-ink-muted">Photo (optional, dishes without a photo show no image)</span>
                <div className="flex items-center gap-3">
                  {editing.image_url ? (
                    <img src={photoSrc(editing.image_url)} alt="" className="size-16 rounded-xl object-cover" />
                  ) : (
                    <span className="flex size-16 items-center justify-center rounded-xl bg-surface-2 text-ink-subtle">
                      <ImagePlus className="size-5" aria-hidden />
                    </span>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="flex items-center gap-1.5 rounded-xl border border-line-strong px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-2 disabled:opacity-60">
                      {uploading ? <Spinner /> : <ImagePlus className="size-3.5" aria-hidden />} {editing.image_url ? "Replace photo" : "Upload photo"}
                    </button>
                    {editing.image_url && (
                      <button type="button" onClick={() => set("image_url", "")} className="rounded-xl px-3 py-1.5 text-xs font-semibold text-danger-ink hover:bg-danger-soft">
                        Remove
                      </button>
                    )}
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
                <input value={editing.image_url} onChange={(e) => set("image_url", e.target.value)} placeholder="Link of an uploaded photo" aria-label="Photo URL" className={cn(inputClass, "mt-2 font-mono text-xs")} />
              </div>

              <Field label="Tags (comma separated, optional)" htmlFor="d-tags" className="sm:col-span-2">
                <input id="d-tags" value={editing.tags} onChange={(e) => set("tags", e.target.value)} placeholder="boneless, gravy" className={inputClass} />
              </Field>

              <div className="grid grid-cols-2 gap-2 sm:col-span-2 sm:grid-cols-3">
                {(
                  [
                    ["is_available", "Available"],
                    ["is_chefs_pick", "Chef's pick"],
                    ["is_bestseller", "Bestseller"],
                    ["is_spicy", "Spicy"],
                    ["is_new", "New"],
                  ] as const
                ).map(([k, label]) => (
                  <label key={k} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-sm text-ink">
                    {label}
                    <Toggle size="sm" checked={editing[k]} onChange={(v) => set(k, v)} label={label} />
                  </label>
                ))}
              </div>
            </div>
            {formError && (
              <div className="mt-3">
                <Notice tone="error">{formError}</Notice>
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2 border-t border-line pt-4">
              <button type="button" onClick={() => setEditing(null)} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-ink-muted hover:bg-surface-2">
                Cancel
              </button>
              <button type="submit" disabled={saving || uploading} className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover disabled:opacity-60">
                {saving && <Spinner />} {editing.isNew ? "Add dish" : "Save dish"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

