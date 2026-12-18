"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Loading } from "@/components/admin/ui";
import { useT } from "@/lib/i18n/I18nProvider";

/** The WhatsApp opt-in list is now part of Admin → Contacts (old bookmarks land there). */
export default function WhatsAppRedirect() {
  const router = useRouter();
  const t = useT();
  useEffect(() => {
    router.replace("/admin/contacts");
  }, [router]);
  return <Loading label={t("overview.openingContacts")} />;
}
