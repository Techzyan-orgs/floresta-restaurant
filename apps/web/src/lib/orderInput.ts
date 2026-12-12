/**
 * Checkout input rules shared by the order tray (friendly messages before
 * sending) and /api/orders (the authoritative shape check before the
 * database). Prices are never part of the input: the database prices orders.
 */

export type OrderType = "delivery" | "takeaway" | "dine-in";
export type PaymentMode = "cash" | "upi";

export interface OrderLineInput {
  itemId: string;
  variantId: string | null;
  quantity: number;
}

export interface ValidOrderInput {
  name: string;
  orderType: OrderType;
  /** Delivery address with "PIN xxxxxx" appended, or null for takeaway / dine-in */
  address: string | null;
  /** Special notes / cooking request, or null */
  notes: string | null;
  paymentMode: PaymentMode;
  coupon: string | null;
  lines: OrderLineInput[];
}

export type OrderInputResult = { ok: true; value: ValidOrderInput } | { ok: false; error: string; code: string };

const ORDER_TYPES: OrderType[] = ["delivery", "takeaway", "dine-in"];
const ITEM_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const VARIANT_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/i;
export const MAX_LINES = 50;
export const MAX_QUANTITY = 50;

/**
 * Field limits, the same as the database stores (orders.customer_name ≤ 80,
 * delivery_address ≤ 300, notes ≤ 500). Longer input is refused with a message
 * instead of being cut off silently. The street is capped at 280 so that
 * ", PIN 700001" (12 characters) always fits in the 300-character address.
 */
export const NAME_MAX = 80;
export const STREET_MAX = 280;
export const NOTES_MAX = 500;

/**
 * @param deliveryPincodes pincodes the cafe delivers to; null = any pincode
 */
export function validateOrderInput(
  raw: {
    name: unknown;
    phone: string | null;
    orderType: unknown;
    address: unknown;
    pincode: unknown;
    lines: unknown;
    paymentMode: unknown;
    coupon: unknown;
    notes?: unknown;
  },
  deliveryPincodes: readonly string[] | null
): OrderInputResult {
  const bad = (error: string, code: string): OrderInputResult => ({ ok: false, error, code });

  const name = typeof raw.name === "string" ? raw.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 2) return bad("Please enter your name (at least 2 characters).", "INVALID_NAME");
  if (name.length > NAME_MAX) return bad(`Please shorten your name to ${NAME_MAX} characters.`, "INVALID_NAME");
  if (!raw.phone) return bad("Please enter a valid 10-digit mobile number.", "INVALID_PHONE");

  const orderType = ORDER_TYPES.find((t) => t === raw.orderType);
  if (!orderType) return bad("Please choose delivery, takeaway or dine-in.", "INVALID_ORDER_TYPE");

  let address: string | null = null;
  if (orderType === "delivery") {
    const street = typeof raw.address === "string" ? raw.address.trim() : "";
    if (street.length < 5) return bad("Please enter your delivery address.", "ADDRESS_REQUIRED");
    if (street.length > STREET_MAX) return bad(`Please shorten the address to ${STREET_MAX} characters (the pincode goes in its own box).`, "ADDRESS_TOO_LONG");
    const pin = String(raw.pincode ?? "").replace(/\D/g, "");
    if (!/^[1-9]\d{5}$/.test(pin)) return bad("Please enter the 6-digit pincode of the delivery address.", "PINCODE_REQUIRED");
    if (deliveryPincodes?.length && !deliveryPincodes.includes(pin)) {
      return bad(`Sorry, we don't deliver to ${pin} yet. Choose takeaway, or call us.`, "OUT_OF_AREA");
    }
    address = `${street}, PIN ${pin}`;
  }

  const notesText = typeof raw.notes === "string" ? raw.notes.trim() : "";
  if (notesText.length > NOTES_MAX) return bad(`Please shorten the notes to ${NOTES_MAX} characters.`, "NOTES_TOO_LONG");
  const notes = notesText || null;

  const paymentMode: PaymentMode = raw.paymentMode === "upi" ? "upi" : "cash";

  const coupon = typeof raw.coupon === "string" ? raw.coupon.trim().toUpperCase() : "";
  if (coupon && !/^[A-Z0-9]{3,32}$/.test(coupon)) return bad("This coupon code is not valid right now.", "INVALID_COUPON");

  if (!Array.isArray(raw.lines) || raw.lines.length === 0) return bad("Your order tray is empty.", "EMPTY_ORDER");
  if (raw.lines.length > MAX_LINES) return bad(`An order can contain at most ${MAX_LINES} lines.`, "TOO_MANY_LINES");
  const lines: OrderLineInput[] = [];
  for (const l of raw.lines as unknown[]) {
    const line = (l && typeof l === "object" ? l : {}) as Record<string, unknown>;
    const itemId = typeof line.itemId === "string" ? line.itemId : "";
    const variantId = line.variantId == null || line.variantId === "" ? null : String(line.variantId);
    const quantity = Number(line.quantity);
    if (!ITEM_ID.test(itemId) || (variantId !== null && !VARIANT_ID.test(variantId))) {
      return bad("One of the dishes is no longer on the menu. Please review your tray.", "ITEM_NOT_FOUND");
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      return bad(`Quantities must be between 1 and ${MAX_QUANTITY}.`, "INVALID_QUANTITY");
    }
    lines.push({ itemId, variantId, quantity });
  }

  return { ok: true, value: { name, orderType, address, notes, paymentMode, coupon: coupon || null, lines } };
}
