/**
 * Bea Luxe NG - Collections Page Engine
 * Handles dynamic filtering, category tabs, instant search, sorting, and URL sync
 */

document.addEventListener("DOMContentLoaded", () => {
  const getPrimaryPhone = () =>
    window.BeaLuxeStore ? window.BeaLuxeStore.getPrimaryWhatsapp() : "2348162040699";
  const productsContainer = document.getElementById("collections-grid-container");
  const filterPillsEl = document.querySelector(".collections-toolbar-wrap .filter-pills");
  const collectionsHeroDesc = document.querySelector(".collections-hero-desc");
  const searchInput = document.getElementById("collections-search");
  const sortSelect = document.getElementById("collections-sort");
  const resultsCountEl = document.getElementById("results-count-text");
  const spotlightBanner = document.getElementById("category-spotlight");
  const spotlightTitle = document.getElementById("spotlight-title");
  const spotlightDesc = document.getElementById("spotlight-desc");
  const clearFilterBtn = document.getElementById("clear-filter-btn");

  const mobileToggle = document.getElementById("mobile-toggle");
  const mobileDrawer = document.getElementById("mobile-drawer");
  const siteHeader = document.querySelector(".site-header");

  // Category Curatorial Descriptions
  const CATEGORY_EDITORIALS = {
    "Unisex Wears": "Tailored European flax linen, raw silk layering pieces, and heavyweight organic cotton coordinates designed for fluid, effortless dressing.",
    "Footwear": "Handcrafted Belgian loafers, Italian Nappa trainers, and weather-resistant nubuck boots built with Goodyear and Blake construction.",
    "Bags": "Architectural top-handles, travel holdalls, and minimalist crossbodies tailored from pebbled calfskin and British waxed canvas.",
    "Perfumes": "Artisanal fragrances crafted at 25-30% high oil concentrations with aged Assam oud, Calabrian bergamot, and Bourbon vanilla for enduring sillage.",
    "Fashion Accessories": "18K Gold Vermeil jewelry, Italian bio-acetate eyewear, and 16-momme mulberry silk squares crafted to elevate everyday ensembles.",
    "Kitchen Items": "Culinary instruments including 67-layer Damascus chef knives, enameled heavy cast iron braisers, and precision digital kettles.",
    "Household Items": "Finishing touches for modern spaces — natural unfilled travertine stone bookends, clean coconut-soy candles, and cordless ambient lamps."
  };

  // Parse initial state from URL parameters
  const urlParams = new URLSearchParams(window.location.search);
  let activeCategory = urlParams.get("category") || "All";
  let activeSearch = urlParams.get("q") || "";
  let activeSort = "featured";

  // If search was in URL, set input
  if (searchInput && activeSearch) {
    searchInput.value = activeSearch;
  }

  // ======================================================================
  // 1. MOBILE DRAWER & HEADER SCROLL
  // ======================================================================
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

  // ======================================================================
  // 2. SAFE ESCAPING & CURRENCY FORMATTING
  // ======================================================================
  const esc = (v) =>
    window.BeaLuxeStore
      ? window.BeaLuxeStore.escapeHtml(v)
      : String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const safeUrl = (u, fb = "#") =>
    window.BeaLuxeStore ? window.BeaLuxeStore.sanitizeUrl(u, fb) : fb;

  const formatPrice = (item) => {
    const effective = item.sale ?? item.price;
    if (effective === null || effective === undefined || !Number.isFinite(Number(effective))) {
      return `<div class="product-price on-request">Inquire for pricing</div>`;
    }
    const formatted = window.BeaLuxeStore
      ? window.BeaLuxeStore.formatMoney(effective, item.currency)
      : `₦${Number(effective).toLocaleString()}`;
    const hasDiscount =
      item.sale !== null &&
      item.sale !== undefined &&
      item.price !== null &&
      item.price !== undefined &&
      Number(item.sale) < Number(item.price);
    const compareHtml = hasDiscount
      ? `<span class="product-price-compare">${esc(
          window.BeaLuxeStore ? window.BeaLuxeStore.formatMoney(item.price, item.currency) : `₦${Number(item.price).toLocaleString()}`
        )}</span>`
      : "";
    return `<div class="product-price"><span>${esc(formatted)}</span>${compareHtml}</div>`;
  };

  // ======================================================================
  // 3. UPDATE URL SEARCH PARAMS
  // ======================================================================
  const syncUrl = () => {
    const params = new URLSearchParams();
    if (activeCategory !== "All") params.set("category", activeCategory);
    if (activeSearch.trim()) params.set("q", activeSearch.trim());
    const newQuery = params.toString() ? `?${params.toString()}` : window.location.pathname;
    window.history.replaceState({}, "", newQuery);
  };

  // ======================================================================
  // 4. RENDER SPOTLIGHT BANNER
  // ======================================================================
  const renderSpotlight = () => {
    if (!spotlightBanner) return;
    if (activeCategory !== "All" && CATEGORY_EDITORIALS[activeCategory]) {
      spotlightBanner.style.display = "flex";
      spotlightTitle.textContent = activeCategory;
      spotlightDesc.textContent = CATEGORY_EDITORIALS[activeCategory];
    } else {
      spotlightBanner.style.display = "none";
    }
  };

  // ======================================================================
  // 5. RENDER & UPDATE DYNAMIC FILTER PILLS
  // ======================================================================
  const renderFilterPills = () => {
    const { status } = window.BeaLuxeStore
      ? window.BeaLuxeStore.getCatalogStatus()
      : { status: "ready" };

    if (collectionsHeroDesc) {
      if (status === "loading") {
        collectionsHeroDesc.textContent = "Loading our curated collection from Bea Luxe NG...";
      } else {
        collectionsHeroDesc.textContent = `Browse our full edit of ${PRODUCTS.length} pieces across unisex wear, footwear, bags, perfumes, accessories and home essentials. Each item is thoughtfully sourced and ready for nationwide delivery.`;
      }
    }
    if (!filterPillsEl) return;

    const friendlyLabels = {
      "Fashion Accessories": "Accessories",
      "Kitchen Items": "Kitchen",
      "Household Items": "Household"
    };

    const counts = new Map();
    PRODUCTS.forEach((p) => {
      if (p.category) counts.set(p.category, (counts.get(p.category) || 0) + 1);
    });

    const categoriesToShow = [];
    counts.forEach((count, cat) => {
      categoriesToShow.push([cat, friendlyLabels[cat] || cat, count]);
    });

    filterPillsEl.innerHTML =
      `<button class="filter-btn${activeCategory === "All" ? " active" : ""}" data-filter="All">All (${PRODUCTS.length})</button>` +
      categoriesToShow
        .map(
          ([cat, label, count]) =>
            `<button class="filter-btn${activeCategory === cat ? " active" : ""}" data-filter="${esc(cat)}">${esc(label)} (${count})</button>`
        )
        .join("");
  };

  const updateActiveFilterButtons = () => {
    document.querySelectorAll(".collections-toolbar-wrap .filter-btn").forEach((btn) => {
      if (btn.getAttribute("data-filter") === activeCategory) {
        btn.classList.add("active");
      } else {
        btn.classList.remove("active");
      }
    });
  };

  // ======================================================================
  // 6. RENDER COLLECTIONS GRID
  // ======================================================================
  const renderCollections = () => {
    if (!productsContainer) return;

    const { status, error } = window.BeaLuxeStore
      ? window.BeaLuxeStore.getCatalogStatus()
      : { status: "ready", error: null };

    if (status === "loading") {
      if (resultsCountEl) resultsCountEl.textContent = "Loading collection...";
      productsContainer.innerHTML = `
        <div class="catalog-state-box">
          <div class="catalog-spinner" aria-hidden="true"></div>
          <div class="catalog-state-title">Loading collection...</div>
          <p class="catalog-state-desc">Fetching the latest products from Bea Luxe NG.</p>
        </div>
      `;
      return;
    }

    if (status === "error") {
      if (resultsCountEl) resultsCountEl.textContent = "Unable to load pieces";
      const shopUrl = safeUrl(window.BeaLuxeStore?.HOSTED_SHOP_URL, "#");
      productsContainer.innerHTML = `
        <div class="catalog-state-box">
          <div class="catalog-state-title">Unable to load catalog</div>
          <p class="catalog-state-desc">${esc(error || "Something went wrong while connecting to the store.")}</p>
          <div class="catalog-state-actions">
            <button type="button" class="btn-dark" id="collections-retry-btn">Retry</button>
            <a href="${esc(shopUrl)}" target="_blank" rel="noopener noreferrer" class="btn-outline">Visit Hosted Store →</a>
          </div>
        </div>
      `;
      document.getElementById("collections-retry-btn")?.addEventListener("click", () => {
        window.BeaLuxeStore?.retryCatalog();
      });
      return;
    }

    if (!Array.isArray(PRODUCTS) || PRODUCTS.length === 0) {
      if (resultsCountEl) resultsCountEl.innerHTML = "Showing <strong>0</strong> pieces";
      const shopUrl = safeUrl(window.BeaLuxeStore?.HOSTED_SHOP_URL, "#");
      productsContainer.innerHTML = `
        <div class="catalog-state-box">
          <div class="catalog-state-title">No products available yet</div>
          <p class="catalog-state-desc">Our catalog is currently being updated. Check back shortly or visit our hosted shop.</p>
          <div class="catalog-state-actions">
            <a href="${esc(shopUrl)}" target="_blank" rel="noopener noreferrer" class="btn-dark">Visit Hosted Store →</a>
          </div>
        </div>
      `;
      return;
    }

    let items = PRODUCTS.filter((item) => {
      const matchCat = activeCategory === "All" || item.category === activeCategory;
      const q = activeSearch.toLowerCase().trim();
      const matchSearch =
        q === "" ||
        item.name.toLowerCase().includes(q) ||
        (item.description || "").toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });

    // Apply Sorting
    if (activeSort === "name-asc") {
      items.sort((a, b) => a.name.localeCompare(b.name));
    } else if (activeSort === "name-desc") {
      items.sort((a, b) => b.name.localeCompare(a.name));
    } else {
      // "featured" default: featured items first, then alphabetical
      items.sort((a, b) => {
        if (a.featured && !b.featured) return -1;
        if (!a.featured && b.featured) return 1;
        return a.name.localeCompare(b.name);
      });
    }

    // Update count display
    if (resultsCountEl) {
      resultsCountEl.innerHTML = `Showing <strong>${items.length}</strong> of <strong>${PRODUCTS.length}</strong> pieces`;
    }

    renderSpotlight();
    syncUrl();

    if (items.length === 0) {
      productsContainer.innerHTML = `
        <div class="catalog-state-box">
          <div class="catalog-state-title">No pieces found</div>
          <p class="catalog-state-desc">We couldn't find any pieces matching your current filters. Try resetting or searching for another keyword.</p>
          <button type="button" class="btn-dark" id="collections-reset-btn">View All ${PRODUCTS.length} Pieces</button>
        </div>
      `;
      document.getElementById("collections-reset-btn")?.addEventListener("click", () => {
        activeCategory = "All";
        activeSearch = "";
        if (searchInput) searchInput.value = "";
        updateActiveFilterButtons();
        renderCollections();
      });
      return;
    }

    productsContainer.innerHTML = items
      .map((item, index) => {
        const detailUrl = `product.html?id=${encodeURIComponent(item.id)}`;
        const orderUrl = safeUrl(item.orderUrl || window.BeaLuxeStore?.HOSTED_SHOP_URL, "#");
        const isAvailable = item.available !== false;
        const delayClass = `delay-${(index % 4) + 1}`;
        const primaryImg = safeUrl(
          (Array.isArray(item.images) && item.images[0]) || item.image,
          "https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=700&q=80"
        );

        return `
        <article class="product-card reveal-fade-up ${delayClass}">
          <div class="product-image-box">
            ${item.featured ? `<span class="badge-featured">Featured</span>` : ""}
            <a href="${esc(detailUrl)}" class="product-image-link" aria-label="View details for ${esc(item.name)}">
              <img 
                src="${esc(primaryImg)}" 
                alt="${esc(item.name)}" 
                loading="lazy"
                onerror="this.src='https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=700&q=80'"
              >
            </a>
          </div>

          <div class="product-info">
            <div class="product-meta-row">
              <button type="button" class="product-cat-pill" style="border: none; cursor: pointer;" data-cat-filter="${esc(item.category)}">${esc(item.category)}</button>
              <span class="product-status-verified ${isAvailable ? "" : "soldout"}">
                ${isAvailable ? `
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
                  Available
                ` : `
                  <span class="status-dot unavailable"></span>
                  Sold out
                `}
              </span>
            </div>

            <h3 class="product-title" title="${esc(item.name)}">
              <a href="${esc(detailUrl)}" class="product-title-link">${esc(item.name)}</a>
            </h3>

            ${formatPrice(item)}

            <div class="product-card-actions">
              <a href="${esc(detailUrl)}" class="btn-card-details">
                <span>Details</span>
                <span style="font-size: 0.9em;">→</span>
              </a>
              ${isAvailable ? `
                <a href="${esc(orderUrl)}" target="_blank" rel="noopener noreferrer" class="btn-card-add-cart" title="Order ${esc(item.name)}">
                  <span>Order</span>
                  <span style="font-size: 0.85em;">↗</span>
                </a>
              ` : `
                <span class="btn-card-add-cart" style="opacity: 0.55; cursor: not-allowed;" aria-disabled="true">Sold out</span>
              `}
            </div>
          </div>
        </article>
      `;
      })
      .join("");

    productsContainer.querySelectorAll("[data-cat-filter]").forEach((el) => {
      el.addEventListener("click", () => {
        window.filterByCat(el.getAttribute("data-cat-filter"));
      });
    });

    // Trigger reveal observer
    const newCards = productsContainer.querySelectorAll(".reveal-fade-up");
    if ("IntersectionObserver" in window) {
      const cardObserver = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("active");
            cardObserver.unobserve(e.target);
          }
        });
      }, { threshold: 0.05, rootMargin: "0px 0px -20px 0px" });
      newCards.forEach((c) => cardObserver.observe(c));
    } else {
      newCards.forEach((c) => c.classList.add("active"));
    }
  };

  // Helper exposed to inline click
  window.filterByCat = (category) => {
    activeCategory = category;
    updateActiveFilterButtons();
    renderCollections();
    document.getElementById("collections-filter-bar")?.scrollIntoView({ behavior: "smooth" });
  };

  // Event Listeners for Filter Buttons (Delegated for dynamic pills)
  if (filterPillsEl) {
    filterPillsEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".filter-btn");
      if (!btn) return;
      activeCategory = btn.getAttribute("data-filter");
      updateActiveFilterButtons();
      renderCollections();
    });
  }

  // Search Listener with Debounce
  let searchTimer = null;
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        activeSearch = e.target.value;
        renderCollections();
      }, 200);
    });
  }

  // Sort Listener
  if (sortSelect) {
    sortSelect.addEventListener("change", (e) => {
      activeSort = e.target.value;
      renderCollections();
    });
  }

  // Clear Filter Button
  if (clearFilterBtn) {
    clearFilterBtn.addEventListener("click", () => {
      activeCategory = "All";
      updateActiveFilterButtons();
      renderCollections();
    });
  }

  // Initial render & live update sync
  renderFilterPills();
  updateActiveFilterButtons();
  renderCollections();

  window.addEventListener("bealuxe:store-updated", () => {
    renderFilterPills();
    updateActiveFilterButtons();
    renderCollections();
  });
});
