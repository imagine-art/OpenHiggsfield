// Images and videos are too large for localStorage, so they live in IndexedDB.
import { useEffect, useState } from "react";
import { newId } from "./model.ts";

const memory = new Map<string, Blob>(); // used where IndexedDB does not exist, such as tests

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("openhiggsfield", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("assets");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction("assets", mode);
      const request = work(transaction.objectStore("assets"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

/** Stores a blob and returns its id, which always starts with "asset_". */
export async function putAsset(blob: Blob, id = newId("asset")): Promise<string> {
  if (typeof indexedDB === "undefined") memory.set(id, blob);
  else await run("readwrite", (store) => store.put(blob, id));
  return id;
}

export async function getAsset(id: string): Promise<Blob | undefined> {
  if (typeof indexedDB === "undefined") return memory.get(id);
  return run<Blob | undefined>("readonly", (store) => store.get(id));
}

export function useAssetUrl(id: string | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let cancelled = false;
    let created: string | undefined;
    setUrl(undefined);
    if (id)
      getAsset(id).then((blob) => {
        if (blob && !cancelled) setUrl((created = URL.createObjectURL(blob)));
      }, console.error);
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [id]);
  return url;
}

export async function loadImage(id: string | undefined): Promise<HTMLImageElement | null> {
  const blob = id ? await getAsset(id) : undefined;
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export const fileName = (title: string, extension: string) =>
  `${title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "project"}.${extension}`;
