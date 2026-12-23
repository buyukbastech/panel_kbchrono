import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ClipboardCheck, Edit2, Loader2, ScanSearch, X } from "lucide-react";
import { toast } from "sonner";
import { PageShell } from "@/components/admin/PageShell";
import { ProductForm } from "@/components/admin/ProductForm";
import { fetchAllProducts } from "@/lib/products-server";
import { requireAuth, useInactivityLogout } from "@/lib/auth-guard";
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogClose } from "@/components/ui/dialog";

export const Route = createFileRoute("/checks")({
  beforeLoad: requireAuth,
  component: ChecksPage,
});

const PLACEHOLDER = /unsplash\.com/;
const norm = (s: string) => (s || "").toLowerCase().replace(/\s+/g, " ").trim();

type Check = { key: string; title: string; hint: string; tone: "red" | "amber"; items: any[] };

/** Looks at the cover's outer frame: a clean cover sits on a plain white/very light background. */
function coverLooksDirty(url: string): Promise<boolean | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const S = 64, c = document.createElement("canvas");
        c.width = S; c.height = S;
        const g = c.getContext("2d")!;
        g.fillStyle = "#fff"; g.fillRect(0, 0, S, S);
        g.drawImage(img, 0, 0, S, S);
        const d = g.getImageData(0, 0, S, S).data;
        let dark = 0, n = 0;
        for (let i = 0; i < S; i++) for (const [x, y] of [[i, 0], [i, 1], [i, S - 1], [i, S - 2], [0, i], [1, i], [S - 1, i], [S - 2, i]]) {
          const k = (y * S + x) * 4; n++;
          if (Math.min(d[k], d[k + 1], d[k + 2]) < 205) dark++;
        }
        resolve(dark / n > 0.12);
      } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function ChecksPage() {
  useInactivityLogout();
  const [all, setAll] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<any>(null);
  const [scan, setScan] = useState<{ running: boolean; done: number; total: number; dirty: any[] }>({ running: false, done: 0, total: 0, dirty: [] });

  const load = async () => {
    try { setAll((await fetchAllProducts()).filter((p: any) => p.status !== "arsiv")); }
    catch (e: any) { toast.error("Ürünler yüklenemedi: " + e.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const checks: Check[] = useMemo(() => {
    const byName = new Map<string, any[]>();
    // same name, price, colour and number of photos = very likely uploaded twice
    for (const p of all) {
      const k = [norm(p.name), String(p.price || ""), norm(p.translations?.metadata?.color || ""), Array.isArray(p.images) ? p.images.length : 0].join("|");
      byName.set(k, [...(byName.get(k) || []), p]);
    }
    const dup = [...byName.values()].filter((g) => g.length > 1).flat();
    const imgs = (p: any) => (Array.isArray(p.images) ? p.images.length : 0);
    return [
      { key: "nocover", title: "Kapak fotoğrafı yok", hint: "Kapak boş ya da hazır yer tutucu görsel", tone: "red", items: all.filter((p) => !p.image || PLACEHOLDER.test(p.image)) },
      { key: "dirty", title: "Kapak zemini temiz değil", hint: "Kenarlarda gri kutu, gölge ya da bozuk kesim (taramadan sonra dolar)", tone: "red", items: scan.dirty },
      { key: "dup", title: "Muhtemelen iki kez yüklenmiş", hint: "Adı, fiyatı, rengi ve fotoğraf sayısı aynı olan ilanlar", tone: "red", items: dup },
      { key: "fewphotos", title: "Detay fotoğrafı 3'ten az", hint: "Kapak + en az 3 detay fotoğrafı olmalı", tone: "amber", items: all.filter((p) => imgs(p) < 4) },
      { key: "noprice", title: "Fiyatı yok", hint: "Sitede “Price on request” görünür", tone: "amber", items: all.filter((p) => !String(p.price || "").replace(/[^0-9]/g, "")) },
      { key: "draft", title: "Taslakta bekleyen", hint: "Henüz yayına alınmamış ilanlar", tone: "amber", items: all.filter((p) => p.status === "taslak") },
    ];
  }, [all, scan.dirty]);

  const runScan = async () => {
    const list = all.filter((p) => p.image && !PLACEHOLDER.test(p.image));
    setScan({ running: true, done: 0, total: list.length, dirty: [] });
    const dirty: any[] = [];
    let done = 0;
    const worker = async (queue: any[]) => {
      for (const p of queue) {
        if (await coverLooksDirty(p.image)) dirty.push(p);
        done++;
        if (done % 20 === 0) setScan((s) => ({ ...s, done, dirty: [...dirty] }));
      }
    };
    const lanes = Array.from({ length: 8 }, (_, i) => list.filter((_, j) => j % 8 === i));
    await Promise.all(lanes.map(worker));
    setScan({ running: false, done, total: list.length, dirty: [...dirty] });
    setOpen("dirty");
    toast.success(`Tarama bitti: ${dirty.length} kapak kontrol edilmeli.`);
  };

  return (
    <PageShell
      icon={<ClipboardCheck className="h-6 w-6 text-gold" strokeWidth={1.75} />}
      title="Kontrol Listesi"
      subtitle="Düzeltilmesi gereken ilanlar tek yerde. Bir satıra dokunun, ürün açılsın."
      actions={
        <button
          type="button"
          onClick={runScan}
          disabled={scan.running || loading}
          className="inline-flex items-center gap-2 rounded-xl border border-gold/40 bg-gold/10 px-4 py-2.5 text-sm font-medium text-gold hover:bg-gold/20 disabled:opacity-60"
        >
          {scan.running ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanSearch className="h-4 w-4" />}
          {scan.running ? `Kapaklar taranıyor… ${scan.done}/${scan.total}` : "Kapakları tara"}
        </button>
      }
    >
      {loading ? (
        <div className="flex items-center gap-3 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin text-gold" /> Ürünler yükleniyor…</div>
      ) : (
        <div className="space-y-3">
          {checks.map((c) => (
            <div key={c.key} className="rounded-2xl border border-border bg-surface/40 overflow-hidden">
              <button type="button" onClick={() => setOpen(open === c.key ? null : c.key)} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-surface/60">
                <div>
                  <div className="text-[15px] font-semibold">{c.title}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{c.hint}</div>
                </div>
                <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${c.items.length === 0 ? "bg-emerald-500/10 text-emerald-400" : c.tone === "red" ? "bg-rose-500/15 text-rose-300" : "bg-amber-500/15 text-amber-300"}`}>
                  {c.key === "dirty" && !scan.total ? "taranmadı" : c.items.length === 0 ? "✓ temiz" : `${c.items.length} ürün ›`}
                </span>
              </button>
              {open === c.key && c.items.length ? (
                <div className="grid grid-cols-1 gap-2 border-t border-border/40 p-3 sm:grid-cols-2 lg:grid-cols-3">
                  {c.items.slice(0, 300).map((p) => (
                    <button key={c.key + p.id} type="button" onClick={() => setEditing(p)} className="flex items-center gap-3 rounded-xl border border-border/50 bg-background/40 p-2 text-left hover:border-gold/40">
                      <div className="h-14 w-14 shrink-0 rounded-lg bg-white p-1"><img src={p.image} alt="" className="h-full w-full object-contain" /></div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-medium">{p.name}</div>
                        <div className="text-[11px] text-muted-foreground">{p.collection} · {Array.isArray(p.images) ? p.images.length : 0} foto · {p.price ? `$ ${p.price}` : "fiyat yok"}</div>
                      </div>
                      <Edit2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-4xl p-0 bg-transparent border-none shadow-none focus:outline-none [&>button:last-child]:hidden">
          <div className="w-full max-h-[90vh] overflow-y-auto rounded-3xl glass-strong border border-border/40 custom-scrollbar">
            <div className="sticky top-0 z-20 flex items-center justify-between border-b border-border/40 bg-surface/80 p-4 sm:p-6 backdrop-blur-xl">
              <div>
                <DialogTitle className="font-display text-xl sm:text-2xl font-semibold">Ürünü Düzenle</DialogTitle>
                <DialogDescription className="mt-1 text-[13px] text-muted-foreground">{editing?.name}</DialogDescription>
              </div>
              <DialogClose className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/20 bg-gold/10 text-gold hover:bg-gold hover:text-primary-foreground">
                <X className="h-5 w-5" strokeWidth={2.5} />
              </DialogClose>
            </div>
            <div className="p-4 sm:p-8">
              {editing ? (
                <ProductForm key={editing.id} initialData={editing} onSuccess={() => { setEditing(null); load(); }} />
              ) : null}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
