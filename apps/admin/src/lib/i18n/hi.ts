/** हिन्दी: everyday restaurant-staff Hindi. Typed per section in messages/<area>.ts. */
import type { MessageKey } from "./en";
import { merge } from "./messages";

export const hi = merge("hi") as Record<MessageKey, string>;
