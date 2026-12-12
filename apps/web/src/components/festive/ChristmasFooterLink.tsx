import Link from "next/link";
import { christmasSeason } from "@/lib/festive";

/** Footer quick link to the homepage's Christmas section, only during the season */
export async function ChristmasFooterLink() {
  const { phase } = await christmasSeason();
  if (phase !== "during") return null;
  return (
    <li>
      <Link href="/#christmas" className="font-semibold text-honey-300 transition hover:text-honey-100">
        Christmas &amp; New Year
      </Link>
    </li>
  );
}
