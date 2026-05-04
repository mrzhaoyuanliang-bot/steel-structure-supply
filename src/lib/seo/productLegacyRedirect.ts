import { prisma } from "@/lib/prisma";
import { buildProductSpecSeoSlug, getProductSpecSeoEntry } from "@/lib/seo/productSpecSeo";

type LegacyProductTarget = {
  productType: string;
  phrase: string;
};

type ProductRedirectTarget = {
  id: number;
  name: string;
  slug: string | null;
  category: string | null;
  productType: string | null;
  spec: string | null;
  main_image: string | null;
  updatedAt: Date | null;
  material: string | null;
};

const LEGACY_PRODUCT_TARGETS: LegacyProductTarget[] = [
  { productType: "strip_galvanized", phrase: "galvanized-steel-strip" },
  { productType: "strip_hot", phrase: "hot-rolled-steel-strip" },
  { productType: "coil_galvanized", phrase: "galvanized-steel-coil" },
  { productType: "coil_color", phrase: "color-coated-steel-coil" },
  { productType: "galvanized_square_rect_pipe", phrase: "galvanized-square-rect-pipe" },
  { productType: "galvanized_square_rect_pipe", phrase: "galvanized-square-pipe" },
  { productType: "galvanized_square_rect_pipe", phrase: "galvanized-rectangular-pipe" },
  { productType: "strip_galvanized_square_rect_pipe", phrase: "galvanized-strip-square-rect-pipe" },
  { productType: "strip_galvanized_square_rect_pipe", phrase: "galvanized-strip-square-pipe" },
  { productType: "strip_galvanized_square_rect_pipe", phrase: "galvanized-strip-rectangular-pipe" },
  { productType: "square_rect_pipe", phrase: "square-rect-pipe" },
  { productType: "square_rect_pipe", phrase: "square-pipe" },
  { productType: "square_rect_pipe", phrase: "rectangular-pipe" },
  { productType: "zam_square_rect_pipe", phrase: "zam-square-rect-pipe" },
  { productType: "zam_square_rect_pipe", phrase: "zam-square-pipe" },
  { productType: "zam_square_rect_pipe", phrase: "zam-rectangular-pipe" },
  { productType: "pipe_black", phrase: "welded-pipe" },
  { productType: "pipe_black", phrase: "black-pipe" },
  { productType: "pipe_gi", phrase: "galvanized-pipe" },
  { productType: "pipe_gi", phrase: "galvanized-round-pipe" },
  { productType: "strip_galvanized_round_pipe", phrase: "galvanized-strip-round-pipe" },
  { productType: "strip_galvanized_round_pipe", phrase: "galvanized-strip-pipe" },
  { productType: "zam_round_pipe", phrase: "zam-round-pipe" },
  { productType: "spiral_weld_pipe", phrase: "spiral-weld-pipe" },
  { productType: "spiral_weld_pipe", phrase: "spiral-pipe" },
  { productType: "h_steel", phrase: "h-steel" },
  { productType: "h_steel", phrase: "h-beam" },
  { productType: "i_beam_gi", phrase: "galvanized-i-beam" },
  { productType: "i_beam", phrase: "i-beam" },
  { productType: "u_steel_gi", phrase: "galvanized-channel-steel" },
  { productType: "u_steel_gi", phrase: "galvanized-u-steel" },
  { productType: "u_steel", phrase: "channel-steel" },
  { productType: "u_steel", phrase: "u-steel" },
  { productType: "angle_steel_gi", phrase: "galvanized-angle-steel" },
  { productType: "angle_steel_gi", phrase: "galvanized-angle-bar" },
  { productType: "angle_steel", phrase: "angle-steel" },
  { productType: "angle_steel", phrase: "angle-bar" },
  { productType: "flat_hot_steel", phrase: "hot-rolled-flat-bar" },
  { productType: "flat_gi_steel", phrase: "galvanized-flat-bar" },
  { productType: "flat_bar", phrase: "flat-bar" },
  { productType: "round_gi_steel", phrase: "galvanized-round-bar" },
  { productType: "round_steel", phrase: "round-bar" },
  { productType: "c_steel", phrase: "c-steel" },
  { productType: "z_steel", phrase: "z-steel" },
];

function cleanSlug(value: string) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, "");
}

function detectMaterial(slug: string) {
  const match = slug.match(/\b(q195|q235|q355|q345|dx51d|sgcc)\b/i);
  return match?.[1] ? match[1].toUpperCase() : "";
}

function getLegacyTarget(slug: string) {
  return LEGACY_PRODUCT_TARGETS.find((target) => slug.includes(target.phrase)) || null;
}

function extractSpecSlug(slug: string, target: LegacyProductTarget) {
  const phraseIndex = slug.indexOf(target.phrase);
  if (phraseIndex < 0) return "";

  const tail = slug.slice(phraseIndex + target.phrase.length).replace(/^-+/, "");
  if (!tail || !/\d/.test(tail)) return "";

  return buildProductSpecSeoSlug(tail.replace(/-(\d)$/g, ".$1"));
}

function sameMaterial(product: ProductRedirectTarget, material: string) {
  if (!material) return false;
  const haystack =
    `${product.material || ""} ${product.name || ""} ${product.slug || ""}`.toUpperCase();
  return haystack.includes(material);
}

function chooseProduct(products: ProductRedirectTarget[], material: string) {
  if (products.length === 0) return null;
  const materialMatch = products.find((product) => sameMaterial(product, material));
  if (materialMatch) return materialMatch;
  return products[0] || null;
}

export async function getLegacyProductRedirectPath(requestedSlug: string) {
  const slug = cleanSlug(requestedSlug);
  if (!slug) return null;

  const target = getLegacyTarget(slug);
  if (!target) return null;

  const products = await prisma.product.findMany({
    where: { productType: target.productType },
    select: {
      id: true,
      name: true,
      slug: true,
      category: true,
      productType: true,
      spec: true,
      main_image: true,
      updatedAt: true,
      material: true,
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: 20,
  });

  const product = chooseProduct(products, detectMaterial(slug));
  if (!product) return null;

  const productSlug = product.slug || `p-${product.id}`;
  const specSlug = extractSpecSlug(slug, target);
  if (!specSlug) return `/products/${productSlug}`;

  const specEntry = await getProductSpecSeoEntry(product, specSlug);
  if (!specEntry) return `/products/${productSlug}`;

  return `/products/${productSlug}/${specEntry.slug}`;
}
