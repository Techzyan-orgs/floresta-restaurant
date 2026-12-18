/**
 * English: the source text of the portal and the fallback for any missing key.
 * Each section lives in messages/<area>.ts, next to its Bengali and Hindi.
 */
import { merge, type Sections } from "./messages";

type UnionToIntersection<U> = (U extends unknown ? (x: U) => void : never) extends (x: infer I) => void ? I : never;

/** All English texts, one flat object: "orders.title" → "Orders" */
export type EnglishMessages = UnionToIntersection<Sections[keyof Sections]["en"]>;

export const en = merge("en") as EnglishMessages;

export type MessageKey = keyof EnglishMessages & string;

