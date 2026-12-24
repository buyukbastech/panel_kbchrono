import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, CircleDollarSign, Loader2, Rocket, Search } from "lucide-react";
import { toast } from "sonner";
import { PageShell } from "@/components/admin/PageShell";
import { fetchAllProducts, updateProductsServerFn } from "@/lib/products-server";
import { requireAuth, useInactivityLogout } from "@/lib/auth-guard";
import { modelGroupKey } from "@/lib/model-group";

export const Route = createFileRoute("/pricing")({
  beforeLoad: requireAuth,
  component: PricingPage,
});

type P = { id: string; name: string; price: string | null; image: string | null; images: string[] | null; collection: string | null; status: string };
type Group = { key: string; title: string; collection: string; items: (P & { variant: string })[] };

const COLS: Array<[string, string]> = [
  ["", "Hepsi"],
  ["Rare Bags", "Çanta"],
  ["Jewellery", "Mücevher"],
  ["Old Money", "Giyim & Ayakkabı"],
  ["Personalization", "Kişiselleştirme"],
  ["watch", "Saat"],
];
const NON_WATCH = ["Rare Bags", "Jewellery", "Old Money", "Clothing & Shoes", "Personalization", "Belts", "Sunglasses", "Accessories"];
const hasPrice = (p: P) => /\d/.test(p.price || "");
const num = (s: string) => Number(String(s).replace(/[^\d]/g, "")) || 0;
/** Same format as the rest of the panel: $1.400 */
const fmt = (n: number) => "$" + n.toLocaleString("de-DE");
const cover = (p: P) => p.image || p.images?.[0] || "";

