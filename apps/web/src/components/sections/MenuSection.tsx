import { Sparkles } from "lucide-react";
import Link from "next/link";
import { site } from "@shared/config/site";
import type { Menu } from "@/data/menu/types";
import { ForestEdge } from "@/components/forest/ForestEdge";
import { MenuCardViewer } from "@/components/menu/MenuCardViewer";
import { MenuExplorer } from "@/components/menu/MenuExplorer";

/**
 * Mirrors Spicy Garden's MenuSection (DESIGN_SYSTEM §2.3, §9.11): chip header,
 * printed-menu teaser (opens the flip-book menu card), filters, category
 * accordion cards, bottom notice.
 */
export function MenuSection({ menu }: { menu: Menu }) {
  return (
    <section id="menu" className="relative scroll-mt-20 bg-canvas py-20">
      <ForestEdge className="text-canvas" />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-10 max-w-3xl text-center">
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-soft-ink">
            <Sparkles className="size-3.5" aria-hidden /> Fresh menu &amp; honest prices
          </div>
          <h2 className="font-display text-3xl font-bold text-ink sm:text-4xl md:text-5xl">Explore our delicious forest menu</h2>
          <p className="mt-3 text-sm text-ink-muted sm:text-base">
            Tandoori kebabs, biryani, Indo-Chinese wok favourites, mocktails and coffee, served in a jungle ambience.
          </p>
        </div>

        <MenuCardViewer />

        <MenuExplorer menu={menu} />

        {/* Every dish on one plain page (also what search engines and AI agents read) */}
        <p className="mt-6 text-center text-sm">
          <Link href="/menu" className="font-semibold text-brand-text underline-offset-2 hover:underline">
            See the full menu &amp; prices on one page
          </Link>
        </p>

        {/* Bottom menu notice */}
        <div className="mt-12 rounded-2xl border border-line bg-surface-2/70 p-6 text-center">
          <p className="font-display text-base italic text-ink">&ldquo;{site.motto}. Thank you, visit again.&rdquo;</p>
          <p className="mt-1 text-sm text-ink-muted">
            For party packages or catering trays, call{" "}
            <a href={`tel:${site.contact.phoneE164}`} className="font-bold text-brand-text underline">
              {site.contact.phoneDisplay}
            </a>
            .
          </p>
        </div>
      </div>
    </section>
  );
}
