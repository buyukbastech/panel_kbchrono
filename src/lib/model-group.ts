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
  "bambou","bamboo","malachite","celeste","glycine","jaune","poussin","capucine","feu","cuivre","sesame","gold-tone","silver-tone","palladium",
];
const EXOTIC = /\b(croc\w*|alligator|niloticus|porosus|ostrich|lizard|python|shiny croc|exotic|himalaya)\b/i;
const SIZE = /\b(nano|mini|micro|small|medium|large|xl|xs|pm|mm|gm|baby|jumbo|maxi|teen|\d{2}(?:\s?cm)?)\b/i;
const colourRe = new RegExp(`\\b(${COLOURS.join("|")})\\b`, "i");

export function modelGroupKey(name: string, collection = ""): { key: string; title: string } {
  // straps & rings fit one exact watch each: never grouped
  if (/personali|strap|volume/i.test(collection)) return { key: `${collection}::${(name || "").toLowerCase()}`, title: name };
  let n = (name || "").replace(/\s+/g, " ").trim();
  const exotic = EXOTIC.test(n) ? (n.match(EXOTIC)![0].toLowerCase().startsWith("himalaya") ? "himalaya" : "exotic") : "";
  n = n.replace(/\b(gold|silver|rose gold|palladium|ruthenium|light gold|aged silver|gunmetal)[- ]?(tone)?\s+hardware\b/gi, "").replace(/\b(ghw|phw|shw|rghw)\b/gi, "");
  const words = n.split(" ");
  // cut at the first colour word (model + size stay); no colour word: cut after the last size word
  let cut = words.length;
  const colourAt = words.findIndex((w, i) => i > 1 && colourRe.test(w) && !/^des$/i.test(words[i + 1] || ""));
  let sizeAt = -1;
  words.forEach((w, i) => { if (i > 0 && SIZE.test(w)) sizeAt = i; });
  if (colourAt > 1) cut = colourAt;
  else if (sizeAt > 0) cut = sizeAt + 1;
  const base = words.slice(0, Math.max(2, cut)).join(" ").replace(/[\s,·-]+$/, "");
  const title = base + (exotic ? ` · ${exotic === "himalaya" ? "Himalaya" : "Exotic"}` : "");
  return { key: `${collection}::${title.toLowerCase()}`, title };
}
