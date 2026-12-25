"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { db } from "@/lib/db/schema";
import { getImageBlob } from "@/lib/db/images";

/** Live shop settings (undefined while loading). Re-renders on any change. */
export function useShopRecord() {
  return useLiveQuery(() => db.shop.get("shop"), []);
}

/** Active products sorted by English name (live). */
export function useProducts() {
  return useLiveQuery(() => db.products.where("isActive").equals(1).sortBy("nameEn"), []);
}

export function useCategories() {
  return useLiveQuery(() => db.categories.orderBy("sortOrder").toArray(), []);
}

/** Object URL for a stored image; revoked automatically. */
export function useImageUrl(id: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!id) {
      setUrl(null);
      return;
    }
    let objectUrl: string | null = null;
    let cancelled = false;
    getImageBlob(id).then((blob) => {
      if (cancelled || !blob) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);
  return url;
}
