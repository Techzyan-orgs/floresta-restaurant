import { ExternalLink, MessageSquareHeart, Star } from "lucide-react";
import { site } from "@shared/config/site";
import { ForestEdge } from "@/components/forest/ForestEdge";

/**
 * Mirrors Spicy Garden's ReviewsSection (DESIGN_SYSTEM §2.3): left header with
 * chip, title and copy; Google rating card on the right; review cards below.
 * Floresta has no published reviews yet, so the cards row shows an invitation
 * instead of samples (never invent reviews or ratings).
 */
export function ReviewsSection() {
  const rating = site.rating;
  return (
    <section id="reviews" className="relative scroll-mt-20 border-t border-line/60 bg-canvas py-20">
      <ForestEdge className="text-canvas" />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-12 flex flex-col justify-between md:flex-row md:items-end">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-honey-chip px-3 py-1 text-xs font-semibold text-honey-chip-ink">
              <Star className="size-3.5 fill-star text-star" aria-hidden /> Google reviews
            </div>
            <h2 className="font-display text-3xl font-bold text-ink sm:text-4xl">
              {rating || site.reviews.length ? `Loved by ${site.contact.locality}'s food lovers` : "Tell us about your visit"}
            </h2>
            <p className="mt-2 max-w-xl text-sm text-ink-muted">
              {rating || site.reviews.length
                ? "What guests say about the tasty food and the forest ambience that surrounds them."
                : "Your Google review helps other food lovers find the forest."}
            </p>
          </div>

          <a
            href={site.googleWriteReviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group mt-4 flex items-center gap-3 rounded-2xl border border-line bg-surface-2 p-3.5 transition hover:border-brand md:mt-0"
          >
            <div className="text-center">
              {rating && (
                <span className="font-display text-3xl font-extrabold text-ink transition group-hover:text-brand-text">
                  {rating.value.toFixed(1)}
                </span>
              )}
              <div className="mt-0.5 flex text-star" aria-hidden>
                {Array.from({ length: 5 }, (_, i) => (
                  <Star key={i} className="size-3.5 fill-star" />
                ))}
              </div>
            </div>
            <div className="border-l border-line pl-3">
              <p className="flex items-center gap-1 text-sm font-bold text-ink transition group-hover:text-brand-text">
                {rating ? `${rating.count} Google reviews` : "Rate us on Google"}
                <ExternalLink className="size-3 text-ink-subtle" aria-hidden />
              </p>
              <p className="mt-0.5 text-xs text-ink-subtle">Google Business Profile</p>
            </div>
          </a>
        </div>

        {site.reviews.length > 0 ? (
          <ul className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {site.reviews.map((r) => (
              <li key={r.name} className="flex flex-col rounded-3xl border border-line bg-surface-2 p-6 shadow-card">
                <div className="flex text-star" role="img" aria-label={`${r.stars} out of 5 stars`}>
                  {Array.from({ length: 5 }, (_, i) => (
                    <Star key={i} className={`size-4 ${i < r.stars ? "fill-star" : "fill-none opacity-40"}`} aria-hidden />
                  ))}
                </div>
                <blockquote className="mt-4 flex-1 text-sm leading-relaxed text-ink-muted">&ldquo;{r.text}&rdquo;</blockquote>
                <div className="mt-5 flex items-center gap-3 border-t border-line pt-4">
                  <span className="flex size-10 items-center justify-center rounded-full bg-brand-soft font-bold text-brand-soft-ink" aria-hidden>
                    {r.name.split(" ").map((w) => w[0]).join("").slice(0, 2)}
                  </span>
                  <div>
                    <p className="text-sm font-bold text-ink">{r.name}</p>
                    <p className="text-xs text-ink-subtle">{r.meta}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
        <div className="rounded-3xl border border-dashed border-line-strong bg-surface-2/60 p-8 text-center shadow-card">
          <div className="leaf-shape mx-auto flex size-14 items-center justify-center bg-brand-soft text-brand-soft-ink">
            <MessageSquareHeart className="size-7" aria-hidden />
          </div>
          <h3 className="mt-4 font-display text-lg font-bold text-ink">Your review could be the first one here</h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-muted">
            Visited {site.name}? Share what you loved on Google. We&apos;ll feature real guest reviews here as they come in.
          </p>
        </div>
        )}
      </div>
    </section>
  );
}
