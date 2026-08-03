import type { Metadata } from "next";
import { Suspense } from "react";
import { Catalog } from "@/components/Catalog";

export const metadata: Metadata = {
  title: "All Products",
  description:
    "Browse the full WMPC Market catalog — electronics, fashion, home & living, beauty, and sports from independent makers.",
};

function CatalogSkeleton() {
  return (
    <div className="container-x py-8">
      <div className="h-4 w-48 animate-pulse rounded-full bg-stone-200" />
      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="animate-pulse overflow-hidden rounded-3xl bg-white ring-1 ring-stone-900/5">
            <div className="aspect-square bg-sand" />
            <div className="space-y-2 p-5">
              <div className="h-3 w-1/3 rounded-full bg-stone-200" />
              <div className="h-4 w-3/4 rounded-full bg-stone-200" />
              <div className="h-3 w-1/2 rounded-full bg-stone-200" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<CatalogSkeleton />}>
      <Catalog />
    </Suspense>
  );
}
