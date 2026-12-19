/**
 * Bea Luxe NG - Product Detail Page Engine
 * Dynamic product rendering, breadcrumbs, specifications accordion,
 * WhatsApp concierge routing, sharing, and related products
 */

document.addEventListener("DOMContentLoaded", () => {
  const getPrimaryPhone = () =>
    window.BeaLuxeStore ? window.BeaLuxeStore.getPrimaryWhatsapp() : "2348162040699";
  const detailContainer = document.getElementById("product-detail-container");
  const toastEl = document.getElementById("toast-notification");

  const mobileToggle = document.getElementById("mobile-toggle");
  const mobileDrawer = document.getElementById("mobile-drawer");
  const siteHeader = document.querySelector(".site-header");

  // Mobile drawer & Header Scroll
  if (mobileToggle && mobileDrawer) {
    mobileToggle.addEventListener("click", () => {
      const isOpen = mobileDrawer.classList.contains("open");
      if (isOpen) {
        mobileDrawer.classList.remove("open");
        mobileToggle.classList.remove("open");
        document.body.style.overflow = "";
      } else {
        mobileDrawer.classList.add("open");
        mobileToggle.classList.add("open");
        document.body.style.overflow = "hidden";
      }
    });

    mobileDrawer.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        mobileDrawer.classList.remove("open");
        mobileToggle.classList.remove("open");
        document.body.style.overflow = "";
      });
    });
  }

  window.addEventListener("scroll", () => {
    if (siteHeader) {
      if (window.scrollY > 10) {
        siteHeader.classList.add("scrolled");
      } else {
        siteHeader.classList.remove("scrolled");
      }
    }
  }, { passive: true });

  // Show Toast Utility
  const showToast = (message) => {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("show");
    setTimeout(() => {
      toastEl.classList.remove("show");
    }, 2800);
  };

  // Category Specification Generator
  const getProductSpecs = (item) => {
    const cat = item.category;

    switch (cat) {
      case "Unisex Wears":
        return {
          materials: "Hand-selected breathable natural fibers (European flax linen, premium combed cotton, or mulberry silk blends). Pre-washed to prevent shrinkage with reinforced seams.",
          specs: [
            { label: "Fit Type", val: "Relaxed unisex silhouette" },
            { label: "Fabric Weight", val: "Seasonless medium-heavy drape" },
            { label: "Origin", val: "Artisan hand-finished" },
            { label: "Care", val: "Gentle cold cycle or dry clean" }
          ]
        };
      case "Footwear":
        return {
          materials: "Full-grain Italian calfskin or water-treated velvety nubuck. Breathable unlined leather upper with vegetable-tanned leather insoles and Goodyear/Blake stitched soles.",
          specs: [
            { label: "Sizing", val: "True to luxury European sizing" },
            { label: "Sole Material", val: "Goodyear welted leather / Vibram tread" },
            { label: "Insole", val: "Ergonomic arch-support cork footbed" },
            { label: "Included", val: "Dual cotton dust bags & cedar horn" }
          ]
        };
      case "Bags":
        return {
          materials: "Architectural structured palmellato or supple pebbled bovine leather paired with solid brushed palladium or aged brass hardware and faille interior lining.",
          specs: [
            { label: "Closure", val: "Reinforced magnetic lock / heavy brass zip" },
            { label: "Strap", val: "Detachable & adjustable shoulder strap" },
            { label: "Compartments", val: "Padded slip pockets & zip organizer" },
            { label: "Included", val: "Protective branded dust bag" }
          ]
        };
      case "Perfumes":
        return {
          materials: "Macerated small-batch artisanal fragrance formulation containing 25% to 30% pure perfume oil concentration (Extrait / Eau de Parfum).",
          specs: [
            { label: "Concentration", val: "Extrait de Parfum / High-grade EDP" },
            { label: "Longevity", val: "12+ hours enduring sillage" },
            { label: "Flacon Volume", val: "100ml / 3.4 FL. OZ." },
            { label: "Cap", val: "Heavyweight magnetic closure" }
          ]
        };
      case "Fashion Accessories":
        return {
          materials: "Solid 925 Sterling Silver plated in 3-micron 18K gold vermeil, surgical 316L stainless steel, or Mazzucchelli bio-acetate frames with Category 3 UV400 lenses.",
          specs: [
            { label: "Composition", val: "Hypoallergenic & nickel-free" },
            { label: "Plating Standard", val: "Heavy vermeil (long-lasting wear)" },
            { label: "Engraving", val: "Discreet Bea Luxe hallmark stamp" },
            { label: "Packaging", val: "Hard-shell presentation case & velvet pouch" }
          ]
        };
      case "Kitchen Items":
        return {
          materials: "High-carbon Japanese VG-10 core Damascus steel (67 folded layers), heavy-gauge enameled cast iron, or heat-resistant thermal borosilicate glass.",
          specs: [
            { label: "Grade", val: "Professional culinary standard" },
            { label: "Heat Tolerance", val: "Oven safe up to 260°C / 500°F" },
            { label: "Handle / Grip", val: "Stabilized octagonal hardwood" },
            { label: "Care", val: "Hand wash with mild cleanser" }
          ]
        };
      case "Household Items":
        return {
          materials: "Clean-burning non-toxic coconut soy wax with wooden crackle wicks, natural honed Roman travertine stone, or pure stonewashed European flax beddings.",
          specs: [
            { label: "Craftsmanship", val: "Hand-poured / Hand-hewn natural stone" },
            { label: "Burn / Run Time", val: "65+ hours clean burn / 12h mist" },
            { label: "Safety", val: "Phthalate-free & petroleum-free" },
            { label: "Finish", val: "Natural matte organic texture" }
          ]
        };
      default:
        return {
          materials: "Premium curated lifestyle materials selected for durability, tactile pleasure, and aesthetic timelessness.",
          specs: [
            { label: "Condition", val: "Brand new, certified authentic" },
            { label: "Packaging", val: "Bea Luxe luxury gift packaging" },
            { label: "Inspection", val: "Triple-checked before dispatch" }
          ]
        };
    }
  };

  // Safe HTML & URL helpers
  const esc = (v) =>
    window.BeaLuxeStore
      ? window.BeaLuxeStore.escapeHtml(v)
      : String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const safeUrl = (u, fb = "#") =>
    window.BeaLuxeStore ? window.BeaLuxeStore.sanitizeUrl(u, fb) : fb;

  const formatMoney = (amount, currency) =>
    window.BeaLuxeStore
      ? window.BeaLuxeStore.formatMoney(amount, currency)
      : `₦${Number(amount).toLocaleString()}`;

  // Render dynamic product details (runs on load & when live JSON updates)
  const urlParams = new URLSearchParams(window.location.search);
  const productId = urlParams.get("id");

  const renderProductDetail = () => {
    if (!detailContainer) return;

    const { status, error } = window.BeaLuxeStore
      ? window.BeaLuxeStore.getCatalogStatus()
      : { status: "ready", error: null };

    if (status === "loading") {
      detailContainer.innerHTML = `
        <div class="catalog-state-box">
          <div class="catalog-spinner" aria-hidden="true"></div>
          <div class="catalog-state-title">Loading piece details...</div>
          <p class="catalog-state-desc">Fetching live availability, variants, and pricing from Bea Luxe NG.</p>
        </div>
      `;
      return;
    }

    if (status === "error") {
      const shopUrl = safeUrl(window.BeaLuxeStore?.HOSTED_SHOP_URL, "#");
      detailContainer.innerHTML = `
        <div class="catalog-state-box">
          <div class="catalog-state-title">Unable to load product</div>
          <p class="catalog-state-desc">${esc(error || "Something went wrong while connecting to the catalog.")}</p>
          <div class="catalog-state-actions">
            <button type="button" class="btn-dark" id="detail-retry-btn">Retry</button>
            <a href="${esc(shopUrl)}" target="_blank" rel="noopener noreferrer" class="btn-outline">Visit Hosted Store →</a>
          </div>
        </div>
      `;
      document.getElementById("detail-retry-btn")?.addEventListener("click", () => {
        window.BeaLuxeStore?.retryCatalog();
      });
      return;
    }

    const product = PRODUCTS.find((p) => p.id === productId);

    if (!product) {
      detailContainer.innerHTML = `
        <div class="product-not-found reveal-fade-up active">
          <h2>Piece Not Found</h2>
          <p>We couldn't locate this piece in our collection. It may have been archived, renamed, or moved.</p>
          <div style="display: flex; gap: 1rem; justify-content: center; flex-wrap: wrap;">
            <a href="collections.html" class="btn-dark">Explore All Collections</a>
            <a href="index.html" class="btn-primary">Return to Home</a>
          </div>
        </div>
      `;
      return;
    }

    // Update Page Meta
    document.title = `${product.name} — Bea Luxe NG`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute("content", `${product.name} by Bea Luxe NG: ${product.description || ""}`);
    }

    const specsData = getProductSpecs(product);
    const variants = Array.isArray(product.variants) ? product.variants : [];
    const defaultVariantIdx = variants.length > 0
      ? Math.max(0, variants.findIndex((v) => v.available))
      : -1;
    let selectedVariant = defaultVariantIdx >= 0 ? variants[defaultVariantIdx] : null;

    const getEffectiveState = () => {
      const activeAvailable = selectedVariant
        ? (product.available !== false && selectedVariant.available)
        : (product.available !== false);
      const activeSale = selectedVariant && selectedVariant.sale !== null && selectedVariant.sale !== undefined
        ? selectedVariant.sale
        : product.sale;
      const activeRegular = selectedVariant && selectedVariant.price !== null && selectedVariant.price !== undefined
        ? selectedVariant.price
        : product.price;
      const activeEffective = activeSale ?? activeRegular;
      const activeOrderUrl = safeUrl(
        (selectedVariant && selectedVariant.orderUrl) || product.orderUrl || window.BeaLuxeStore?.HOSTED_SHOP_URL,
        "#"
      );
      return { activeAvailable, activeSale, activeRegular, activeEffective, activeOrderUrl };
    };

    const { activeAvailable, activeSale, activeRegular, activeEffective, activeOrderUrl } = getEffectiveState();
    const primaryPhone = getPrimaryPhone();
    const catUrl = `collections.html?category=${encodeURIComponent(product.category)}`;

    const buildPriceHtml = (saleVal, regularVal, effectiveVal) => {
      if (effectiveVal === null || effectiveVal === undefined || !Number.isFinite(Number(effectiveVal))) {
        return `<div class="price-card-value" id="detail-price-value" style="font-size: 1.2rem;">Inquire for pricing</div>`;
      }
      const hasDiscount =
        saleVal !== null &&
        saleVal !== undefined &&
        regularVal !== null &&
        regularVal !== undefined &&
        Number(saleVal) < Number(regularVal);
      const compareSpan = hasDiscount
        ? ` <span class="product-price-compare" style="font-size: 1rem;">${esc(formatMoney(regularVal, product.currency))}</span>`
        : "";
      return `<div class="price-card-value" id="detail-price-value">${esc(formatMoney(effectiveVal, product.currency))}${compareSpan}</div>`;
    };

    const images = Array.isArray(product.images) && product.images.length > 0
      ? product.images
      : (product.image ? [product.image] : []);
    const primaryImg = safeUrl(
      images[0],
      "https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=800&q=80"
    );

    const thumbsHtml = images.length > 1
      ? `<div class="gallery-thumbs-row" id="detail-gallery-thumbs">
          ${images
            .map(
              (imgUrl, idx) => `
              <button type="button" class="gallery-thumb-btn${idx === 0 ? " active" : ""}" data-img-src="${esc(safeUrl(imgUrl))}" aria-label="View image ${idx + 1}">
                <img src="${esc(safeUrl(imgUrl))}" alt="${esc(product.name)} thumbnail ${idx + 1}">
              </button>`
            )
            .join("")}
        </div>`
      : "";

    const variantsHtml = variants.length > 0
      ? `<div class="variant-selector-group">
          <span class="variant-selector-label">Select Option / Variant</span>
          <div class="variant-pills-wrap" id="detail-variant-pills">
            ${variants
              .map(
                (v, idx) => `
                <button
                  type="button"
                  class="variant-pill${idx === defaultVariantIdx ? " active" : ""}${v.available ? "" : " unavailable"}"
                  data-variant-idx="${idx}"
                >
                  ${esc(v.name)}${v.available ? "" : " (Sold out)"}
                </button>`
              )
              .join("")}
          </div>
        </div>`
      : "";

  // Render Product Detail
  detailContainer.innerHTML = `
    <!-- Breadcrumb Navigation -->
    <nav class="breadcrumb-nav" aria-label="Breadcrumb">
      <a href="index.html">Home</a>
      <span class="breadcrumb-sep">/</span>
      <a href="collections.html">Collections</a>
      <span class="breadcrumb-sep">/</span>
      <a href="${esc(catUrl)}">${esc(product.category)}</a>
      <span class="breadcrumb-sep">/</span>
      <span class="breadcrumb-current">${esc(product.name)}</span>
    </nav>

    <!-- Main 2-Column Product Layout -->
    <div class="product-detail-grid">
      
      <!-- Left Column: Media & Trust Badges -->
      <div class="product-media-column">
        <div class="product-gallery-main">
          <div class="gallery-badge-row">
            ${product.featured ? `<span class="badge-featured">Featured Piece</span>` : ""}
            <span class="status-pill-badge ${activeAvailable ? "" : "unavailable"}" id="detail-status-pill">
              <span class="status-pulse-dot"></span>
              <span id="detail-status-pill-text">${activeAvailable ? "Available" : "Sold Out"}</span>
            </span>
          </div>

          <img 
            src="${esc(primaryImg)}" 
            alt="${esc(product.name)}" 
            id="main-product-img"
            onerror="this.src='https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=800&q=80'"
          >
        </div>

        ${thumbsHtml}

        <!-- Trust Badges Strip -->
        <div class="product-trust-strip">
          <div class="trust-badge-card">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
            <div class="trust-badge-title">100% Verified</div>
            <div class="trust-badge-desc">Hand-inspected prior to delivery</div>
          </div>

          <div class="trust-badge-card">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="1" y="3" width="15" height="13"></rect>
              <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon>
              <circle cx="5.5" cy="18.5" r="2.5"></circle>
              <circle cx="18.5" cy="18.5" r="2.5"></circle>
            </svg>
            <div class="trust-badge-title">Nationwide Delivery</div>
            <div class="trust-badge-desc">Insured express courier dispatch</div>
          </div>

          <div class="trust-badge-card">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
            </svg>
            <div class="trust-badge-title">Concierge Service</div>
            <div class="trust-badge-desc">Direct styling & sizing support</div>
          </div>
        </div>
      </div>

      <!-- Right Column: Product Info & Actions -->
      <div class="product-info-column">
        
        <div class="product-header-group">
          <a href="${esc(catUrl)}" class="category-tag-link">${esc(product.category)}</a>
          <h1 class="product-detail-title">${esc(product.name)}</h1>
          
          <div class="product-status-bar">
            <span>Ref: <strong>${esc(product.id)}</strong></span>
            <span>•</span>
            <span id="detail-dispatch-text" style="color: var(--forest-dark); font-weight: 500;">
              ${activeAvailable ? "Ready for Immediate Dispatch" : "Temporarily Sold Out"}
            </span>
          </div>
        </div>

        <!-- Price & Order Box -->
        <div class="price-display-card">
          <span class="price-card-label">Price &amp; Availability</span>
          <div id="detail-price-wrap">${buildPriceHtml(activeSale, activeRegular, activeEffective)}</div>
          <p class="price-card-subtext" style="margin-top: 0.25rem;">
            Every piece is curated with strict attention to quality. Order directly below or connect with our concierge for sizing and delivery assistance.
          </p>
        </div>

        <!-- Description -->
        <div class="product-editorial-desc">
          ${esc(product.description)}
        </div>

        ${variantsHtml}

        <!-- CTA Cluster -->
        <div class="product-cta-cluster">
          <!-- Quantity Stepper -->
          <div class="detail-quantity-row">
            <span class="detail-quantity-label">Quantity:</span>
            <div class="detail-stepper">
              <button class="detail-stepper-btn" id="detail-qty-minus" aria-label="Decrease quantity">−</button>
              <span class="detail-stepper-val" id="detail-qty-display">1</span>
              <button class="detail-stepper-btn" id="detail-qty-plus" aria-label="Increase quantity">+</button>
            </div>
          </div>

          <!-- Primary Manual Order Link (orderUrl) -->
          <a
            href="${esc(activeOrderUrl)}"
            target="_blank"
            rel="noopener noreferrer"
            class="btn-wa-detail-primary"
            id="btn-order-gobase"
            ${activeAvailable ? "" : 'style="opacity: 0.6; pointer-events: none;" aria-disabled="true"'}
          >
            <span>${activeAvailable ? "Order This Piece" : "Currently Sold Out"}</span>
            <span style="font-size: 1.05em;">→</span>
          </a>

          <!-- Add to Cart / Selection Button -->
          <button class="btn-detail-add-cart" id="btn-add-to-cart-detail" ${activeAvailable ? "" : "disabled"}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path>
              <line x1="3" y1="6" x2="21" y2="6"></line>
              <path d="M16 10a4 4 0 0 1-8 0"></path>
            </svg>
            <span>Add to Selection / Cart</span>
          </button>

          <div class="product-secondary-actions">
            <a href="tel:+${esc(primaryPhone)}" class="btn-outline-action">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
              </svg>
              <span>Call Concierge</span>
            </a>

            <button class="btn-outline-action" id="btn-share-piece">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="18" cy="5" r="3"></circle>
                <circle cx="6" cy="12" r="3"></circle>
                <circle cx="18" cy="19" r="3"></circle>
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
              </svg>
              <span>Share Piece</span>
            </button>
          </div>
        </div>

        <!-- Accordion Details -->
        <div class="product-details-accordion">
          
          <!-- Tab 1: Materials & Craftsmanship -->
          <div class="accordion-tab open">
            <button class="accordion-trigger">
              <span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
                </svg>
                Materials & Craftsmanship
              </span>
              <svg class="accordion-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            </button>
            <div class="accordion-pane">
              <p style="margin-bottom: 0.75rem;">${specsData.materials}</p>
              <ul class="spec-list">
                ${specsData.specs.map((s) => `
                  <li>
                    <span class="spec-label">${s.label}</span>
                    <span class="spec-val">${s.val}</span>
                  </li>
                `).join("")}
              </ul>
            </div>
          </div>

          <!-- Tab 2: Delivery & Packaging -->
          <div class="accordion-tab">
            <button class="accordion-trigger">
              <span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <rect x="1" y="3" width="15" height="13"></rect>
                  <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon>
                  <circle cx="5.5" cy="18.5" r="2.5"></circle>
                  <circle cx="18.5" cy="18.5" r="2.5"></circle>
                </svg>
                Packaging & Delivery
              </span>
              <svg class="accordion-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            </button>
            <div class="accordion-pane">
              <p style="margin-bottom: 0.6rem;">
                All Bea Luxe orders are dispatched in protective, discreet packaging with branded gift presentation boxes where applicable.
              </p>
              <ul class="spec-list">
                <li>
                  <span class="spec-label">Courier Network</span>
                  <span class="spec-val">Insured nationwide express courier</span>
                </li>
                <li>
                  <span class="spec-label">Dispatch Time</span>
                  <span class="spec-val">Same day or next business morning</span>
                </li>
                <li>
                  <span class="spec-label">Tracking</span>
                  <span class="spec-val">Real-time driver / tracking link via WhatsApp</span>
                </li>
              </ul>
            </div>
          </div>

          <!-- Tab 3: How to Order -->
          <div class="accordion-tab">
            <button class="accordion-trigger">
              <span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <circle cx="12" cy="12" r="10"></circle>
                  <polyline points="12 6 12 12 14 14"></polyline>
                </svg>
                The Bea Luxe Ordering Experience
              </span>
              <svg class="accordion-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            </button>
            <div class="accordion-pane">
              <ol style="padding-left: 1.25rem; display: flex; flex-direction: column; gap: 0.5rem;">
                <li><strong>Direct Concierge Inquiry</strong>: Click "Inquire & Order on WhatsApp" to message our team with this piece pre-referenced.</li>
                <li><strong>Confirm Sizing & Details</strong>: We confirm specific size fits, material nuances, and delivery timelines directly with you.</li>
                <li><strong>Seamless Payment & Dispatch</strong>: Complete payment via secure bank transfer and receive immediate dispatch confirmation.</li>
              </ol>
            </div>
          </div>

        </div>

      </div>
    </div>
  `;

  // Accordion Event Listeners
  document.querySelectorAll(".accordion-trigger").forEach((trigger) => {
    trigger.addEventListener("click", () => {
      const tab = trigger.closest(".accordion-tab");
      tab.classList.toggle("open");
    });
  });

  // Gallery Thumbnail Switcher
  const mainImgEl = document.getElementById("main-product-img");
  document.querySelectorAll("#detail-gallery-thumbs .gallery-thumb-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextSrc = btn.getAttribute("data-img-src");
      if (mainImgEl && nextSrc) mainImgEl.src = nextSrc;
      document.querySelectorAll("#detail-gallery-thumbs .gallery-thumb-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
    });
  });

  // Variant Selector Switcher
  document.querySelectorAll("#detail-variant-pills .variant-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      const vIdx = Number(pill.getAttribute("data-variant-idx"));
      selectedVariant = variants[vIdx] || null;

      document.querySelectorAll("#detail-variant-pills .variant-pill").forEach((p) => {
        p.classList.toggle("active", p === pill);
      });

      const nextState = getEffectiveState();
      const priceWrap = document.getElementById("detail-price-wrap");
      const statusPill = document.getElementById("detail-status-pill");
      const statusPillText = document.getElementById("detail-status-pill-text");
      const dispatchText = document.getElementById("detail-dispatch-text");
      const orderBtn = document.getElementById("btn-order-gobase");
      const cartBtn = document.getElementById("btn-add-to-cart-detail");

      if (priceWrap) {
        priceWrap.innerHTML = buildPriceHtml(nextState.activeSale, nextState.activeRegular, nextState.activeEffective);
      }
      if (statusPill) {
        statusPill.classList.toggle("unavailable", !nextState.activeAvailable);
      }
      if (statusPillText) {
        statusPillText.textContent = nextState.activeAvailable ? "Available" : "Sold Out";
      }
      if (dispatchText) {
        dispatchText.textContent = nextState.activeAvailable ? "Ready for Immediate Dispatch" : "Temporarily Sold Out";
      }
      if (orderBtn) {
        orderBtn.href = nextState.activeOrderUrl;
        orderBtn.style.opacity = nextState.activeAvailable ? "" : "0.6";
        orderBtn.style.pointerEvents = nextState.activeAvailable ? "" : "none";
        orderBtn.setAttribute("aria-disabled", nextState.activeAvailable ? "false" : "true");
        const labelSpan = orderBtn.querySelector("span:first-child");
        if (labelSpan) labelSpan.textContent = nextState.activeAvailable ? "Order This Piece" : "Currently Sold Out";
      }
      if (cartBtn) {
        cartBtn.disabled = !nextState.activeAvailable;
      }
    });
  });

  // Quantity Stepper & Add to Cart
  let selectedQty = 1;
  const qtyMinusBtn = document.getElementById("detail-qty-minus");
  const qtyPlusBtn = document.getElementById("detail-qty-plus");
  const qtyDisplay = document.getElementById("detail-qty-display");
  const addToCartBtn = document.getElementById("btn-add-to-cart-detail");

  qtyMinusBtn?.addEventListener("click", () => {
    if (selectedQty > 1) {
      selectedQty--;
      if (qtyDisplay) qtyDisplay.textContent = selectedQty;
    }
  });

  qtyPlusBtn?.addEventListener("click", () => {
    selectedQty++;
    if (qtyDisplay) qtyDisplay.textContent = selectedQty;
  });

  addToCartBtn?.addEventListener("click", () => {
    if (typeof BeaLuxeCart !== "undefined") {
      BeaLuxeCart.addToCart(product.id, selectedQty);
    }
  });

    document.getElementById("btn-share-piece")?.addEventListener("click", () => {
      const shareData = {
        title: `${product.name} — Bea Luxe NG`,
        text: `Discover ${product.name} from the Bea Luxe NG luxury lifestyle collection.`,
        url: window.location.href,
      };

      if (navigator.share) {
        navigator.share(shareData).catch(() => {});
      } else {
        navigator.clipboard.writeText(window.location.href).then(() => {
          showToast("Product link copied to clipboard!");
        }).catch(() => {
          showToast("Unable to copy link.");
        });
      }
    });
  };

  renderProductDetail();
  window.addEventListener("bealuxe:store-updated", renderProductDetail);

  // Scroll Reveal Observer for Product Page
  const revealElements = document.querySelectorAll(".reveal-fade-up");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("active");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.05, rootMargin: "0px 0px -20px 0px" }
    );
    revealElements.forEach((el) => observer.observe(el));
  } else {
    revealElements.forEach((el) => el.classList.add("active"));
  }
});
