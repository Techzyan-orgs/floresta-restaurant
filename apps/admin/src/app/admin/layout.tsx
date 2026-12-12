import type { Metadata } from "next";
import { AdminRoot } from "@/components/admin/AdminShell";
import "./admin-themes.css";

/**
 * The portal is gated in the browser: AdminProvider checks the Supabase session,
 * two-step verification and membership before rendering any page, so the page
 * segment is intentionally not part of the prerendered shell. Entering /admin
 * may wait for that check (moving between admin pages stays instant because the
 * provider stays mounted). Opt out of instant-navigation validation for this tree.
 */

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false, nocache: true },
};

/** Staff portal (Spicy Garden's /admin): orders, timings, offers, analytics, menu, categories, security. */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  // .admin-theme + <html data-admin-theme> (admin-themes.css): the colour theme staff pick
  // under Appearance, applied before paint by the root layout script (AdminRoot re-applies after client navigation).
  return (
    <div className="admin-theme min-h-dvh bg-canvas text-ink">
      <AdminRoot>{children}</AdminRoot>
    </div>
  );
}
