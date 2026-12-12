import { redirect } from "next/navigation";

/** The portal lives under /admin (same paths as before the split, so bookmarks keep working). */
export default function Home() {
  redirect("/admin");
}
