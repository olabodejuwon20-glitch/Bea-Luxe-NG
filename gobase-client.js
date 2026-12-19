import { createClient } from "https://gobase-silk.vercel.app/gobase.js";

const SITE_ID = "930ffb61-a144-43e0-9a5f-18aedc888368";
const CATALOG_URL = `https://gobase-silk.vercel.app/api/catalog/${SITE_ID}`;
const HOSTED_SHOP_URL = `https://gobase-silk.vercel.app/shop/${SITE_ID}`;

const site = createClient(SITE_ID);

let currentPromise = null;

function sanitizeUrl(url, fallback = "") {
  const raw = String(url || "").trim();
  if (!raw) return fallback;
  if (raw.startsWith("https://") || raw.startsWith("http://")) return raw;
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  if (/^[a-z0-9][a-z0-9/_\-.?=&%]*$/i.test(raw)) return raw;
  return fallback;
}

function isVariantAvailable(variant) {
  if (!variant || typeof variant !== "object") return true;
  if (typeof variant.available === "boolean") return variant.available;
  if (typeof variant.inStock === "boolean") return variant.inStock;
  if (typeof variant.in_stock === "boolean") return variant.in_stock;
  if (typeof variant.isAvailable === "boolean") return variant.isAvailable;
  if (typeof variant.status === "string") {
    const s = variant.status.trim().toLowerCase();
    if (["out_of_stock", "sold_out", "soldout", "unavailable", "disabled", "archived"].includes(s)) {
      return false;
    }
    if (["available", "in_stock", "instock", "active"].includes(s)) {
      return true;
    }
  }
  const qty = variant.stock ?? variant.quantity ?? variant.inventory ?? variant.stockCount ?? variant.stock_count;
  if (typeof qty === "number" && Number.isFinite(qty)) {
    return qty > 0;
  }
  return true;
}

function normalizeImages(raw) {
  const list = [];
  if (Array.isArray(raw.images)) {
    for (const entry of raw.images) {
      const candidate = typeof entry === "string" ? entry : (entry && (entry.url || entry.src || entry.image));
      const clean = sanitizeUrl(candidate);
      if (clean && !list.includes(clean)) list.push(clean);
    }
  }
  const single = sanitizeUrl(raw.image || raw.imageUrl || raw.image_url || raw.thumbnail);
  if (single && !list.includes(single)) list.unshift(single);
  return list;
}

function normalizeVariants(raw, fallbackOrderUrl) {
  if (!Array.isArray(raw.variants)) return [];
  return raw.variants
    .filter((v) => v && typeof v === "object")
    .map((v, index) => {
      const saleVal = v.sale ?? v.salePrice ?? v.sale_price ?? null;
      const priceVal = v.price ?? v.regularPrice ?? v.regular_price ?? null;
      const label =
        String(
          v.name ||
            v.title ||
            v.label ||
            [v.size, v.color, v.option].filter(Boolean).join(" / ") ||
            `Option ${index + 1}`
        ).trim();

      return {
        id: String(v.id ?? v.sku ?? `var-${index}`),
        name: label,
        sale: saleVal !== null && saleVal !== undefined && saleVal !== "" ? Number(saleVal) : null,
        price: priceVal !== null && priceVal !== undefined && priceVal !== "" ? Number(priceVal) : null,
        available: isVariantAvailable(v),
        stock: typeof (v.stock ?? v.quantity ?? v.inventory) === "number" ? (v.stock ?? v.quantity ?? v.inventory) : null,
        orderUrl: sanitizeUrl(v.orderUrl || v.order_url || fallbackOrderUrl, fallbackOrderUrl)
      };
    });
}

function normalizeProduct(raw, index) {
  const fallbackOrderUrl = sanitizeUrl(raw.orderUrl || raw.order_url || raw.checkoutUrl || HOSTED_SHOP_URL, HOSTED_SHOP_URL);
  const images = normalizeImages(raw);
  const variants = normalizeVariants(raw, fallbackOrderUrl);

  const rawSale = raw.sale ?? raw.salePrice ?? raw.sale_price ?? null;
  const rawPrice = raw.price ?? raw.regularPrice ?? raw.regular_price ?? null;
  let sale = rawSale !== null && rawSale !== undefined && rawSale !== "" && Number.isFinite(Number(rawSale)) ? Number(rawSale) : null;
  let price = rawPrice !== null && rawPrice !== undefined && rawPrice !== "" && Number.isFinite(Number(rawPrice)) ? Number(rawPrice) : null;

  if (sale === null && price === null && variants.length > 0) {
    const firstPriced = variants.find((v) => (v.sale ?? v.price) !== null);
    if (firstPriced) {
      sale = firstPriced.sale;
      price = firstPriced.price;
    }
  }

  let available = true;
  if (typeof raw.available === "boolean") {
    available = raw.available;
  } else if (typeof raw.inStock === "boolean") {
    available = raw.inStock;
  } else if (typeof raw.in_stock === "boolean") {
    available = raw.in_stock;
  } else if (typeof raw.status === "string" && ["sold_out", "soldout", "out_of_stock", "unavailable"].includes(raw.status.toLowerCase())) {
    available = false;
  } else if (typeof raw.stock === "number") {
    available = raw.stock > 0;
  }

  if (variants.length > 0) {
    available = available && variants.some((v) => v.available);
  }

  const rawCategory =
    typeof raw.category === "string"
      ? raw.category
      : (raw.category && (raw.category.name || raw.category.title)) ||
        (Array.isArray(raw.categories) && raw.categories[0]) ||
        "Curated";

  return {
    id: String(raw.id ?? raw.slug ?? `gobase-item-${index + 1}`),
    sourceId: String(raw.source_id || raw.slug || ""),
    name: String(raw.name || raw.title || "Untitled Piece").trim(),
    category: String(rawCategory || "Curated").trim(),
    description: String(raw.description || raw.summary || "").trim(),
    sale,
    price,
    effectivePrice: sale ?? price,
    currency: String(raw.currency || "NGN").trim(),
    available,
    featured: Boolean(raw.featured ?? raw.isFeatured ?? raw.is_featured ?? false),
    images,
    image: images[0] || "",
    variants,
    orderUrl: fallbackOrderUrl
  };
}

async function fetchCatalog() {
  const rawProducts = await site.products();
  if (!Array.isArray(rawProducts)) {
    throw new Error("Unexpected catalog response from GoBase.");
  }
  return rawProducts.map(normalizeProduct);
}

function loadProducts(force = false) {
  if (!currentPromise || force) {
    currentPromise = fetchCatalog().catch((err) => {
      currentPromise = null;
      throw err;
    });
  }
  return currentPromise;
}

// Initialize immediately on module load
loadProducts();

window.BeaLuxeGoBase = {
  site,
  SITE_ID,
  CATALOG_URL,
  HOSTED_SHOP_URL,
  loadProducts,
  reload: () => loadProducts(true)
};
