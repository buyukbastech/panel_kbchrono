import { thumb } from "@/lib/thumb";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, CircleDollarSign, Loader2, Rocket, Search } from "lucide-react";
import { toast } from "sonner";
import { PageShell } from "@/components/admin/PageShell";
import { fetchAllProducts, updateProductsServerFn } from "@/lib/products-server";
import { requireAuth, useInactivityLogout } from "@/lib/auth-guard";
import { pricingGroup } from "@/lib/model-group";

export const Route = createFileRoute("/pricing")({
  beforeLoad: requireAuth,
  component: PricingPage,
});

type P = { id: string; name: string; price: string | null; image: string | null; images: string[] | null; collection: string | null; status: string };
type Group = { key: string; title: string; collection: string; section: string; items: (P & { variant: string })[] };

const COLS: Array<[string, string]> = [
  ["", "Hepsi"],
  ["Rare Bags", "Çanta"],
  ["Jewellery", "Mücevher"],
  ["Old Money", "Giyim & Ayakkabı"],
  ["Wallets & Card Holders", "Cüzdan & Kartlık"],
  ["Bag Charms", "Çanta Charm"],
  ["Personalization", "Kişiselleştirme"],
  ["watch", "Saat"],
];
const NON_WATCH = ["Wallets & Card Holders", "Bag Charms", "Rare Bags", "Jewellery", "Old Money", "Clothing & Shoes", "Personalization", "Belts", "Sunglasses", "Accessories"];
const hasPrice = (p: P) => /\d/.test(p.price || "");
const num = (s: string) => Number(String(s).replace(/[^\d]/g, "")) || 0;
/** Same format as the rest of the panel: $1.400 */
const fmt = (n: number) => "$" + n.toLocaleString("de-DE");
const cover = (p: P) => p.image || p.images?.[0] || "";