function PricingPage() {
  useInactivityLogout();
  const [all, setAll] = useState<P[]>([]);
  const [loading, setLoading] = useState(true);
  const [col, setCol] = useState("Rare Bags");
  const [show, setShow] = useState<"new" | "none" | "priced" | "all">(typeof window !== "undefined" && /[?&]yeni=1/.test(window.location.search) ? "new" : "none");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(40);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    fetchAllProducts("id,name,price,image,images,collection,status,created_at")
      .then((d) => setAll((d as P[]).filter((p) => p.status === "taslak")))
      .catch((e) => toast.error("Ürünler yüklenemedi: " + e.message))
      .finally(() => setLoading(false));
  }, []);

  const groups = useMemo(() => {
    const m = new Map<string, Group>();
    for (const p of all) {
      const c = p.collection || "";
      const { key, title, variant } = modelGroupKey(p.name, c);
      const g = m.get(key) || { key, title, collection: c, items: [] };
      g.items.push({ ...p, variant });
      m.set(key, g);
    }
    for (const g of m.values()) g.items.sort((a, b) => a.variant.localeCompare(b.variant));
    return [...m.values()].sort((a, b) => b.items.length - a.items.length || a.title.localeCompare(b.title));
  }, [all]);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = groups.filter((g) => {
    if (col === "watch" ? NON_WATCH.includes(g.collection) : col && g.collection !== col) return false;
    const priced = g.items.every(hasPrice);
    if (show === "new" && !g.items.some((i) => Date.now() - new Date((i as any).created_at || 0).getTime() < 8 * 3600_000)) return false;
    if (show === "new" && priced) return false;
    if (show === "none" && priced) return false;
    if (show === "priced" && !priced) return false;
    return words.every((w) => (g.title + " " + g.items.map((i) => i.name).join(" ")).toLowerCase().includes(w));
  });
  const unpriced = all.filter((p) => !hasPrice(p)).length;

  const setLocal = (ids: string[], patch: Partial<P>) => setAll((cur) => cur.map((p) => (ids.includes(p.id) ? { ...p, ...patch } : p)));

  const savePrice = async (g: Group, value: string, only?: P) => {
    const n = num(value);
    if (!n) return toast.error("Fiyatı rakamla yazın");
    const items = only ? [only] : g.items;
    const ids = items.map((i) => i.id);
    const before = items.map((i) => [i.id, i.price] as const);
    setBusy(g.key);
    const r = await updateProductsServerFn(ids, { price: fmt(n) });
    setBusy(null);
    if (!r.success) return toast.error("Kaydedilemedi: " + r.error);
    setLocal(ids, { price: fmt(n) });
    toast.success(`${only ? only.name : g.title} · ${ids.length} ürün → ${fmt(n)}`, {
      action: {
        label: "Geri al",
        onClick: async () => {
          for (const [id, price] of before) await updateProductsServerFn([id], { price: price || "" });
          setAll((cur) => cur.map((p) => { const b = before.find(([id]) => id === p.id); return b ? { ...p, price: b[1] } : p; }));
        },
      },
    });
  };

  const publish = async (g: Group) => {
    const ids = g.items.filter(hasPrice).map((i) => i.id);
    if (!ids.length) return toast.error("Önce fiyat yazın");
    setBusy(g.key);
    const r = await updateProductsServerFn(ids, { status: "yayinda" });
    setBusy(null);
    if (!r.success) return toast.error("Yayına alınamadı: " + r.error);
    setAll((cur) => cur.filter((p) => !ids.includes(p.id)));
    toast.success(`${g.title} · ${ids.length} ürün yayında`, {
      action: {
        label: "Geri al",
        onClick: async () => {
          await updateProductsServerFn(ids, { status: "taslak" });
          setAll((cur) => [...cur, ...g.items.filter((i) => ids.includes(i.id))]);
        },
      },
    });
  };

  return (
    <PageShell
      icon={<CircleDollarSign className="h-6 w-6 text-gold" />}
      title="Fiyatlandır"
      subtitle={loading ? "Taslaklar yükleniyor…" : `Taslakta ${all.length} ürün · ${unpriced} tanesi fiyatsız · aynı modelin renkleri tek kartta`}
    >
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {COLS.map(([k, label]) => (
          <button key={k} onClick={() => { setCol(k); setLimit(40); }} className={`rounded-full border px-4 py-1.5 text-sm ${col === k ? "border-gold bg-gold/15 text-gold" : "border-border text-muted-foreground hover:text-foreground"}`}>
            {label}
          </button>
        ))}
        <span className="mx-2 h-5 w-px bg-border" />
        {([["new", "Yeni yüklenenler"], ["none", "Fiyatsızlar"], ["priced", "Fiyatı girilenler"], ["all", "Hepsi"]] as const).map(([k, label]) => (
          <button key={k} onClick={() => setShow(k)} className={`rounded-full border px-4 py-1.5 text-sm ${show === k ? "border-gold bg-gold/15 text-gold" : "border-border text-muted-foreground hover:text-foreground"}`}>
            {label}
          </button>
        ))}
        <div className="relative ml-auto w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Model ara (örn. Puzzle)" className="w-full rounded-full border border-border bg-background/60 py-2 pl-9 pr-4 text-sm outline-none focus:border-gold/60" />
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Yükleniyor…</div>
      ) : !list.length ? (
        <div className="rounded-2xl border border-border p-10 text-center text-muted-foreground">Bu filtrede taslak yok.</div>
      ) : (
        <>
          <div className="mb-3 text-xs text-muted-foreground">{list.length} model · {list.reduce((a, g) => a + g.items.length, 0)} ürün · üstteki kutu: bütün renklere aynı fiyat · alttaki satırlar: tek tek fiyat · Enter ile kaydedilir</div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {list.slice(0, limit).map((g) => (
              <GroupCard key={g.key} g={g} busy={busy === g.key} onPrice={(v, only) => savePrice(g, v, only)} onPublish={() => publish(g)} />
            ))}
          </div>
          {list.length > limit ? (
            <button onClick={() => setLimit((l) => l + 40)} className="mx-auto mt-6 block rounded-full border border-border px-6 py-2 text-sm hover:border-gold/60">
              Daha fazla göster · {list.length - limit}
            </button>
          ) : null}
        </>
      )}
    </PageShell>
  );
}

