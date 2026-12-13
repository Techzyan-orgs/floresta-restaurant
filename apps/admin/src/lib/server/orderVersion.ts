import "server-only";

/**
 * Sends the order version the member was looking at (migration 0027). The database
 * refuses the change with ORDER_CHANGED when someone changed the order since. No
 * version (older screens, or a window that holds the order) = no check, as before.
 */
export function withOrderVersion<B extends { setHeader(name: string, value: string): B }>(builder: B, version: number | undefined): B {
  return version == null ? builder : builder.setHeader("x-order-version", String(version));
}
