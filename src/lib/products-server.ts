import { z } from "zod";
import { supabase } from "./supabase";
import { slugFromName } from "./slug";

/** Tell kbchrono.com to drop its cached pages so panel changes show on the site within seconds. */
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
export function refreshSite() {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    fetch("https://www.kbchrono.com/api/revalidate", { method: "POST", mode: "cors" }).catch(() => {});
  }, 1500);
}

const createProductSchema = z.object({
  name: z.string(),
  collection: z.string(),
  description: z.string(),
  price: z.string(),
  sku: z.string(),
  images: z.array(z.string()).max(100).optional(),
  movement: z.string().optional(),
  case_material: z.string().optional(),
  case_size: z.string().optional(),
  water_resistance: z.string().optional(),
  power_reserve: z.string().optional(),
  crystal: z.string().optional(),
  status: z.string().optional().default('taslak'),
  translations: z.record(z.any()).optional(),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;

export interface WatchProduct extends CreateProductInput {
  image: string;
  tagline: string;
}

// Supabase returns at most 1000 rows per request, so read all products page by page.
export const fetchAllProducts = async (columns = '*') => {
  const pageSize = 1000;
  // Fetch all pages at the same time (was one after another)
  const { count } = await supabase.from('products').select('id', { count: 'exact', head: true });
  if (count && count > 0) {
    const pages = await Promise.all(
      Array.from({ length: Math.ceil(count / pageSize) + 1 }, (_, i) =>
        supabase.from('products').select(columns)
          .order('created_at', { ascending: false }).order('id', { ascending: true })
          .range(i * pageSize, i * pageSize + pageSize - 1)
      )
    );
    if (!pages.some((r) => r.error)) {
      const seen = new Set<string>();
      return pages.flatMap((r) => (r.data || []) as any[]).filter((p: any) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
    }
  }
  const all: any[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from('products')
      .select(columns)
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
  }
  return all;
};

export const getProductsServerFn = async () => {
  try {
    const data = await fetchAllProducts();
    return { success: true, data };
  } catch (error: any) {
    console.error("Error fetching products:", error);
    return { success: false, error: error.message };
  }
};

export const createProductServerFn = async (input: { data: CreateProductInput }) => {
  try {
    const data = createProductSchema.parse(input.data);
    const mainImage = data.images && data.images.length > 0 ? data.images[0] : "https://images.unsplash.com/photo-1614164185128-e4ec99c436d7?auto=format&fit=crop&q=80&w=800";
    
    const { error } = await supabase
      .from('products')
      .insert([{
        name: data.name,
        collection: data.collection,
        description: data.description,
        price: data.price,
        sku: data.sku,
        image: mainImage,
        images: data.images || [],
        movement: data.movement,
        case_material: data.case_material,
        case_size: data.case_size,
        water_resistance: data.water_resistance,
        power_reserve: data.power_reserve,
        crystal: data.crystal,
        status: data.status,
        translations: data.translations || {},
        tagline: "Atölyemizden yeni bir başyapıt",
        slug: await freeSlug(data.name)
      }]);

    if (error) throw error;
    refreshSite();
    return { success: true };
  } catch (error: any) {
    console.error("Error creating product:", error);
    return { success: false, error: error.message || "Failed to update database" };
  }
};

/** Readable address from the name; a short tag is added only if another listing already uses it. */
async function freeSlug(name: string, selfId?: string): Promise<string> {
  const base = slugFromName(name) || "piece";
  const { data } = await supabase.from('products').select('id').eq('slug', base).limit(2);
  if (!data?.length || (data.length === 1 && data[0].id === selfId)) return base;
  return `${base}-${Math.random().toString(36).substring(2, 6)}`;
}

export const updateProductStatusServerFn = async (input: { data: { id: string, status: string } }) => {
  const { data } = input;
  try {
    const { error } = await supabase
      .from('products')
      .update({ status: data.status, updated_at: new Date().toISOString() })
      .eq('id', data.id);

    if (error) throw error;
    refreshSite();
    return { success: true };
  } catch (error: any) {
    console.error("Error updating status:", error);
    return { success: false, error: error.message };
  }
};

export const updateProductServerFn = async (input: { data: { id: string, data: CreateProductInput } }) => {
  const { data: { id } } = input;
  try {
    const data = createProductSchema.parse(input.data.data);
    // Get current images to preserve them if no new images uploaded
    const { data: currentProduct } = await supabase
      .from('products')
      .select('image, images, name, slug, translations')
      .eq('id', id)
      .single();
    // name changed: new readable address; the old one is kept so links already shared still open the piece
    let slugPatch: Record<string, any> = {};
    const translations: any = { ...(data.translations || {}) };
    if (currentProduct && data.name && data.name.trim() !== (currentProduct.name || "").trim() && slugFromName(data.name) !== currentProduct.slug) {
      const next = await freeSlug(data.name, id);
      const meta = { ...((currentProduct.translations as any)?.metadata || {}), ...(translations.metadata || {}) };
      meta.old_slugs = [...new Set([...(meta.old_slugs || []), currentProduct.slug].filter(Boolean))];
      translations.metadata = meta;
      slugPatch = { slug: next };
    }

    const mainImage = data.images && data.images.length > 0 ? data.images[0] : currentProduct?.image;
    const images = data.images && data.images.length > 0 ? data.images : currentProduct?.images;

    const { error } = await supabase
      .from('products')
      .update({
        name: data.name,
        collection: data.collection,
        description: data.description,
        price: data.price,
        sku: data.sku,
        image: mainImage,
        images: images,
        movement: data.movement,
        case_material: data.case_material,
        case_size: data.case_size,
        water_resistance: data.water_resistance,
        power_reserve: data.power_reserve,
        crystal: data.crystal,
        status: data.status,
        translations,
        ...slugPatch,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (error) throw error;
    refreshSite();
    return { success: true };
  } catch (error: any) {
    console.error("Error updating product:", error);
    return { success: false, error: error.message };
  }
};

export const deleteProductServerFn = async (input: { data: { id: string } }) => {
  const { data } = input;
  try {
    const { error } = await supabase
      .from('products')
      .delete()
      .eq('id', data.id);

    if (error) throw error;
    refreshSite();
    return { success: true };
  } catch (error: any) {
    console.error("Error deleting product:", error);
    return { success: false, error: error.message };
  }
};


// ─── Small metadata updates (stock status etc.) without opening the form ─────
export const patchProductMetadataServerFn = async (id: string, patch: Record<string, any>) => {
  try {
    const { data: cur, error: e1 } = await supabase.from('products').select('translations').eq('id', id).single();
    if (e1) throw e1;
    const tr = (cur?.translations || {}) as any;
    const next = { ...tr, metadata: { ...(tr.metadata || {}), ...patch } };
    const { error } = await supabase.from('products').update({ translations: next, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
    refreshSite();
    return { success: true, translations: next };
  } catch (error: any) {
    console.error("Error patching metadata:", error);
    return { success: false, error: error.message };
  }
};

// ─── Orders (WhatsApp sales book) — own table, visible only to signed-in panel users ─
export type OrderStatus = 'kapora' | 'yolda' | 'teslim' | 'iptal';
export interface Order {
  id?: string;
  created_at?: string;
  customer: string;
  phone?: string;
  city?: string;
  product_id?: string | null;
  product_name?: string;
  price?: string;
  deposit?: string;
  status: OrderStatus;
  note?: string;
}

export const listOrdersServerFn = async () => {
  const { data, error } = await supabase.from('orders').select('*').order('created_at', { ascending: false });
  if (error) return { success: false as const, error: error.message, missingTable: /orders|relation|schema cache/i.test(error.message) };
  return { success: true as const, data: (data || []) as Order[] };
};

export const saveOrderServerFn = async (order: Order) => {
  const { id, created_at, ...row } = order;
  const q = id ? supabase.from('orders').update(row).eq('id', id) : supabase.from('orders').insert([row]);
  const { error } = await q;
  return error ? { success: false, error: error.message } : { success: true };
};

export const deleteOrderServerFn = async (id: string) => {
  const { error } = await supabase.from('orders').delete().eq('id', id);
  return error ? { success: false, error: error.message } : { success: true };
};

/** Same change on many products at once (pricing screen: one price for every colour of a model). */
export const updateProductsServerFn = async (ids: string[], patch: Record<string, any>) => {
  try {
    for (let i = 0; i < ids.length; i += 100) {
      const { error } = await supabase.from('products').update({ ...patch, updated_at: new Date().toISOString() }).in('id', ids.slice(i, i + 100));
      if (error) throw error;
    }
    refreshSite();
    return { success: true };
  } catch (error: any) {
    console.error("Error updating products:", error);
    return { success: false, error: error.message };
  }
};
