import { BookingProvider } from "@/components/booking/BookingProvider";
import { CartProvider } from "@/components/cart/CartProvider";
import { FloatingCartBar } from "@/components/cart/FloatingCartBar";
import { OrderModal } from "@/components/cart/OrderModal";
import { FloatingActions } from "@/components/layout/FloatingActions";
import { ChristmasSection } from "@/components/festive/ChristmasSection";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { WhatsAppOptInPrompt } from "@/components/marketing/WhatsAppOptInPrompt";
import { AmbianceGallery } from "@/components/sections/AmbianceGallery";
import { GuestHouseSection } from "@/components/sections/GuestHouseSection";
import { Hero } from "@/components/sections/Hero";
import { LocationContact } from "@/components/sections/LocationContact";
import { MenuSection } from "@/components/sections/MenuSection";
import { DeliveryApps } from "@/components/sections/DeliveryApps";
import { OccasionsSection } from "@/components/sections/OccasionsSection";
import { QuickHighlights } from "@/components/sections/QuickHighlights";
import { ReviewsSection } from "@/components/sections/ReviewsSection";
import { SpecialOfferBanner } from "@/components/sections/SpecialOfferBanner";
import { Specialties } from "@/components/sections/Specialties";
import { showcasePhoto } from "@/lib/showcasePhoto";
import { StoreSettingsProvider } from "@shared/components/store/StoreSettings";
import { OfferProvider } from "@/components/offers/OfferProvider";
import { site } from "@shared/config/site";
import { getMenu } from "@/data/menu/repository";
import type { Metadata } from "next";
import { Suspense } from "react";
import { christmasSeason } from "@/lib/festive";
import { SEO_DESCRIPTION, SEO_KEYWORDS, offerSeoLine, restaurantJsonLd } from "@/lib/seo";
import { getActiveOffer, getStorefrontSettings } from "@/lib/server/storefront";

/**
 * During the Christmas season the homepage description and keywords also cover
 * the #christmas section (Christmas parties, Christmas Eve dinner, New Year's
 * Eve in Kolkata). The rest of the year they are the usual ones from the layout.
 */
export async function generateMetadata(): Promise<Metadata> {
  const [{ phase }, offer] = await Promise.all([christmasSeason(), getActiveOffer()]);
  // A running or upcoming special offer leads the description (search results show it)
  const offerLine = offerSeoLine(offer);
  const lead = offerLine ? `${offerLine} ` : "";
  if (phase !== "during") {
    return offerLine ? { description: lead + SEO_DESCRIPTION } : {};
  }
  return {
    description:
      `${lead}Christmas & New Year at ${site.name}, Baguiati: Christmas parties, Christmas Eve dinner and New Year's Eve in ` +
      `Kolkata's forest-themed cafe. ${SEO_DESCRIPTION}`,
    keywords: [
      "Christmas party venue Kolkata",
      "Christmas Kolkata",
      "Christmas Eve dinner Kolkata",
      "New Year's Eve party Kolkata",
      "office Christmas party Kolkata",
      "Christmas party Baguiati",
      ...SEO_KEYWORDS,
    ],
  };
}

/** Navigations into the storefront must render instantly (validated in dev; see next.config.ts). */
export const instant = true;

/**
 * Storefront in Spicy Garden's exact section order (DESIGN_SYSTEM §0.0, §11.1):
 * Navbar → Hero → Offer → Highlights → Specialties → Menu → Occasions →
 * Gallery → Reviews → Location, then floating cart bar, mobile actions, footer
 * and the centred order-tray modal. Menu, hours, status and offers come from
 * the shared database (cached; the admin portal refreshes them after edits).
 *
 * The data-backed storefront sits inside <Suspense>: the page is still prerendered in
 * full (the cached data is ready at build), but the navigation shell never has to wait
 * on a cache refill, e.g. right after an admin edit expires the menu or settings cache.
 */
export default function Home() {
  return (
    <Suspense fallback={<StorefrontLoading />}>
      <Storefront />
    </Suspense>
  );
}

/** Shown only for the moment a navigation waits on fresh data: the page background, no layout jump. */
function StorefrontLoading() {
  return <div className="min-h-screen w-full bg-canvas" aria-busy="true" aria-label="Loading" />;
}

async function Storefront() {
  const [menu, storeSettings, offer] = await Promise.all([getMenu(), getStorefrontSettings(), getActiveOffer()]);
  // A menu that couldn't be read from the database is the bundled one: its prices/ids may not match the
  // database, so orders go on WhatsApp until the live menu is back (lib/server/storefront.ts)
  const settings = menu.source === "database" ? storeSettings : { ...storeSettings, onlineOrdering: false };
  const available = menu.items.filter((i) => i.available);
  // Chef's picks are the highlights: one named on the hero photo, three in Specialties
  // (dishes with an admin-uploaded photo first)
  const picks = available.filter((i) => i.badges?.includes("chefs-pick")).sort((a, b) => Number(!!(b.imageUrl ?? showcasePhoto(b.name))) - Number(!!(a.imageUrl ?? showcasePhoto(a.name))));
  const heroDish = picks.find((i) => i.id === site.heroDishId) ?? picks[0] ?? null;
  const specials = picks.filter((i) => i !== heroDish).slice(0, 3);
  const jsonLd = JSON.stringify(restaurantJsonLd(menu, settings.hours, offer)).replace(/</g, "\\u003c");

  return (
    <StoreSettingsProvider settings={settings}>
      <OfferProvider offer={offer}>
      <CartProvider menu={menu.items}>
        <BookingProvider>
          <div className="relative flex min-h-screen w-full max-w-full flex-col overflow-x-clip">
            {/* schema.org Restaurant markup for Google local results */}
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
            <Navbar />
            <main id="main" className="w-full max-w-full flex-1 overflow-x-clip">
              <Hero spotlight={heroDish} dishCount={available.length} hours={settings.hours} />
              <SpecialOfferBanner offer={offer} />
              <ChristmasSection menu={menu} settings={settings} />
              <QuickHighlights />
              <Specialties specials={specials} categories={menu.categories} dishCount={available.length} />
              <MenuSection menu={menu} />
              <DeliveryApps />
              <OccasionsSection />
              <GuestHouseSection />
              <AmbianceGallery />
              <ReviewsSection />
              <LocationContact />
            </main>
            <FloatingCartBar menu={menu.items} />
            <FloatingActions />
            <Footer menu={menu} hours={settings.hours} />
            <OrderModal menu={menu.items} offer={offer} />
            <WhatsAppOptInPrompt />
          </div>
        </BookingProvider>
      </CartProvider>
      </OfferProvider>
    </StoreSettingsProvider>
  );
}
