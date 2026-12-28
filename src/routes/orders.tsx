import { thumb } from "@/lib/thumb";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Loader2, MessageCircle, Plus, ReceiptText, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { PageShell } from "@/components/admin/PageShell";
import { requireAuth, useInactivityLogout } from "@/lib/auth-guard";
import { deleteOrderServerFn, fetchAllProducts, listOrdersServerFn, saveOrderServerFn, type Order, type OrderStatus } from "@/lib/products-server";
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogClose } from "@/components/ui/dialog";

export const Route = createFileRoute("/orders")({
  beforeLoad: requireAuth,
  component: OrdersPage,
});

const STATUSES: { key: OrderStatus; label: string; cls: string }[] = [
  { key: "kapora", label: "Kapora alındı", cls: "bg-amber-500/15 text-amber-700 border-amber-500/30" },
  { key: "yolda", label: "Yolda", cls: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
  { key: "teslim", label: "Teslim edildi", cls: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30" },
  { key: "iptal", label: "İptal", cls: "bg-black/[0.04] text-muted-foreground border-border" },
];
const empty: Order = { customer: "", phone: "", city: "", product_id: null, product_name: "", price: "", deposit: "", status: "kapora", note: "" };
const waLink = (phone?: string) => {
  const d = (phone || "").replace(/[^0-9]/g, "");
  return d ? `https://wa.me/${d}` : null;
};

function OrdersPage() {
  useInactivityLogout();
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [filter, setFilter] = useState<OrderStatus | "all">("all");
  const [edit, setEdit] = useState<Order | null>(null);
  const [saving, setSaving] = useState(false);
  const [pq, setPq] = useState("");
  const [armed, setArmed] = useState<string | null>(null);

  const load = async () => {
    const r = await listOrdersServerFn();
    if (r.success) { setOrders(r.data); setMissing(false); }
    else if (r.missingTable) setMissing(true);
    else toast.error("Siparişler yüklenemedi: " + r.error);
    setLoading(false);
  };
  useEffect(() => {
    load();
    fetchAllProducts("id,name,image,price,status").then((d) => setProducts(d.filter((p: any) => p.status !== "arsiv"))).catch(() => {});
  }, []);

  const shown = filter === "all" ? orders : orders.filter((o) => o.status === filter);
  const totals = useMemo(() => {
    const n = (s?: string) => Number(String(s || "").replace(/[^0-9]/g, "")) || 0;
    const open = orders.filter((o) => o.status === "kapora" || o.status === "yolda");
    return { open: open.length, remaining: open.reduce((t, o) => t + Math.max(0, n(o.price) - n(o.deposit)), 0) };
  }, [orders]);
  const matches = pq.trim().length > 1 ? products.filter((p) => p.name.toLowerCase().includes(pq.trim().toLowerCase())).slice(0, 6) : [];
  const imgOf = (id?: string | null) => products.find((p) => p.id === id)?.image;

  const save = async () => {
    if (!edit) return;
    if (!edit.customer.trim()) return toast.error("Müşteri adını yazın.");
    setSaving(true);
    const r = await saveOrderServerFn(edit);
    setSaving(false);
    if (r.success) { toast.success("Sipariş kaydedildi."); setEdit(null); load(); }
    else toast.error("Kaydedilemedi: " + r.error);
  };
  const setStatus = async (o: Order, status: OrderStatus) => {
    setOrders((prev) => prev.map((x) => (x.id === o.id ? { ...x, status } : x)));
    const r = await saveOrderServerFn({ ...o, status });
    if (!r.success) { toast.error("Kaydedilemedi: " + r.error); load(); }
  };
  const remove = async (id: string) => {
    if (armed !== id) {
      setArmed(id);
      toast.warning("Silmek için çöp kutusuna tekrar basın.");
      setTimeout(() => setArmed((c) => (c === id ? null : c)), 5000);
      return;
    }
    setArmed(null);
    const r = await deleteOrderServerFn(id);
    if (r.success) { toast.success("Sipariş silindi."); setEdit(null); load(); }
    else toast.error("Silinemedi: " + r.error);
  };

  return (
    <PageShell
      icon={<ReceiptText className="h-6 w-6 text-gold" strokeWidth={1.75} />}
      title="Siparişler"
      subtitle="WhatsApp siparişleri ve müşteriler tek yerde: kim, ne aldı, kapora, teslim."
      actions={
        !missing ? (
          <button type="button" onClick={() => { setEdit({ ...empty }); setPq(""); }} className="inline-flex items-center gap-2 rounded-xl bg-gradient-gold px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-gold-glow">
            <Plus className="h-4 w-4" /> Yeni Sipariş
          </button>
        ) : null
      }
    >
      {loading ? (
        <div className="flex items-center gap-3 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin text-gold" /> Yükleniyor…</div>
      ) : missing ? (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-sm leading-relaxed">
          <b>Sipariş defteri için veritabanında tek seferlik bir kurulum gerekiyor.</b>
          <br />
          Müşteri bilgileri gizli kalsın diye siparişler ürünlerden ayrı, sadece panele giriş yapanların görebildiği bir tabloda tutulur. Kurulum yapılınca bu sayfa açılır.
        </div>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-2">
            {[{ key: "all", label: `Tümü · ${orders.length}` }, ...STATUSES.map((s) => ({ key: s.key, label: `${s.label} · ${orders.filter((o) => o.status === s.key).length}` }))].map((f) => (
              <button key={f.key} type="button" onClick={() => setFilter(f.key as any)} className={`rounded-full border px-3.5 py-1.5 text-xs font-medium ${filter === f.key ? "border-gold/60 bg-gold/15 text-gold" : "border-border text-muted-foreground hover:text-foreground"}`}>
                {f.label}
              </button>
            ))}
            <span className="ml-auto text-xs text-muted-foreground">
              Açık sipariş: <b className="text-foreground">{totals.open}</b> · Kalan tahsilat: <b className="text-foreground">$ {totals.remaining.toLocaleString("tr-TR")}</b>
            </span>
          </div>
          {shown.length === 0 ? (
            <div className="rounded-2xl border border-border bg-surface/40 p-10 text-center text-sm text-muted-foreground">Henüz sipariş yok. “Yeni Sipariş” ile ekleyin.</div>
          ) : (
            <div className="rounded-2xl border border-border bg-surface/40 divide-y divide-border/40 overflow-hidden">
              {shown.map((o) => {
                const st = STATUSES.find((s) => s.key === o.status) || STATUSES[0];
                const wa = waLink(o.phone);
                return (
                  <div key={o.id} className="flex flex-wrap items-center gap-3 p-4 hover:bg-surface/60">
                    <div className="h-14 w-14 shrink-0 rounded-lg bg-white p-1">{imgOf(o.product_id) ? <img src={thumb(imgOf(o.product_id))} alt="" loading="lazy" className="h-full w-full object-contain" /> : null}</div>
                    <button type="button" onClick={() => { setEdit({ ...o }); setPq(""); }} className="min-w-[180px] flex-1 text-left">
                      <div className="text-[14px] font-semibold">{o.customer}{o.city ? <span className="font-normal text-muted-foreground"> · {o.city}</span> : null}</div>
                      <div className="text-[12px] text-muted-foreground">{o.product_name || "—"}</div>
                      <div className="text-[11px] text-muted-foreground/80 mt-0.5">
                        {o.price ? `Fiyat $ ${o.price}` : ""}{o.deposit ? ` · Kapora $ ${o.deposit}` : ""}{o.created_at ? ` · ${new Date(o.created_at).toLocaleDateString("tr-TR")}` : ""}
                      </div>
                    </button>
                    <select value={o.status} onChange={(e) => setStatus(o, e.target.value as OrderStatus)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold outline-none ${st.cls}`}>
                      {STATUSES.map((s) => <option key={s.key} value={s.key} className="bg-background text-foreground">{s.label}</option>)}
                    </select>
                    {wa ? (
                      <a href={wa} target="_blank" rel="noreferrer" title="WhatsApp" className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700">
                        <MessageCircle className="h-4 w-4" />
                      </a>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      <Dialog open={!!edit} onOpenChange={(v) => !v && setEdit(null)}>
        <DialogContent className="max-w-lg rounded-3xl glass-strong border border-border/40 p-0 [&>button:last-child]:hidden">
          {edit ? (
            <div className="p-6">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <DialogTitle className="font-display text-xl font-semibold">{edit.id ? "Siparişi Düzenle" : "Yeni Sipariş"}</DialogTitle>
                  <DialogDescription className="text-xs text-muted-foreground mt-1">Müşteri bilgileri sadece panelde görünür.</DialogDescription>
                </div>
                <DialogClose className="flex h-8 w-8 items-center justify-center rounded-full border border-gold/20 bg-gold/10 text-gold"><X className="h-4 w-4" /></DialogClose>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {([["customer", "Müşteri adı", "col-span-2"], ["phone", "Telefon (WhatsApp)", ""], ["city", "Şehir", ""]] as const).map(([k, l, cls]) => (
                  <label key={k} className={`text-[11px] uppercase tracking-wider text-muted-foreground ${cls}`}>
                    {l}
                    <input value={(edit as any)[k] || ""} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} className="mt-1 w-full rounded-xl border border-border bg-input/60 px-3 py-2.5 text-sm normal-case tracking-normal text-foreground" />
                  </label>
                ))}
                <label className="col-span-2 text-[11px] uppercase tracking-wider text-muted-foreground">
                  Ürün
                  <input
                    value={pq || edit.product_name || ""}
                    onChange={(e) => { setPq(e.target.value); setEdit({ ...edit, product_name: e.target.value, product_id: null }); }}
                    placeholder="Ürün adı yazın, listeden seçin"
                    className="mt-1 w-full rounded-xl border border-border bg-input/60 px-3 py-2.5 text-sm normal-case tracking-normal text-foreground"
                  />
                  {matches.length && !edit.product_id ? (
                    <div className="mt-1 max-h-56 overflow-y-auto rounded-xl border border-border bg-background normal-case tracking-normal">
                      {matches.map((p) => (
                        <button key={p.id} type="button" onClick={() => { setEdit({ ...edit, product_id: p.id, product_name: p.name, price: edit.price || String(p.price || "") }); setPq(""); }} className="flex w-full items-center gap-2 p-2 text-left text-[13px] text-foreground hover:bg-surface">
                          <img src={thumb(p.image, 80)} alt="" loading="lazy" className="h-9 w-9 rounded bg-white object-contain" />
                          <span className="truncate">{p.name}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </label>
                {([["price", "Fiyat ($)"], ["deposit", "Alınan kapora ($)"]] as const).map(([k, l]) => (
                  <label key={k} className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    {l}
                    <input inputMode="numeric" value={(edit as any)[k] || ""} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} className="mt-1 w-full rounded-xl border border-border bg-input/60 px-3 py-2.5 text-sm text-foreground" />
                  </label>
                ))}
                <label className="col-span-2 text-[11px] uppercase tracking-wider text-muted-foreground">
                  Durum
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {STATUSES.map((s) => (
                      <button key={s.key} type="button" onClick={() => setEdit({ ...edit, status: s.key })} className={`rounded-full border px-3 py-1.5 text-xs normal-case tracking-normal ${edit.status === s.key ? s.cls : "border-border text-muted-foreground"}`}>{s.label}</button>
                    ))}
                  </div>
                </label>
                <label className="col-span-2 text-[11px] uppercase tracking-wider text-muted-foreground">
                  Not
                  <textarea rows={2} value={edit.note || ""} onChange={(e) => setEdit({ ...edit, note: e.target.value })} className="mt-1 w-full rounded-xl border border-border bg-input/60 px-3 py-2.5 text-sm normal-case tracking-normal text-foreground" />
                </label>
              </div>
              <div className="mt-6 flex items-center gap-2">
                {edit.id ? (
                  <button type="button" onClick={() => remove(edit.id!)} className="flex h-11 w-11 items-center justify-center rounded-xl border border-border text-muted-foreground hover:text-destructive" title="Sil">
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
                <button type="button" onClick={save} disabled={saving} className="ml-auto inline-flex h-11 items-center gap-2 rounded-xl bg-gradient-gold px-6 text-sm font-semibold text-primary-foreground disabled:opacity-60">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Kaydet
                </button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
