"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { useStorageClaimed } from "@/components/storage-claim";
import { useIsOwner } from "@/lib/api";
import type { Product } from "@/lib/catalog/marketing";
import { ReadError } from "./read-error";

/** A product named by a starter can arrive just after the product list was read. */
export function ProductParam({ products, onProduct }: { products: Product[] | undefined; onProduct: (p: Product) => void }) {
  const params = useSearchParams();
  const path = usePathname();
  const id = params.get("product");
  const done = useRef<string | null>(null);
  const cache = useQueryClient();
  const owner = useIsOwner();
  const claimed = useStorageClaimed();
  const item = products?.find((p) => p.id === id);
  const request = useQuery({
    queryKey: ["marketing-product", id],
    enabled: owner && !!products && !!id && !item,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!id || !/^[a-zA-Z0-9_-]{1,160}$/.test(id)) return null;
      const r = await fetch("/api/products/" + encodeURIComponent(id), { signal, redirect: "error" });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error("Product unavailable");
      const value: Product = await r.json();
      if (value.id !== id) throw new Error("Wrong product");
      return value;
    },
  });
  const product = item ?? (request.isError ? null : request.data);
  useEffect(() => {
    if (!id) done.current = null;
    if (!id || !owner || !claimed || !product || request.isFetching || done.current === id) return;
    done.current = id;
    if (!item) cache.setQueryData<Product[]>(["products", "all"], (old) =>
      old?.some((p) => p.id === id) ? old : [product, ...(old ?? [])]);
    onProduct(product);
  }, [id, owner, claimed, product, request.isFetching, item, cache, onProduct]);

  if (!owner || !id || !products || item) return null;
  if (request.isError) return <ReadError label="This product could not be opened." query={request}/>;
  if (request.data !== null || request.isFetching) return null;
  const rest = new URLSearchParams(params);
  rest.delete("product");
  return (
    <div role="alert" className="mx-auto flex max-w-lg flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
      This product is unavailable.
      <Link className="font-medium text-brand-text hover:underline" href={path + (rest.size ? "?" + rest : "")}>Choose another product</Link>
    </div>
  );
}
