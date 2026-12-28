import { supabase } from "./supabase";

// Light product list shared by every page: only the columns the lists need (no photo arrays or long texts),
// kept in memory and on this device, so pages open instantly and refresh quietly in the background.
const COLS = "id,name,sku,collection,status,price,image,created_at,updated_at,slug,description,meta:translations->metadata";
const KEY = "kb_products_v1";
const PAGE = 1000;

let mem: any[] | null = null;
let inflight: Promise<any[]> | null = null;
const listeners = new Set<(rows: any[]) => void>();

const fromRow = (r: any) => {
  const { meta, ...rest } = r;
  return { ...rest, translations: { metadata: meta || {} } };
};

function readDisk(): any[] | null {
  try {
    const s = localStorage.getItem(KEY);
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}
function writeDisk(rows: any[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(rows));
  } catch {
    /* storage full or blocked: memory cache still works */
  }
}

async function fetchFresh(): Promise<any[]> {
  const { count } = await supabase.from("products").select("id", { count: "exact", head: true });
  const n = Math.max(1, Math.ceil((count || 0) / PAGE) + 1);
  const pages = await Promise.all(
    Array.from({ length: n }, (_, i) =>
      supabase.from("products").select(COLS)
        .order("created_at", { ascending: false }).order("id", { ascending: true })
        .range(i * PAGE, i * PAGE + PAGE - 1)
    )
  );
  const err = pages.find((p) => p.error)?.error;
  if (err) throw err;
  const seen = new Set<string>();
  return pages.flatMap((p) => (p.data || []) as any[]).filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true))).map(fromRow);
}

/** Cached rows right away (if any), then fresh rows. Returns an unsubscribe function. */
export function watchProducts(cb: (rows: any[]) => void): () => void {
  listeners.add(cb);
  const cached = mem || (mem = readDisk());
  if (cached) cb(cached);
  refreshProducts().catch(() => {});
  return () => listeners.delete(cb);
}

export function refreshProducts(): Promise<any[]> {
  if (!inflight) {
    inflight = fetchFresh()
      .then((rows) => {
        mem = rows;
        writeDisk(rows);
        listeners.forEach((l) => l(rows));
        return rows;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/** Full product (photos, texts) for the edit and copy forms. */
export async function getFullProduct(id: string) {
  const { data, error } = await supabase.from("products").select("*").eq("id", id).single();
  if (error) throw error;
  return data;
}
