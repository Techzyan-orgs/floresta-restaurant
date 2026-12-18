import { site, type DayKey, type OpeningHours } from "@shared/config/site";
import type { Menu } from "@/data/menu/types";
import type { ActiveOffer } from "@/lib/server/storefront";
import { describeSchedule } from "@shared/lib/offerSchedule";

/**
 * Local-SEO content shared by metadata and structured data.
 * Everything here is either shown on the page or sent as standard metadata /
 * schema.org markup. No hidden text: search engines penalise hidden keywords.
 */

const AREA = `${site.contact.neighbourhood}, ${site.contact.locality}`;

export const SEO_TITLE = `${site.name} | Restaurant in ${AREA} · Forest-Themed Cafe`;

export const SEO_DESCRIPTION =
  `${site.name} is a forest-themed restaurant and cafe in ${AREA} (EB-6, Deshbandhu Nagar, near VIP Road) with a magical jungle ambience: ` +
  "lush trees, hanging vines and firefly lights. Tandoori kebabs, biryani, Indo-Chinese wok favourites, mocktails, coffee and ice cream. " +
  "Dine in, takeaway or home delivery. Book a table or plan a birthday, date or party in Baguiati.";

/** Phrases people actually type when looking for a place like Floresta (also used in the keywords meta). */
export const SEO_KEYWORDS = [
  "restaurant in Baguiati",
  "restaurants in Baguiati",
  "best restaurant in Baguiati",
  "cafe in Baguiati",
  "family restaurant Baguiati",
  "restaurant near VIP Road Kolkata",
  "restaurant in Deshbandhu Nagar",
  "restaurant near Kestopur",
  "restaurant near Teghoria",
  "food delivery Baguiati",
  "birthday party venue Baguiati",
  "forest themed cafe in Kolkata",
  "jungle themed cafe Kolkata",
  "jungle themed restaurant in Kolkata",
  "best ambience cafe in Kolkata",
  "best ambiance restaurant Kolkata",
  "cafe with forest ambience Kolkata",
  "jungle vibe cafe Kolkata",
  "theme cafe Kolkata",
  "best cafe in Kolkata",
  "best restaurant in Kolkata",
  "tasty food Kolkata",
  "delicious food near me Kolkata",
  "Instagrammable cafe Kolkata",
  "romantic cafe for couples Kolkata",
  "birthday party venue Kolkata",
  "cafe for parties Kolkata",
  "Indo-Chinese restaurant Kolkata",
  "tandoori restaurant Kolkata",
  "Floresta cafe Kolkata",
  "Floresta Kolkata",
];

const istDate = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: site.timezone }).format(new Date(iso));

/**
 * One sentence on the running or upcoming special offer, put at the start of the homepage
 * description so a search result shows it ("Now on: Weekend Feast, 20% OFF till 24 Dec.").
 * It says only what the offer banner on the page already says.
 */
export function offerSeoLine(offer: ActiveOffer | null): string | null {
  if (!offer) return null;
  const deal = offer.discountType === "none" ? offer.title : `${offer.title}, ${offer.discountLabel}`;
  const when = offer.upcomingAtRender
    ? `from ${istDate(offer.startsAt)}`
    : (describeSchedule(offer.schedule)?.replace(/^Every/, "every") ?? null) || `till ${istDate(offer.endsAt)}`;
  const code = offer.couponCode ? ` Use code ${offer.couponCode}.` : "";
  return `${offer.upcomingAtRender ? "Coming soon" : "Now on"}: ${deal} ${when}.${code}`;
}

/** schema.org Offer for the special offer (the Restaurant's makesOffer) */
function offerJsonLd(offer: ActiveOffer) {
  return {
    "@type": "Offer",
    name: offer.title,
    description: [offer.discountLabel, offer.description, offer.minOrder ? `Minimum order ₹${offer.minOrder}.` : null, offer.couponCode ? `Code ${offer.couponCode}.` : null]
      .filter(Boolean)
      .join(" "),
    url: `${site.url}/#menu`,
    priceCurrency: site.currency,
    validFrom: offer.startsAt,
    validThrough: offer.endsAt,
    availabilityStarts: offer.startsAt,
    availabilityEnds: offer.endsAt,
    seller: { "@id": `${site.url}/#restaurant` },
  };
}

const SCHEMA_DAY: Record<DayKey, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

/** schema.org Restaurant markup (Google's local results and rich snippets read this). */
export function restaurantJsonLd(menu: Menu, openingHours: Record<DayKey, OpeningHours> = site.hours, offer: ActiveOffer | null = null) {
  const prices = menu.items.map((i) => i.price);
  const images = menu.items.filter((i) => i.imageUrl).map((i) => new URL(i.imageUrl!, site.url).toString());
  const hours = (Object.keys(openingHours) as DayKey[])
    .filter((d) => openingHours[d].open && openingHours[d].close)
    .map((d) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: `https://schema.org/${SCHEMA_DAY[d]}`,
      opens: openingHours[d].open,
      closes: openingHours[d].close,
    }));

  return {
    "@context": "https://schema.org",
    "@type": ["Restaurant", "CafeOrCoffeeShop"],
    "@id": `${site.url}/#restaurant`,
    name: site.name,
    alternateName: [`The ${site.name} Restaurant`, `${site.name} Restaurant Baguiati`, `${site.name} Forest Cafe Kolkata`],
    slogan: site.motto,
    description: SEO_DESCRIPTION,
    url: site.url,
    telephone: [site.contact.phoneE164, site.contact.phone2E164],
    email: site.contact.email,
    image: images,
    logo: new URL("/logo.png", site.url).toString(),
    priceRange: prices.length ? `₹${Math.min(...prices)} - ₹${Math.max(...prices)}` : "₹₹",
    currenciesAccepted: "INR",
    paymentAccepted: "Cash, UPI", // PLACEHOLDER: confirm payment methods
    servesCuisine: ["Indian", "Bengali", "Indo-Chinese", "Tandoori", "Biryani", "Desserts"],
    keywords: SEO_KEYWORDS.join(", "),
    address: {
      "@type": "PostalAddress",
      streetAddress: site.contact.addressLines[0],
      addressLocality: AREA,
      postalCode: site.contact.postalCode,
      addressRegion: "West Bengal",
      addressCountry: "IN",
    },
    geo: { "@type": "GeoCoordinates", latitude: site.contact.geo.latitude, longitude: site.contact.geo.longitude },
    containedInPlace: { "@type": "Place", name: AREA },
    areaServed: [
      ...site.contact.nearbyAreas.map((name) => ({ "@type": "Place", name: `${name}, ${site.contact.locality}` })),
      { "@type": "City", name: site.contact.locality },
    ],
    hasMap: `https://www.google.com/maps/place/?q=place_id:${site.googlePlaceId}`,
    openingHoursSpecification: hours,
    acceptsReservations: true,
    hasMenu: `${site.url}/#menu`,
    amenityFeature: [
      { "@type": "LocationFeatureSpecification", name: "Forest & jungle themed ambience", value: true },
      { "@type": "LocationFeatureSpecification", name: "Party & event hosting", value: true },
      { "@type": "LocationFeatureSpecification", name: "Home delivery & takeaway", value: true },
    ],
    sameAs: [site.contact.instagramUrl, site.contact.facebookUrl],
    ...(offer ? { makesOffer: [offerJsonLd(offer)] } : {}),
    ...(site.rating
      ? { aggregateRating: { "@type": "AggregateRating", ratingValue: site.rating.value, reviewCount: site.rating.count } }
      : {}),
  };
}
