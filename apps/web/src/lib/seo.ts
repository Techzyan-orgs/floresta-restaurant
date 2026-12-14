import { site, type DayKey, type OpeningHours } from "@shared/config/site";
import type { Menu } from "@/data/menu/types";

/**
 * Local-SEO content shared by metadata and structured data.
 * Everything here is either shown on the page or sent as standard metadata /
 * schema.org markup. No hidden text: search engines penalise hidden keywords.
 */

export const SEO_TITLE = `${site.name} | Forest & Jungle Themed Cafe and Restaurant in ${site.contact.locality}`;

export const SEO_DESCRIPTION =
  `${site.name} is ${site.contact.locality}'s forest-themed cafe and restaurant with a magical jungle ambience: ` +
  "lush trees, hanging vines and firefly lights. Tandoori kebabs, biryani, Indo-Chinese wok favourites, mocktails, coffee and ice cream. " +
  "Book a table, order online or plan a birthday, date or party in Kolkata's jungle-vibe cafe.";

/** Phrases people actually type when looking for a place like Floresta (also used in the keywords meta). */
export const SEO_KEYWORDS = [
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
export function restaurantJsonLd(menu: Menu, openingHours: Record<DayKey, OpeningHours> = site.hours) {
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
    alternateName: `${site.name} Forest Cafe Kolkata`,
    slogan: site.motto,
    description: SEO_DESCRIPTION,
    url: site.url,
    telephone: [site.contact.phoneE164, site.contact.phone2E164],
    email: site.contact.email,
    image: images,
    logo: new URL("/icon.svg", site.url).toString(),
    priceRange: prices.length ? `₹${Math.min(...prices)} - ₹${Math.max(...prices)}` : "₹₹",
    currenciesAccepted: "INR",
    paymentAccepted: "Cash, UPI", // PLACEHOLDER: confirm payment methods
    servesCuisine: ["Indian", "Bengali", "Indo-Chinese", "Tandoori", "Biryani", "Desserts"],
    keywords: SEO_KEYWORDS.join(", "),
    address: {
      "@type": "PostalAddress",
      streetAddress: site.contact.addressLines[0],
      addressLocality: site.contact.locality,
      postalCode: site.contact.postalCode,
      addressRegion: "West Bengal",
      addressCountry: "IN",
    },
    areaServed: { "@type": "City", name: site.contact.locality },
    hasMap: site.contact.mapsUrl,
    openingHoursSpecification: hours,
    acceptsReservations: true,
    hasMenu: `${site.url}/#menu`,
    amenityFeature: [
      { "@type": "LocationFeatureSpecification", name: "Forest & jungle themed ambience", value: true },
      { "@type": "LocationFeatureSpecification", name: "Party & event hosting", value: true },
      { "@type": "LocationFeatureSpecification", name: "Home delivery & takeaway", value: true },
    ],
    sameAs: [site.contact.instagramUrl, site.contact.facebookUrl],
    ...(site.rating
      ? { aggregateRating: { "@type": "AggregateRating", ratingValue: site.rating.value, reviewCount: site.rating.count } }
      : {}),
  };
}
