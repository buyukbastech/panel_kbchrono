/**
 * Groups listings of the same model so they can be priced once: colours, leathers of the same class
 * and hardware variants go together; size and exotic skins stay apart (they change the price).
 */
const COLOURS = [
  "black","noir","white","blanc","beige","brown","tan","gold","etoupe","etain","craie","gris","grey","gray","blue","bleu","navy","red","rouge",
  "pink","rose","green","vert","yellow","jaune","orange","purple","violet","burgundy","bordeaux","khaki","taupe","ivory","cream","nude","camel",
  "cognac","chocolate","coffee","sand","mint","olive","silver","bronze","multicolor","multicolour","caramel","biscuit","nata","trench","chai",
  "etoupe","fauve","natural","naturel","ecru","fuchsia","lilac","lavender","coral","turquoise","teal","emerald","jade","ruby","sapphire",
  "anthracite","charcoal","graphite","slate","stone","pearl","perle","champagne","cherry","wine","plum","mauve","peach","apricot","lemon",
  "mustard","ochre","rust","brick","denim","indigo","azure","sky","ice","light","dark","deep","pale","off","tiffany","dove","mocha",
  "espresso","cinnamon","hazel","walnut","honey","butter","vanilla","milk","snow","jet","ebony","matte","shiny","metallic","tricolor",
  "brownie","fog","cloud","ash","smoke","sage","forest","army","bottle","cobalt","powder","blush","nougat","toffee","latte","bluejean",
  "bambou","bamboo","pistachio","kiwi","lime","off-white","rosso","bianco","nero","malachite","celeste","glycine","jaune","poussin","capucine","feu","cuivre","sesame","gold-tone","silver-tone","palladium",
  // Hermès colour names
  "kaki","beton","electrique","anemone","argent","or","alezan","colvert","raisin","saphir","marron","fonce","vanille","ambre","aubergine",
  "havane","chocolat","parchemin","zellige","royal","criquet","menthe","marine","sylvestre","cypres","nuit","cyclamen","framboise","sakura","biscuit",
  // more colour words used in Bottega Veneta / Miu Miu / Loro Piana names
  "aqua","chalk","magenta","bright","steel","chrome","cornflower","grass","pure","seafoam","midnight","rosewood","blonde","oat","greige","oatmeal","rust",
];
const EXOTIC = /\b(croc(?!het)\w*|alligator|niloticus|porosus|ostrich|lizard|python|shiny croc|exotic|himalaya)\b/i;
const FABRIC = /\b(toile|canvas|suede|tweed|shearling|denim|velvet|raffia|satin|wool|cotton|metallic|patent|crochet|straw|nylon|sequin|crystal|glitter|leopard|polka)\b/i;
const SIZE = /\b(nano|mini|micro|small|medium|large|xl|xs|pm|mm|gm|baby|jumbo|maxi|teen|\d{2}(?:\s?cm)?)\b/i;
const colourRe = new RegExp(`\\b(${COLOURS.join("|")})\\b`, "i");

const MATERIALS = new Set([
  "leather","calfskin","lambskin","goatskin","suede","canvas","goyardine","monogram","damier","ebene","azur","togo","epsom","clemence",
  "swift","caviar","grained","smooth","matte","shiny","quilted","woven","raffia","denim","nylon","patent","satin","velvet","tweed","wool",
  "cashmere","cotton","silk","jacquard","embossed","box","chevre","evercolor","barenia","tadelakt","novillo","sombrero","toile","fabric",
  "metallic","mirror","glitter","crystal","sequin","pebbled","textured","lacquered","coated","grosgrain","mesh","knit","jersey","linen","nappa","napa","intrecciato","padded","shearling","terry","crinkled","lacquer","nubuck","perforated","studded","croc-embossed","croc-effect","calf",
]);
/** Material words that, before the colour, name a different model rather than a leather of the same one. */
const MODEL_MATERIALS = new Set(["studded","knit","padded","woven","crinkled","perforated","terry","mesh","jersey","linen"]);
const JOIN = new Set(["and", "&", "with", "-", "/", "·", ","]);

