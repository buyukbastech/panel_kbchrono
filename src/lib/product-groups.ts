// Product groups for the panel's product list (by collection), and brand from the product name.
export type Group = { key: string; label: string; match: (c: string) => boolean };

const WATCH = ["rolex", "audemars piguet", "richard mille", "patek philippe", "iwc", "cartier", "f.p journe", "vacheron constantin", "hublot", "omega", "jacob & co"];

export const GROUPS: Group[] = [
  { key: "saat", label: "Saatler", match: (c) => WATCH.includes(c) },
  { key: "canta", label: "Çantalar", match: (c) => c === "rare bags" || c === "bags" },
  { key: "limited", label: "Limited Edition", match: (c) => c.startsWith("limited edition") },
  { key: "cuzdan", label: "Cüzdan & Kartlık", match: (c) => c === "wallets & card holders" },
  { key: "mucevher", label: "Mücevher", match: (c) => c === "jewellery" || c === "jewelry" },
  { key: "giyim", label: "Giyim & Ayakkabı", match: (c) => c === "old money" || c === "clothing & shoes" },
  { key: "gozluk", label: "Gözlük", match: (c) => c === "sunglasses" },
  { key: "kemer", label: "Kemer", match: (c) => c === "belts" },
  { key: "charm", label: "Çanta Charm", match: (c) => c === "bag charms" },
  { key: "kisisel", label: "Kişiselleştirme", match: (c) => c === "personalization" },
];

export const groupOf = (p: any): string => {
  const c = String(p.collection || "").trim().toLowerCase();
  // Like the website: no collection, or a watch brand not in the list, counts as a watch
  return GROUPS.find((g) => g.match(c))?.key || "saat";
};

const MULTI = [
  "Louis Vuitton", "Van Cleef & Arpels", "Van Cleef", "Audemars Piguet", "Richard Mille", "Patek Philippe", "Bottega Veneta",
  "Loro Piana", "Saint Laurent", "Christian Louboutin", "Christian Dior", "Brunello Cucinelli", "Tom Ford", "Dolce & Gabbana",
  "Vacheron Constantin", "F.P Journe", "Jacob & Co", "The Row", "Miu Miu", "Alexander McQueen",
];
export const brandOf = (name: string): string => {
  const n = String(name || "").trim();
  const m = MULTI.find((b) => n.toLowerCase().startsWith(b.toLowerCase()));
  if (m) return m === "Van Cleef" ? "Van Cleef & Arpels" : m;
  const w = n.split(/\s+/)[0] || "";
  return w.replace(/^Hermes$/i, "Hermès");
};
