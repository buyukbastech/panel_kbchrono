import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Sidebar, MobileNav } from "@/components/admin/Sidebar";
import { requireAuth, useInactivityLogout } from "@/lib/auth-guard";
import { uploadProductImage } from "@/lib/storage";
import { createProductServerFn, refreshSite } from "@/lib/products-server";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/import")({
  beforeLoad: requireAuth,
  component: ImportPage,
});

type Item = {
  key: string;
  name: string;
  collection: string;
  sku?: string;
  description?: string;
  status?: string;
  cover: string;
  details: string[];
  /** "cover": replace the cover of the existing product with this SKU (other photos kept) */
  mode?: "cover";
};

const DONE_KEY = "kb_import_done";

function readPack(buf: ArrayBuffer): Record<string, Blob> {
  const dv = new DataView(buf);
  const hl = dv.getUint32(0, true);
  const head: [string, number][] = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buf, 4, hl))
  );
  const out: Record<string, Blob> = {};
  let off = 4 + hl;
  for (const [name, len] of head) {
    const b = new Uint8Array(buf, off, Math.min(len, 12));
    const isWebp = b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57;
    const isJpg = b[0] === 0xff && b[1] === 0xd8;
    const type = isWebp ? "image/webp" : isJpg ? "image/jpeg" : "image/png";
    out[name] = new Blob([buf.slice(off, off + len)], { type });
    off += len;
  }
  return out;
}

function ImportPage() {
  useInactivityLogout();
  const items = useRef<Item[]>([]);
  const covers = useRef<Record<string, Blob>>({});
  const [log, setLog] = useState<string[]>([]);
  const [stats, setStats] = useState({ items: 0, covers: 0, done: 0, failed: 0, running: false });

  const doneSet = () => new Set<string>(JSON.parse(localStorage.getItem(DONE_KEY) || "[]"));
  const markDone = (k: string) => {
    const s = doneSet();
    s.add(k);
    localStorage.setItem(DONE_KEY, JSON.stringify([...s]));
  };
  const addLog = (m: string) => setLog((l) => [m, ...l].slice(0, 200));

  const onFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const f of Array.from(files)) {
      const buf = await f.arrayBuffer();
      if (f.name.endsWith(".json")) {
        const arr: Item[] = JSON.parse(new TextDecoder().decode(buf));
        const known = new Set(items.current.map((i) => i.key));
        for (const it of arr) if (!known.has(it.key)) items.current.push(it);
      } else {
        Object.assign(covers.current, readPack(buf));
      }
    }
    const s = {
      items: items.current.length,
      covers: Object.keys(covers.current).length,
      done: doneSet().size,
    };
    setStats((p) => ({ ...p, ...s }));
    (window as any).__kbImport = { ...(window as any).__kbImport, ...s };
  };

  const fetchFile = async (url: string, name: string): Promise<File> => {
    if (url.startsWith("pack:")) {
      const b = covers.current[url.slice(5)];
      if (!b) throw new Error("paket görseli yok: " + url);
      return new File([b], name, { type: b.type || "image/jpeg" });
    }
    let last: any;
    for (let t = 0; t < 3; t++) {
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error("HTTP " + r.status);
        const b = await r.blob();
        return new File([b], name, { type: b.type || "image/jpeg" });
      } catch (e) {
        last = e;
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
    throw last;
  };

  const replaceCover = async (it: Item, cov: Blob) => {
    if (!it.sku) throw new Error("SKU yok");
    const { data: rows, error } = await supabase.from("products").select("id, images").eq("sku", it.sku).neq("status", "arsiv");
    if (error) throw error;
    if (!rows || rows.length !== 1) throw new Error(`SKU ${it.sku}: ${rows?.length || 0} ürün bulundu`);
    const ext = cov.type === "image/webp" ? "webp" : cov.type === "image/jpeg" ? "jpg" : "png";
    const url = await uploadProductImage(new File([cov], `cover.${ext}`, { type: cov.type }));
    const old: string[] = (rows[0].images as string[]) || [];
    const images = [url, ...old.slice(1)];
    const patch: Record<string, any> = { image: url, images, updated_at: new Date().toISOString() };
    if (it.status) patch.status = it.status;
    const { error: e2 } = await supabase.from("products").update(patch).eq("id", rows[0].id);
    if (e2) throw e2;
  };

  const runOne = async (it: Item) => {
    const cov = covers.current[it.cover];
    if (!cov) throw new Error("kapak yok");
    if (it.mode === "cover") return replaceCover(it, cov);
    const urls: string[] = [];
    const ext = cov.type === "image/webp" ? "webp" : cov.type === "image/jpeg" ? "jpg" : "png";
    urls.push(await uploadProductImage(new File([cov], `cover.${ext}`, { type: cov.type })));
    const det = await Promise.all(
      it.details.map(async (u, i) => uploadProductImage(await fetchFile(u, `d${i + 1}.jpg`)))
    );
    urls.push(...det);
    const res = await createProductServerFn({
      data: {
        name: it.name,
        collection: it.collection,
        description: it.description || "",
        price: "",
        sku: it.sku || "",
        images: urls.slice(0, 100),
        status: it.status || "taslak",
      },
    });
    if (!res.success) throw new Error((res as any).error || "kayıt hatası");
  };

  const start = async () => {
    if (stats.running) return;
    setStats((p) => ({ ...p, running: true }));
    const done = doneSet();
    const queue = items.current.filter((i) => !done.has(i.key) && covers.current[i.cover]);
    let ok = done.size;
    let failed = 0;
    const g = ((window as any).__kbImport = { ...(window as any).__kbImport, running: true, failedKeys: [] as string[] });
    let idx = 0;
    await Promise.all(
      Array.from({ length: 6 }, async () => {
        while (idx < queue.length) {
          const it = queue[idx++];
          try {
            await runOne(it);
            markDone(it.key);
            ok++;
          } catch (e: any) {
            failed++;
            g.failedKeys.push(it.key);
            addLog(`HATA ${it.key}: ${e?.message || e}`);
          }
          g.done = ok;
          g.failed = failed;
          setStats((p) => ({ ...p, done: ok, failed }));
        }
      })
    );
    refreshSite();
    g.running = false;
    g.finished = true;
    setStats((p) => ({ ...p, running: false }));
    addLog("Bitti");
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <Sidebar />
      <main className="flex-1 p-6 lg:p-10 space-y-6">
        <MobileNav />
        <h1 className="text-2xl font-semibold">Toplu Paket Yükleme</h1>
        <p className="text-sm text-muted-foreground">
          Ürün listesi (.json) ve kapak paketlerini (.bin) seçin, sonra Başlat'a basın. Ürünler taslak olarak eklenir.
        </p>
        <input
          id="kb-import-files"
          aria-label="Paket dosyaları"
          type="file"
          multiple
          onChange={(e) => onFiles(e.target.files)}
        />
        <div className="text-sm">
          Ürün: {stats.items} · Kapak: {stats.covers} · Yüklenen: {stats.done} · Hata: {stats.failed}
        </div>
        <button
          id="kb-import-start"
          className="px-4 py-2 rounded bg-primary text-primary-foreground disabled:opacity-50"
          disabled={stats.running}
          onClick={start}
        >
          {stats.running ? "Yükleniyor…" : "Başlat"}
        </button>
        <pre className="text-xs whitespace-pre-wrap max-h-96 overflow-auto">{log.join("\n")}</pre>
      </main>
    </div>
  );
}
