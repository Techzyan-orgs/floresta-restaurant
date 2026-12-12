import "server-only";
import { z } from "zod";

/**
 * Password rule for every new password set through the portal: at least 12 characters
 * (a short sentence works well), at most 128. Supabase's own password settings apply on
 * top of this.
 */
export const passwordRule = z.string().min(12, "Use at least 12 characters.").max(128, "Use at most 128 characters.");
