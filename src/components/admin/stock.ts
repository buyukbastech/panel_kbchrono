// Stock status options shared by the product form and the product list
export const STOCK_OPTIONS = [
  { key: "dubai", label: "Dubai'de stokta", short: "Dubai", on: "border-emerald-500/50 bg-emerald-500/15 text-emerald-300" },
  { key: "istanbul", label: "İstanbul'da stokta", short: "İstanbul", on: "border-emerald-500/50 bg-emerald-500/15 text-emerald-300" },
  { key: "order", label: "Siparişle", short: "Siparişle", on: "border-amber-500/50 bg-amber-500/15 text-amber-300" },
  { key: "sold", label: "Satıldı", short: "Satıldı", on: "border-rose-500/50 bg-rose-500/15 text-rose-300" },
] as const;

export function stockLabel(stock?: { status?: string; qty?: number }) {
  const o = STOCK_OPTIONS.find((x) => x.key === stock?.status);
  if (!o) return null;
  return { text: (o.key === "dubai" || o.key === "istanbul") && stock?.qty ? `${o.short} · ${stock.qty}` : o.short, cls: o.on };
}