/** Brand words: they never make two listings the same model on their own. */
const BRANDS = new Set([
  "chanel","hermès","hermes","louis","vuitton","lv","goyard","dior","christian","bottega","veneta","loewe","prada","celine","céline","gucci",
  "miu","saint","laurent","ysl","fendi","balenciaga","loro","piana","cartier","van","cleef","arpels","bvlgari","bulgari","tiffany","co.","fred",
  "buccellati","boucheron","qeelin","harry","winston","chrome","hearts","valentino","givenchy","burberry","zegna","rolex","patek","philippe",
  "audemars","piguet","richard","mille","de","d'","delvaux","moynat","versace","balmain","chloé","chloe","&",
]);
/**
 * Product-type words. A name made only of brand + these ("Louis Vuitton Vertical Wallet Ivory", "Bag Charm Beige",
 * "Chanel Top Handle Flap Bag Green Crocodile") says nothing about the model, so it is never grouped with anything.
 */
const GENERIC = new Set([
  "bag","bags","handbag","purse","wallet","wallets","long","vertical","compact","card","cardholder","holder","key","ring","strap","charm",
  "flap","shoulder","top","handle","hobo","tote","bucket","drawstring","pouch","satchel","clutch","crossbody","chain","cc","shopping",
  "two-tone","briefcase","box","frame","east","west","minaudière","minaudiere","case","coin","zip","zippy","around","belt","bag.","pochette",
]);

/**
 * Same model = same name once colours, leather types and hardware are taken out.
 * Anything else that differs (size, shape, "Backpack", "Trunk", a number) makes it a different model.
 */
