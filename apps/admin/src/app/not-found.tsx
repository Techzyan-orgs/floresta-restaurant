import { Leaf } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-dvh items-center justify-center bg-canvas p-6">
      <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 text-center shadow-card">
        <div className="leaf-shape mx-auto flex size-14 items-center justify-center bg-brand-soft text-brand-soft-ink">
          <Leaf className="size-7" aria-hidden />
        </div>
        <h1 className="mt-4 font-display text-2xl font-bold text-ink">Page not found</h1>
        <p className="mt-2 text-sm text-ink-muted">That page doesn&apos;t exist in the admin portal.</p>
        <div className="mt-6 flex justify-center">
          <Link href="/admin" className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover">
            Go to the admin portal
          </Link>
        </div>
      </div>
    </main>
  );
}
