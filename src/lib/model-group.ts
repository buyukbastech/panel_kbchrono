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
];
const EXOTIC = /\b(croc\w*|alligator|niloticus|porosus|ostrich|lizard|python|shiny croc|exotic|himalaya)\b/i;
const SIZE = /\b(nano|mini|micro|small|medium|large|xl|xs|pm|mm|gm|baby|jumbo|maxi|teen|\d{2}(?:\s?cm)?)\b/i;
const colourRe = new RegExp(`\\b(${COLOURS.join("|")})\\b`, "i");

const MATERIALS = new Set([
  "leather","calfskin","lambskin","goatskin","suede","canvas","goyardine","monogram","damier","ebene","azur","togo","epsom","clemence",
  "swift","caviar","grained","smooth","matte","shiny","quilted","woven","raffia","denim","nylon","patent","satin","velvet","tweed","wool",
  "cashmere","cotton","silk","jacquard","embossed","box","chevre","evercolor","barenia","tadelakt","novillo","sombrero","toile","h","fabric",
  "metallic","mirror","glitter","crystal","sequin","pebbled","textured","lacquered","coated","grosgrain","mesh","knit","jersey","linen","nappa","napa","intrecciato","padded","shearling","terry","crinkled","lacquer","nubuck","perforated","studded","croc-embossed","croc-effect",
]);
const JOIN = new Set(["and", "&", "with", "-", "/", "·", ","]);

/**
 * Same model = same name once colours, leather types and hardware are taken out.
 * Anything else that differs (size, shape, "Backpack", "Trunk", a number) makes it a different model.
 */
export function modelGroupKey(name: string, collection = ""): { key: string; title: string; variant: string } {
  const raw = (name || "").replace(/\s+/g, " ").trim();
  const rawEx = raw.replace(/croc[- ](embossed|effect)/gi, "embossed");
  if (/personali|strap|volume/i.test(collection)) return { key: `${collection}::${raw.toLowerCase()}`, title: raw, variant: "" };
  const exotic = EXOTIC.test(rawEx) ? (rawEx.match(EXOTIC)![0].toLowerCase().startsWith("himalaya") ? "Himalaya" : "Exotic") : "";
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
    else if (MATERIALS.has(lw) || (EXOTIC.test(lw) && !/croc-(embossed|effect)/.test(lw))) { out.push(w); cut = cutMode; }
    else if (cut && !SIZE.test(lw)) out.push(w);
    else if (JOIN.has(lw)) continue;
    else keep.push(w);
  }
  const title = keep.join(" ") + (exotic ? ` · ${exotic}` : "");
  // the colour / leather / hardware part, as written in the name ("Black Togo Leather Gold Hardware")
  const kept = new Set(keep.map((w) => w.toLowerCase()));
  const variant = raw.split(" ").filter((w) => !kept.has(w.toLowerCase())).join(" ").trim() || raw;
  return { key: `${collection}::${title.toLowerCase()}`, title, variant };
}