export function modelGroupKey(name: string, collection = "", id = ""): { key: string; title: string; variant: string } {
  // the "· KB-CB14" stock code is not part of the model name
  const raw = (name || "").replace(/\s*·?\s*\bKB-[A-Z0-9-]+\s*$/i, "").replace(/\s+/g, " ").trim();
  const rawEx = raw.replace(/croc[- ](embossed|effect)/gi, "embossed");
  // personalised pieces are one-offs: never grouped
  if (/personali|strap|volume/i.test(collection)) return { key: `${collection}::solo::${id || raw.toLowerCase()}`, title: raw, variant: "" };
  // clothing: only the same garment in another colour shares a card — the colour is the last words of the name
  if (/clothing/i.test(collection)) {
    const ws = raw.split(" ");
    let i = ws.length;
    while (i > 1) {
      const lw = ws[i - 1].toLowerCase();
      if ((colourRe.test(lw) && COLOURS.includes(lw)) || lw === "and" || lw === "ivory" || lw === "ecru" || lw === "camel" || lw === "mint" || lw === "navy" || lw === "burgundy") i--;
      else break;
    }
    const title = ws.slice(0, i).join(" ");
    return { key: `${collection}::cl::${title.toLowerCase()}`, title, variant: ws.slice(i).join(" ") || raw };
  }
  // exotic skins and non-leather materials change the price, so each one is its own card
  const ex = (rawEx.match(EXOTIC)?.[0] || "").toLowerCase();
  const exotic = !ex ? "" : ex.startsWith("himalaya") ? "Himalaya" : /croc|alligator|niloticus|porosus/.test(ex) ? "Crocodile"
    : /lizard/.test(ex) ? "Lizard" : /python/.test(ex) ? "Python" : /ostrich/.test(ex) ? "Ostrich" : "Exotic";
  const fabric = [...new Set((raw.match(new RegExp(FABRIC.source, "gi")) || []).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()))].join(" ");
  const noHw = raw
    .replace(/\b(gold|silver|rose gold|palladium|ruthenium|light gold|aged silver|gunmetal|black)[- ]?(tone)?\s+hardware\b/gi, " ")
    .replace(/\b(ghw|phw|shw|rghw)\b/gi, " ");
  const keep: string[] = [];
  const out: string[] = [];
  const cutMode = /rare bags|old money|belts|sunglasses|clothing|accessories/i.test(collection);
  let cut = false; // once the colour / leather part starts, the rest of the name is the variant (charms, knots, studs…)
  for (const w of noHw.split(" ").filter(Boolean)) {
    const lw = w.toLowerCase().replace(/[(),]/g, "");
    if (colourRe.test(lw) && COLOURS.includes(lw)) { out.push(w); cut = cutMode; }
    // a leather / material word is part of the variant, but it does not end the model name on its own:
    // "Intrecciato Belt Bag Black", "Arcadie Leather Bag Red" — the model words after it still count
    else if (!cut && MODEL_MATERIALS.has(lw)) keep.push(w); // "Studded Bowling Bag", "Knit Hobo Bag" are other models
    else if (MATERIALS.has(lw) || (EXOTIC.test(lw) && !/croc-(embossed|effect)/.test(lw))) { out.push(w); }
    else if (cut && !SIZE.test(lw)) out.push(w);
    else if (JOIN.has(lw)) continue;
    else keep.push(w);
  }
  // no real model word left (only brand / product type / size) → this listing stands alone
  const modelWords = keep.filter((w) => {
    const lw = w.toLowerCase().replace(/[(),:]/g, "");
    return lw && !BRANDS.has(lw) && !GENERIC.has(lw) && !(SIZE.test(lw) && !/^\d+$/.test(lw));
  });
  if (!modelWords.length) {
    // wallets, card holders and belts are named "<brand> <type> <colour>": the colours of one type are one card
    if (/wallet|card holder|belt/i.test(collection) || (/rare bags/i.test(collection) && keep.length >= 3)) {
      const t = keep.filter((w) => !FABRIC.test(w)).join(" ");
      const tg = [exotic, fabric].filter(Boolean).join(" · ");
      const title = t + (tg ? ` · ${tg}` : "");
      const kept = new Set(keep.map((w) => w.toLowerCase()));
      const variant = raw.split(" ").filter((w) => !kept.has(w.toLowerCase())).join(" ").trim() || raw;
      return { key: `${collection}::type::${title.toLowerCase()}`, title, variant };
    }
    return { key: `${collection}::solo::${id || raw.toLowerCase()}`, title: raw, variant: "" };
  }
  const tag = [exotic, fabric].filter(Boolean).join(" · ");
  const title = keep.filter((w) => !FABRIC.test(w)).join(" ") + (tag ? ` · ${tag}` : "");
  // the colour / leather / hardware part, as written in the name ("Black Togo Leather Gold Hardware")
  const kept = new Set(keep.map((w) => w.toLowerCase()));
  const variant = raw.split(" ").filter((w) => !kept.has(w.toLowerCase())).join(" ").trim() || raw;
  return { key: `${collection}::${title.toLowerCase()}`, title, variant };
}

/**
 * Product type within a brand ("Louis Vuitton Card Holder", "Goyard Vertical Wallet", "Bag Charm"): the name up to its
 * first colour / material word. Used only to put listings under a shared heading on the pricing screen — every
 * listing keeps its own card and its own price.
 */
export function typeSection(name: string): string {
  const raw = (name || "").replace(/\s*·?\s*\bKB-[A-Z0-9-]+\s*$/i, "").replace(/\s+/g, " ").trim();
  const out: string[] = [];
  for (const w of raw.split(" ")) {
    const lw = w.toLowerCase().replace(/[(),]/g, "");
    if ((colourRe.test(lw) && COLOURS.includes(lw)) || MATERIALS.has(lw) || EXOTIC.test(lw) || FABRIC.test(lw)) break;
    out.push(w);
  }
  return out.join(" ") || raw;
}
