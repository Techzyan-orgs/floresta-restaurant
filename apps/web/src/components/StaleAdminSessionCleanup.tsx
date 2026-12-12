"use client";

import { useEffect } from "react";

/** localStorage keys the old in-site admin portal used (sign-in, lock, preferences). */
const OLD_ADMIN_KEYS = /^floresta_(admin|verify_)/;

/**
 * The admin portal used to run on this site and kept its sign-in (including a refresh
 * token) in this origin's localStorage. It now runs on its own host, so any copy left
 * here is deleted on the first visit: no script on the public site can ever reach it.
 */
export function StaleAdminSessionCleanup() {
  useEffect(() => {
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && OLD_ADMIN_KEYS.test(key)) localStorage.removeItem(key);
      }
    } catch {
      // storage unavailable: nothing stored either
    }
  }, []);
  return null;
}