function GroupCard({ g, busy, onPrice, onPublish }: { g: Group; busy: boolean; onPrice: (v: string, only?: P) => void; onPublish: () => void }) {
  const prices = [...new Set(g.items.filter(hasPrice).map((i) => num(i.price || "")))];
  const allPriced = g.items.every(hasPrice);
  const [val, setVal] = useState(prices.length === 1 && allPriced ? prices[0].toLocaleString("de-DE") : "");
  const [sel, setSel] = useState(0);
  useEffect(() => {
    if (prices.length === 1 && allPriced) setVal(prices[0].toLocaleString("de-DE"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.items.map((i) => i.price).join("|")]);
  const big = g.items[sel] || g.items[0];
  const many = g.items.length > 1;

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card/60">
      <div className="flex gap-3 p-3">
        <div className="h-36 w-36 flex-none overflow-hidden rounded-xl bg-white">
          {cover(big) ? <img src={cover(big)} alt="" loading="lazy" className="h-full w-full object-contain" /> : null}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] uppercase tracking-wider text-gold/80">{g.collection || "Kategorisiz"}</div>
          <div className="mt-0.5 font-display text-lg leading-tight">{g.title}</div>
          <div className="mt-1 text-xs text-muted-foreground">{many ? `${g.items.length} renk / çeşit — hepsi aşağıda` : big.name}</div>
          <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); onPrice(val); }}>
            <span className="text-lg text-muted-foreground">$</span>
            <input
              value={val}
              onChange={(e) => setVal(e.target.value.replace(/[^\d.,]/g, ""))}
              inputMode="numeric"
              placeholder={many ? "hepsine fiyat" : "fiyat"}
              className="w-32 border-0 border-b-2 border-dotted border-gold/60 bg-transparent px-1 py-1 text-lg outline-none focus:border-gold"
            />
            <button type="submit" disabled={busy} className="rounded-full border border-gold/50 px-3 py-1.5 text-xs text-gold hover:bg-gold/10 disabled:opacity-50">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : many ? `Hepsine uygula ↵` : "Kaydet ↵"}
            </button>
          </form>
          {g.items.some(hasPrice) ? (
            <button onClick={onPublish} disabled={busy} className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-gold px-3.5 py-1.5 text-xs font-medium text-black hover:opacity-90 disabled:opacity-50">
              <Rocket className="h-3.5 w-3.5" /> {g.items.filter(hasPrice).length > 1 ? `Fiyatı girilen ${g.items.filter(hasPrice).length} ürünü yayına al` : "Yayına al"}
            </button>
          ) : null}
        </div>
      </div>
      {many ? (
        <div className="max-h-[360px] overflow-y-auto border-t border-border/50">
          {g.items.map((p, i) => (
            <VariantRow key={p.id} p={p} active={i === sel} onShow={() => setSel(i)} onPrice={(v) => onPrice(v, p)} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** One colour of the model: its photo, its colour/leather words and its own price. */
function VariantRow({ p, active, onShow, onPrice }: { p: P & { variant: string }; active: boolean; onShow: () => void; onPrice: (v: string) => void }) {
  const [v, setV] = useState(hasPrice(p) ? num(p.price || "").toLocaleString("de-DE") : "");
  useEffect(() => setV(hasPrice(p) ? num(p.price || "").toLocaleString("de-DE") : ""), [p.price]);
  return (
    <div className={`flex items-center gap-3 border-b border-border/30 px-3 py-2 ${active ? "bg-gold/10" : ""}`}>
      <button type="button" onClick={onShow} className="h-14 w-14 flex-none overflow-hidden rounded-lg bg-white" title="Büyük göster">
        {cover(p) ? <img src={cover(p)} alt="" loading="lazy" className="h-full w-full object-contain" /> : null}
      </button>
      <button type="button" onClick={onShow} className="min-w-0 flex-1 text-left">
        <div className="truncate text-sm">{p.variant}</div>
        <div className="truncate text-[11px] text-muted-foreground">{p.name}</div>
      </button>
      <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); onPrice(v); }}>
        <span className="text-sm text-muted-foreground">$</span>
        <input
          value={v}
          onChange={(e) => setV(e.target.value.replace(/[^\d.,]/g, ""))}
          inputMode="numeric"
          placeholder="fiyat"
          className="w-20 border-0 border-b border-dotted border-gold/50 bg-transparent px-1 py-0.5 text-sm outline-none focus:border-gold"
        />
        {hasPrice(p) ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <span className="w-3.5" />}
      </form>
    </div>
  );
}