function PricingPage() {
  useInactivityLogout();
  const [all, setAll] = useState<P[]>([]);
  const [loading, setLoading] = useState(true);
  const [col, setCol] = useState(typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("kat") ?? "" : "");
  const [show, setShow] = useState<"new" | "none" | "priced" | "all">(typeof window !== "undefined" && /[?&]yeni=1/.test(window.location.search) ? "new" : "none");
  const [q, setQ] = useState(typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("q") ?? "" : "");
  const [limit, setLimit] = useState(40);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    fetchAllProducts("id,name,sku,price,image,images,collection,status,created_at")
      .then((d) => setAll((d as P[]).filter((p) => p.status === "taslak" || (p.status === "yayinda" && !(p.price && String(p.price).trim())))))
      .catch((e) => toast.error("Ürünler yüklenemedi: " + e.message))
      .finally(() => setLoading(false));
  }, []);

  const groups = useMemo(() => {
    const m = new Map<string, Group>();
    for (const p of all) {
      const c = p.collection || "";
      const { key, title, variant, section } = pricingGroup(p.name, c, p.id);
      const g = m.get(key) || { key, title, collection: c, section, items: [] };
      g.items.push({ ...p, variant });
      m.set(key, g);
    }
    for (const g of m.values()) g.items.sort((a, b) => a.variant.localeCompare(b.variant));
    // same brand + product type side by side under one heading; within it, multi-colour models first
    return [...m.values()].sort((a, b) => a.collection.localeCompare(b.collection) || a.section.localeCompare(b.section) || b.items.length - a.items.length || a.title.localeCompare(b.title));
  }, [all]);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = groups.filter((g) => {
    if (col === "watch" ? NON_WATCH.includes(g.collection) : col && g.collection !== col) return false;
    const priced = g.items.every(hasPrice);
    if (show === "new" && !g.items.some((i) => Date.now() - new Date((i as any).created_at || 0).getTime() < 8 * 3600_000)) return false;
    if (show === "new" && priced) return false;
    if (show === "none" && priced) return false;
    if (show === "priced" && !priced) return false;
    return words.every((w) => (g.title + " " + g.items.map((i) => i.name + " " + ((i as any).sku || "")).join(" ")).toLowerCase().includes(w));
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

  /** One price for every unpriced listing under a heading; each listing stays its own product. */
  const priceSection = async (gs: Group[], value: string) => {
    const n = num(value);
    if (!n) return toast.error("Fiyatı rakamla yazın");
    const ids = gs.flatMap((g) => g.items).filter((i) => !hasPrice(i)).map((i) => i.id);
    if (!ids.length) return toast.error("Bu başlıkta fiyatsız ürün kalmadı");
    setBusy("sec:" + gs[0].section);
    const r = await updateProductsServerFn(ids, { price: fmt(n) });
    setBusy(null);
    if (!r.success) return toast.error("Kaydedilemedi: " + r.error);
    setLocal(ids, { price: fmt(n) });
    toast.success(`${gs[0].section} · ${ids.length} fiyatsız ürün → ${fmt(n)}`, {
      action: { label: "Geri al", onClick: async () => { await updateProductsServerFn(ids, { price: "" }); setLocal(ids, { price: "" }); } },
    });
  };
  const publishMany = async (gs: Group[], label: string) => {
    const ids = gs.flatMap((g) => g.items).filter(hasPrice).map((i) => i.id);
    if (!ids.length) return toast.error("Fiyatı girilmiş ürün yok");
    setBusy("pub:" + label);
    for (let i = 0; i < ids.length; i += 200) {
      const r = await updateProductsServerFn(ids.slice(i, i + 200), { status: "yayinda" });
      if (!r.success) { setBusy(null); return toast.error("Yayına alınamadı: " + r.error); }
    }
    setBusy(null);
    setAll((cur) => cur.filter((p) => !ids.includes(p.id)));
    toast.success(`${label} · ${ids.length} ürün yayında`);
  };
  /** Jewellery without a price goes live as "price on request" (the site shows that for an empty price). */
  const publishOnRequest = async (gs: Group[]) => {
    const ids = gs.flatMap((g) => g.items).filter((i) => !hasPrice(i)).map((i) => i.id);
    if (!ids.length) return toast.error("Fiyatsız mücevher yok");
    setBusy("por");
    const r = await updateProductsServerFn(ids, { status: "yayinda" });
    setBusy(null);
    if (!r.success) return toast.error("Yayına alınamadı: " + r.error);
    setAll((cur) => cur.filter((p) => !ids.includes(p.id)));
    toast.success(`${ids.length} mücevher "Price on request" olarak yayında`);
  };
  const shown = list.slice(0, limit);
  // every card of a heading, also the ones past "Daha fazla göster", so the heading's price box reaches all of them
  const fullSec = new Map<string, Group[]>();
  for (const g of list) { const n = `${g.collection} · ${g.section}`; fullSec.set(n, [...(fullSec.get(n) || []), g]); }
  const sections: Array<{ name: string; groups: Group[]; all: Group[] }> = [];
  for (const g of shown) {
    const name = `${g.collection} · ${g.section}`;
    const last = sections[sections.length - 1];
    if (last && last.name === name) last.groups.push(g);
    else sections.push({ name, groups: [g], all: fullSec.get(name) || [g] });
  }
  const pricedInFilter = list.flatMap((g) => g.items).filter(hasPrice).length;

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
          <div className="mb-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span>{list.length} kart · {list.reduce((a, g) => a + g.items.length, 0)} ürün · kart: bir model, renkleri ve boyları · başlık: markanın o türdeki bütün çantaları (krokodil ayrı) · Enter ile kaydedilir</span>
            {col === "Jewellery" && list.some((g) => g.items.some((i) => !hasPrice(i))) ? (
              <button onClick={() => publishOnRequest(list)} disabled={!!busy} className="inline-flex items-center gap-1.5 rounded-full border border-gold px-4 py-2 text-sm text-gold hover:bg-gold/10 disabled:opacity-50">
                {busy === "por" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />} Fiyatsız {list.flatMap((g) => g.items).filter((i) => !hasPrice(i)).length} mücevheri "Price on request" ile yayına al
              </button>
            ) : null}
            {pricedInFilter ? (
              <button onClick={() => publishMany(list, "Bu filtre")} disabled={!!busy} className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-gold px-4 py-2 text-sm font-medium text-black hover:opacity-90 disabled:opacity-50">
                {busy === "pub:Bu filtre" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />} Fiyatı girilen {pricedInFilter} ürünü yayına al
              </button>
            ) : null}
          </div>
          {fullSec.size > 1 ? (
            <details open className="mb-8 rounded-2xl border border-gold/30 bg-gold/5 p-4">
              <summary className="cursor-pointer font-display text-lg text-gold">Hızlı grup fiyatı · {fullSec.size} grup (marka · çanta türü)</summary>
              <p className="mb-3 mt-1 text-xs text-muted-foreground">Bir gruba fiyat yazıp Enter'a bas: o gruptaki bütün fiyatsız ürünlere aynı fiyat girer. Tek tek değiştirmek istersen aşağıdaki kartları kullan.</p>
              <div className="grid grid-cols-1 gap-x-8 lg:grid-cols-2">
                {[...fullSec.entries()].map(([name, gs]) => (
                  <SectionHead key={name} sec={{ name, groups: gs }} busy={busy === "sec:" + gs[0].section} onPrice={(v) => priceSection(gs, v)} />
                ))}
              </div>
            </details>
          ) : null}
          {sections.map((sec) => (
            <div key={sec.name} className="mb-8">
              <SectionHead sec={{ name: sec.name, groups: sec.all }} busy={busy === "sec:" + sec.groups[0].section} onPrice={(v) => priceSection(sec.all, v)} />
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
                {sec.groups.map((g) => (
                  <GroupCard key={g.key} g={g} busy={busy === g.key} onPrice={(v, only) => savePrice(g, v, only)} onPublish={() => publish(g)} />
                ))}
              </div>
            </div>
          ))}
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

/** Heading for one brand + product type: shows how many are still unpriced and prices them in one go. */
function SectionHead({ sec, busy, onPrice }: { sec: { name: string; groups: Group[] }; busy: boolean; onPrice: (v: string) => void }) {
  const items = sec.groups.flatMap((g) => g.items);
  const open = items.filter((i) => !hasPrice(i)).length;
  const [val, setVal] = useState("");
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3 border-b border-gold/20 pb-2">
      <div className="font-display text-xl">{sec.name.split(" · ").slice(1).join(" · ")}</div>
      <div className="text-xs text-muted-foreground">{sec.groups.length} model · {items.length} ürün · {open} fiyatsız</div>
      {open >= 1 ? (
        <form className="ml-auto flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); onPrice(val); }}>
          <span className="text-muted-foreground">$</span>
          <input value={val} onChange={(e) => setVal(e.target.value.replace(/[^\d.,]/g, ""))} inputMode="numeric" placeholder={`${open} fiyatsızın hepsine`}
            className="w-44 border-0 border-b-2 border-dotted border-gold/60 bg-transparent px-1 py-1 outline-none focus:border-gold" />
          <button type="submit" disabled={busy} className="rounded-full border border-gold/50 px-3 py-1.5 text-xs text-gold hover:bg-gold/10 disabled:opacity-50">
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Uygula ↵"}
          </button>
        </form>
      ) : null}
    </div>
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
  // every photo of the shown product (cover first), so you can tell which piece it is
  const pics = [...new Set([cover(big), ...(big.images || [])].filter(Boolean))] as string[];
  const [pic, setPic] = useState(0);
  const [zoom, setZoom] = useState(false);
  useEffect(() => setPic(0), [big.id]);
  const shownPic = pics[pic] || cover(big);

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card/60">
      <div className="flex gap-3 p-3">
        <button type="button" onClick={() => shownPic && setZoom(true)} title="Büyüt" className="h-36 w-36 flex-none overflow-hidden rounded-xl bg-white">
          {shownPic ? <img src={thumb(shownPic, 480)} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" /> : null}
        </button>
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
      {pics.length > 1 ? (
        <div className="flex gap-1.5 overflow-x-auto px-3 pb-3">
          {pics.map((u, i) => (
            <button key={u} type="button" onClick={() => setPic(i)} onDoubleClick={() => { setPic(i); setZoom(true); }} title="Göster · çift tık: büyüt"
              className={`h-14 w-14 flex-none overflow-hidden rounded-md bg-white ring-2 ${i === pic ? "ring-gold" : "ring-transparent"}`}>
              <img src={thumb(u, 120)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      ) : null}
      {zoom && typeof document !== "undefined" ? createPortal(
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-black/85 p-4" onClick={() => setZoom(false)}>
          <img src={shownPic} alt="" className="max-h-[78vh] max-w-[92vw] rounded-xl bg-white object-contain" />
          <div className="flex max-w-[92vw] gap-1.5 overflow-x-auto" onClick={(e) => e.stopPropagation()}>
            {pics.map((u, i) => (
              <button key={u} type="button" onClick={() => setPic(i)} className={`h-16 w-16 flex-none overflow-hidden rounded-md bg-white ring-2 ${i === pic ? "ring-gold" : "ring-transparent"}`}>
                <img src={thumb(u, 120)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
          <div className="text-xs text-white/70">{big.name} · kapatmak için boş yere dokun</div>
        </div>,
        document.body,
      ) : null}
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
        {cover(p) ? <img src={thumb(cover(p), 160)} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" /> : null}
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
        {hasPrice(p) ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <span className="w-3.5" />}
      </form>
    </div>
  );
}
