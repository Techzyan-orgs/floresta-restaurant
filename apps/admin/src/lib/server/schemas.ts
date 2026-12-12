import "server-only";
import { z } from "zod";

/** Input pieces shared by the portal's API routes. */
export const Uuid = z.uuid();
export const Iso = z.iso.datetime({ offset: true });
export const DateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** menu_items.id / category ids (database check constraints) */
export const ItemId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
export const CategoryId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
export const VariantId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/);
/** An order status name (the cafe's workflow decides which are valid) */
export const Status = z.string().regex(/^[a-z_]{3,30}$/);
export const Text = (max: number) => z.string().max(max);
export const OptionalText = (max: number) => z.string().max(max).nullable().optional();
