/**
 * Cache tags of the public site that the admin portal refreshes after an edit
 * (the portal asks the public site through its signed /api/revalidate endpoint).
 */
export const MENU_TAG = "menu";
export const STOREFRONT_TAG = "storefront";
export const OFFERS_TAG = "offers";

export const CACHE_TAGS = [MENU_TAG, STOREFRONT_TAG, OFFERS_TAG] as const;
export type CacheTag = (typeof CACHE_TAGS)[number];
