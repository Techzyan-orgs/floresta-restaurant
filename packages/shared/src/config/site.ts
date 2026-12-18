/**
 * Floresta site content. Section structure mirrors Spicy Garden's
 * RESTAURANT_DATA (DESIGN_SYSTEM §0.0, §2.3).
 *
 * Everything marked PLACEHOLDER must be confirmed with the cafe owner before
 * launch. Once the shared database (ADR-001) is live, contact details, hours,
 * offers and branding move to `cafe_settings` / `branch_settings` /
 * `special_offers`; this file then keeps only copy that belongs to the website.
 */

export type DayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface OpeningHours {
  /** 24h "HH:MM" in the cafe's timezone. `null` = closed all day. */
  open: string | null;
  close: string | null;
}

export type GalleryCategory = "forest" | "food" | "celebration";

export const site = {
  name: "Floresta",
  tagline: "Forest-themed cafe & restaurant",
  /** Short line used in hero, footer and occasions banner (like Spicy Garden's brand motto/tagline) */
  motto: "Dine in the jungle, right in Kolkata",
  celebrationTagline: "You celebrate, the forest sets the table.",
  description:
    "Floresta is a forest-themed restaurant and cafe in Baguiati, Kolkata, with a jungle ambience: lush trees, hanging vines and firefly lights, delicious food and a vibe made for dates, friends and celebrations.",
  /** Extra footer paragraphs (plain, factual, with the area and cuisines people search for) */
  footerAbout: [
    "Find us at EB-6, Deshbandhu Nagar in Baguiati, close to VIP Road, Kestopur and Salt Lake. We serve Chinese and Indian favourites: chilli chicken, Hakka noodles and fried rice, chicken and mutton biryani, tandoori kebabs, rich curries with naan and roti, plus mocktails, coffee and ice-cream.",
    "Dine in under the trees, pick up a takeaway or order home delivery online. Book a table for birthdays, anniversaries, candlelight dinners, family dinners and group get-togethers, open every day from lunch until late.",
  ],
  /** Production origin. Set NEXT_PUBLIC_SITE_URL (e.g. https://www.floresta.in); the fallback is a PLACEHOLDER. */
  url: (process.env.NEXT_PUBLIC_SITE_URL || "https://floresta.example.com").replace(/\/+$/, ""),
  locale: "en_IN",
  timezone: "Asia/Kolkata",
  currency: "INR",

  contact: {
    addressLines: ["EB-6, Deshbandhu Nagar, Baguiati", "Kolkata, West Bengal 700059"],
    locality: "Kolkata",
    neighbourhood: "Baguiati",
    postalCode: "700059",
    landmark: "Deshbandhu Nagar, Baguiati",
    /** Nearby areas people search from ("restaurant near Kestopur"), named in the structured data */
    nearbyAreas: ["Baguiati", "Deshbandhu Nagar", "VIP Road", "Kestopur", "Teghoria", "Jyangra", "Raghunathpur", "Lake Town", "Dum Dum Park", "Salt Lake", "New Town", "Rajarhat"],
    /** Map position of the restaurant (from its Google Maps listing) */
    geo: { latitude: 22.612239, longitude: 88.421672 },
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Floresta, EB-6, Deshbandhu Nagar, Baguiati, Kolkata, West Bengal 700059")}`,
    /** Google Maps embed URL for the location map; `null` shows the illustrated map */
    mapEmbedUrl: `https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3683.1134341709544!2d88.421672075079!3d22.612238879463558!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3a02758a0c05150f%3A0xd1ef38fdce28bd31!2sThe%20Floresta%20Restaurant!5e0!3m2!1sen!2sin!4v1796401294964!5m2!1sen!2sin` as string | null,
    phoneDisplay: "+91 96744 68392",
    phoneE164: "+919674468392",
    /** Second line, shown next to the main number */
    phone2Display: "+91 70037 32687",
    phone2E164: "+917003732687",
    // ASSUMPTION: WhatsApp orders and bookings go to the main number
    whatsappE164: "919674468392",
    email: "hello@floresta.example.com",
    instagramUrl: "https://www.instagram.com/floresta_restro",
    instagramHandle: "@floresta_restro",
    facebookUrl: "https://www.facebook.com/share/1HmcF9hdix",
    facebookName: "Floresta Kolkata",
  },

  // 11 am – 11 pm every day (the live hours come from Admin → Timings & Status)
  hours: {
    mon: { open: "11:00", close: "23:00" },
    tue: { open: "11:00", close: "23:00" },
    wed: { open: "11:00", close: "23:00" },
    thu: { open: "11:00", close: "23:00" },
    fri: { open: "11:00", close: "23:00" },
    sat: { open: "11:00", close: "23:00" },
    sun: { open: "11:00", close: "23:00" },
  } satisfies Record<DayKey, OpeningHours>,
  kitchenNote: "Kitchen takes last orders 30 minutes before closing.",

  /**
   * Online checkout needs the shared database (ADR-001 §4.6: totals come from
   * api.place_order_v1). Until then the order tray sends the order on WhatsApp.
   */
  ordering: {
    /**
     * Pincodes the cafe delivers to, e.g. ["700059", "700101", "700052"]. `null` = any pincode
     * (the customer still enters one). PLACEHOLDER: confirm the delivery area with the owner.
     */
    deliveryPincodes: null as string[] | null,
    /** UPI VPA for advance payment; `null` = not configured (tray shows a notice) */
    upiVpa: null as string | null,
  },

  /**
   * "Also available on Swiggy and Zomato" (apps/web DeliveryApps). A platform shows only when
   * `url` is Floresta's own listing page (https on swiggy.com / zomato.com); none set = the
   * section is hidden. `logo`: the platform's OFFICIAL logo file, from its partner dashboard or
   * brand team, saved in apps/web/public/images/partners/ (e.g. "/images/partners/swiggy.svg");
   * null = the name is shown as plain text. Never redraw or recolour a logo.
   * PLACEHOLDER: the owner confirms both listings are live, and no exclusivity agreement with
   * either platform, before these are filled in.
   */
  deliveryApps: [
    { id: "swiggy", name: "Swiggy", url: null as string | null, logo: null as string | null },
    { id: "zomato", name: "Zomato", url: null as string | null, logo: null as string | null },
  ],
  /** Floresta's guest house in the same building: its own website ("Visit our Guest House" section and nav link) */
  guestHouse: {
    name: "Floresta Guest House",
    url: "https://florestaguesthouse.com",
    photos: [
      { src: "/images/guest-house/room-art-suite.webp", alt: "A Floresta guest room with a king bed, framed art and a sofa under soft cove lighting" },
      { src: "/images/guest-house/room-lavender-suite.webp", alt: "Large guest room with a sofa, TV unit and a tree mural" },
      { src: "/images/guest-house/reception.webp", alt: "Guest house reception with an aquarium and the front desk" },
    ],
  },

  /**
   * Legal details shown in the footer and on /privacy, /terms, /refund-policy.
   * Confirmed with the owner.
   */
  legal: {
    /** 14-digit FSSAI licence / registration number (mandatory on food business websites) */
    fssaiLicence: "12818013000042",
    /** 15-character GSTIN, printed on bills that include GST. Empty = not printed. */
    gstin: "19AWRPS9542G3ZL",
    /** Registered business name (proprietorship / LLP / company) that runs Floresta */
    businessName: "Floresta Restaurant and Guest House",
    /** Date the policies were last updated (YYYY-MM-DD) */
    policiesUpdated: "2026-12-05",
  },

  /** Google rating. `null` hides the numbers (never invent one). */
  rating: null as null | { value: number; count: number; url: string },

  /** Google Place ID and the "write a review" page for it. */
  googlePlaceId: "ChIJDxUFDIp1AjoRMb0ozv0479E",
  googleWriteReviewUrl: "https://search.google.com/local/writereview?placeid=ChIJDxUFDIp1AjoRMb0ozv0479E",

  /** Google Maps share link for the place (opens its page with the reviews). */
  googleReviewsUrl: "https://maps.app.goo.gl/ethFu6CAw6rkeFha7",

  /** Real Google reviews, copied word for word (no dates shown). */
  reviews: [
    {
      name: "Tapash Paul",
      meta: "Local Guide · Dine in · Dinner",
      stars: 4,
      text: "Very well decorated, nice ambiance, good food taste.. Must recommended. We have tried Tandoori Roti and Kadai Chicken. And we are amazed with the taste of the dish. We are pleased with their service because we arrived at 12:20 AM on the 3rd day of DURGA PUJA although the last time to take order is 12 AM. But they allow us to have food. Really good service.",
    },
    {
      name: "Tuhi Bhowmik",
      meta: "Local Guide",
      stars: 5,
      text: "I loved the ambiance, food is super tasty and reasonable too",
    },
    {
      name: "Arup Pramanik",
      meta: "Google review",
      stars: 5,
      text: "Food is great light and home made style love the foods and the service quality is also good",
    },
  ] as { name: string; meta: string; stars: number; text: string }[],

  /** Dish shown in the hero card (needs a photo and the chef's-pick flag). CONFIRM. */
  heroDishId: "korean-chicken-dry",

  // PLACEHOLDER: confirm the four highlights with the owner (Spicy Garden "usps")
  highlights: [
    {
      icon: "utensils",
      title: "Delicious food, fresh daily",
      highlight: "Fresh & tasty",
      text: "Tasty grills, wok favourites, mocktails and coffee, cooked fresh in our forest kitchen.",
    },
    {
      icon: "trees",
      title: "Dine among the trees",
      highlight: "Jungle ambience",
      text: "A dining room grown into a forest: leafy canopies, hanging vines and warm, dappled light.",
    },
    {
      // Replaces a "croissants and cakes baked every morning" claim: the menu has no bakery items
      icon: "flame",
      title: "Tandoor & wok",
      highlight: "Kebabs to chilli chicken",
      text: "Smoky tandoori kebabs, biryani and Indo-Chinese wok favourites, made to order.",
    },
    {
      icon: "party",
      title: "Celebrations in the canopy",
      highlight: "Parties & events",
      text: "Birthdays, anniversaries and team evenings, set among the trees.",
    },
  ],

  // PLACEHOLDER: occasions offered (Spicy Garden OccasionsSection)
  occasions: [
    {
      id: "birthday",
      icon: "cake",
      title: "Birthday parties",
      subtitle: "Cake, candles and fairy lights",
      description: "Celebrate under the canopy with a reserved forest corner and a menu your guests will remember.",
      benefits: ["Reserved forest corner", "Cake-cutting arrangement", "Custom party menu"],
    },
    {
      id: "anniversary",
      icon: "heart",
      title: "Anniversaries & dates",
      subtitle: "A quiet table among the leaves",
      description: "Soft lights, slow coffee and a table tucked between the trees for the two of you.",
      benefits: ["Cosy two-seater nooks", "Candle-lit evenings", "Dessert surprises"],
    },
    {
      id: "socials",
      icon: "party",
      title: "Kitty parties & socials",
      subtitle: "Long afternoons with friends",
      description: "Group tables, shared platters and endless refills for your monthly get-together.",
      benefits: ["Group seating up to 20", "Shared platters", "Fixed-price packages"],
    },
    {
      id: "office",
      icon: "briefcase",
      title: "Team & office evenings",
      subtitle: "Unwind after work",
      description: "Swap the meeting room for the forest. Coffee, bites and space to talk.",
      benefits: ["Laptop-friendly tables", "Pre-set menus", "GST invoices"],
    },
  ],

  /**
   * Where the real photos are used (public/images/gallery). Every photo is in the gallery;
   * gallery photos are never used as dish photos (dishes get theirs in the admin).
   */
  photos: {
    hero: { src: "/images/gallery/floresta-interior-002.jpeg", alt: "The canopy aisle at Floresta, Kolkata: tables under a ceiling of leaves and warm hanging lamps" },
    occasions: { src: "/images/gallery/floresta-interior-005.jpeg", alt: "A table set for two under a wicker lamp at Floresta" },
  },

  gallery: [
    { id: "g1", category: "forest", title: "The canopy aisle", description: "Tables under a ceiling of leaves, lit by hanging lamps.", image: "/images/gallery/floresta-interior-002.jpeg" },
    { id: "g2", category: "food", title: "Chilli chicken & fried rice", description: "A classic pairing from our wok.", image: "/images/gallery/food-013.webp" },
    { id: "g3", category: "forest", title: "The window corner", description: "A quieter corner by the window, wrapped in green.", image: "/images/gallery/floresta-interior-003.jpeg" },
    { id: "g4", category: "food", title: "Chicken tikka kabab", description: "Straight from the tandoor, with mint chutney.", image: "/images/gallery/food-008.webp" },
    { id: "g5", category: "forest", title: "A table for two", description: "Wicker lamps and a cosy table under the trees.", image: "/images/gallery/floresta-interior-005.jpeg" },
    { id: "g6", category: "food", title: "Wok noodles with fried egg", description: "Saucy noodles, peppers and a sunny egg.", image: "/images/gallery/food-005.webp" },
    { id: "g7", category: "food", title: "Dry chilli chicken", description: "Crisp, saucy and fiery.", image: "/images/gallery/food-002.webp" },
    { id: "g8", category: "food", title: "Grilled pomfret", description: "Whole pomfret, charred and served with lime.", image: "/images/gallery/food-007.webp" },
    { id: "g9", category: "food", title: "Singapore noodles", description: "Tossed with peppers and cashews.", image: "/images/gallery/food-009.webp" },
    { id: "g10", category: "food", title: "Fish in rich gravy", description: "Topped with crisp fried onions.", image: "/images/gallery/food-001.webp" },
    { id: "g11", category: "food", title: "Egg fried rice", description: "With dried red chillies and spring onion.", image: "/images/gallery/food-006.webp" },
    { id: "g12", category: "food", title: "Chilli chicken gravy", description: "Saucy and warming.", image: "/images/gallery/food-003.webp" },
    { id: "g13", category: "food", title: "Sesame chilli chicken", description: "Glazed and scattered with sesame.", image: "/images/gallery/food-012.webp" },
    { id: "g14", category: "food", title: "Saucy wok gravy", description: "Glossy, spicy and finished with sesame.", image: "/images/gallery/food-004.webp" },
    { id: "g15", category: "food", title: "Cool curd with tadka", description: "Chilled curd with a spiced tempering.", image: "/images/gallery/food-010.webp" },
    { id: "g16", category: "forest", title: "Under the hanging lamps", description: "Wicker lamps glowing over the long dining aisle.", image: "/images/gallery/floresta-interior-001.jpeg" },
    { id: "g17", category: "food", title: "Korean chicken dry", description: "Sticky, spicy and topped with spring onion.", image: "/images/gallery/food-011.webp" },
    { id: "g18", category: "forest", title: "Evening in the canopy", description: "Set tables under the leaves as the lights come on.", image: "/images/gallery/floresta-interior-004.jpeg" },
  ] as { id: string; category: GalleryCategory; title: string; description: string; image: string }[],
};

export type Site = typeof site;
