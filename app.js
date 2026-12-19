/**
 * Bea Luxe NG - Interactive Engine with Animations
 * Scroll reveals, header scroll shadow, animated mobile drawer, product grid
 */

document.addEventListener("DOMContentLoaded", () => {
  let activeCategory = "All";
  let activeSearch = "";

  const getPrimaryPhone = () =>
    window.BeaLuxeStore ? window.BeaLuxeStore.getPrimaryWhatsapp() : "2348162040699";
  const productsContainer = document.getElementById("products-grid-container");
  const filterPillsWrap = document.getElementById("catalogue-filter-pills");
  const searchInput = document.getElementById("catalogue-search");
  const mobileToggle = document.getElementById("mobile-toggle");
  const mobileDrawer = document.getElementById("mobile-drawer");
  const viewAllBtn = document.getElementById("view-all-prod-btn");
  const siteHeader = document.querySelector(".site-header");

  // ======================================================================
  // 1. SCROLL-REVEAL ANIMATIONS (IntersectionObserver)
  // ======================================================================
  const revealElements = document.querySelectorAll(".reveal-fade-up");

  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("active");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.12,
        rootMargin: "0px 0px -40px 0px",
      }
    );

    revealElements.forEach((el) => revealObserver.observe(el));
  } else {
    // Fallback: instantly show all elements
    revealElements.forEach((el) => el.classList.add("active"));
  }

  // ======================================================================
  // 2. HEADER SCROLL SHADOW
  // ======================================================================
  let lastScrollY = 0;
  let ticking = false;

  const onScroll = () => {
    lastScrollY = window.scrollY;
    if (!ticking) {
      window.requestAnimationFrame(() => {
        if (siteHeader) {
          if (lastScrollY > 10) {
            siteHeader.classList.add("scrolled");
          } else {
            siteHeader.classList.remove("scrolled");
          }
        }

        // Active nav link based on scroll position
        updateActiveNav();

        ticking = false;
      });
      ticking = true;
    }
  };

  window.addEventListener("scroll", onScroll, { passive: true });

  // ======================================================================
  // 3. ACTIVE NAV LINK ON SCROLL
  // ======================================================================
  const navLinks = document.querySelectorAll(".nav-link");
  const sections = document.querySelectorAll("section[id]");

  const updateActiveNav = () => {
    const scrollPos = window.scrollY + 120;
    sections.forEach((section) => {
      const sectionTop = section.offsetTop;
      const sectionHeight = section.offsetHeight;
      const sectionId = section.getAttribute("id");

      if (scrollPos >= sectionTop && scrollPos < sectionTop + sectionHeight) {
        navLinks.forEach((link) => {
          link.classList.remove("active");
          if (link.getAttribute("href") === `#${sectionId}`) {
            link.classList.add("active");
          }
        });
      }
    });
  };

  // ======================================================================
  // 4. ANIMATED MOBILE DRAWER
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

    // Close drawer when a nav link is clicked
    mobileDrawer.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        mobileDrawer.classList.remove("open");
        mobileToggle.classList.remove("open");
        document.body.style.overflow = "";
      });
    });
  }

  // ======================================================================
  // 5. SAFE ESCAPING & CURRENCY FORMATTING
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
  // 6. RENDER PRODUCT GRID (Homepage Curated Highlights)
  // ======================================================================
  const HOMEPAGE_LIMIT = 8;

  const renderProducts = () => {
    if (!productsContainer) return;

    const { status, error } = window.BeaLuxeStore
      ? window.BeaLuxeStore.getCatalogStatus()
      : { status: "ready", error: null };

    if (status === "loading") {
      productsContainer.innerHTML = `
        <div class="catalog-state-box">
          <div class="catalog-spinner" aria-hidden="true"></div>
          <div class="catalog-state-title">Loading curated pieces...</div>
          <p class="catalog-state-desc">Fetching the latest Bea Luxe NG catalog.</p>
        </div>
      `;
      return;
    }

    if (status === "error") {
      const shopUrl = safeUrl(window.BeaLuxeStore?.HOSTED_SHOP_URL, "#");
      productsContainer.innerHTML = `
        <div class="catalog-state-box">
          <div class="catalog-state-title">Unable to load catalog</div>
          <p class="catalog-state-desc">${esc(error || "Something went wrong while connecting to the store.")}</p>
          <div class="catalog-state-actions">
            <button type="button" class="btn-dark" id="retry-catalog-btn">Retry</button>
            <a href="${esc(shopUrl)}" target="_blank" rel="noopener noreferrer" class="btn-outline">Visit Hosted Store →</a>
          </div>
        </div>
      `;
      document.getElementById("retry-catalog-btn")?.addEventListener("click", () => {
        window.BeaLuxeStore?.retryCatalog();
      });
      return;
    }

    if (!Array.isArray(PRODUCTS) || PRODUCTS.length === 0) {
      const shopUrl = safeUrl(window.BeaLuxeStore?.HOSTED_SHOP_URL, "#");
      productsContainer.innerHTML = `
        <div class="catalog-state-box">
          <div class="catalog-state-title">No products available yet</div>
          <p class="catalog-state-desc">Our latest pieces are being updated. Please check back shortly or visit our hosted shop.</p>
          <div class="catalog-state-actions">
            <a href="${esc(shopUrl)}" target="_blank" rel="noopener noreferrer" class="btn-dark">Visit Hosted Store →</a>
          </div>
        </div>
      `;
      return;
    }

    let filtered = PRODUCTS.filter((item) => {
      const matchCat = activeCategory === "All" || item.category === activeCategory;
      const q = activeSearch.toLowerCase().trim();
      const matchSearch =
        q === "" ||
        item.name.toLowerCase().includes(q) ||
        (item.description || "").toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });

    if (activeCategory === "All" && activeSearch.trim() === "") {
      filtered = filtered
        .sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0))
        .slice(0, HOMEPAGE_LIMIT);
    } else if (filtered.length > HOMEPAGE_LIMIT && activeSearch.trim() === "") {
      filtered = filtered.slice(0, HOMEPAGE_LIMIT);
    }

    if (filtered.length === 0) {
      productsContainer.innerHTML = `
        <div class="catalog-state-box">
          <div class="catalog-state-title">No matching pieces found</div>
          <p class="catalog-state-desc">Try clearing your search or selecting another category.</p>
          <button type="button" class="btn-dark" id="reset-filter-btn">Reset filter</button>
        </div>
      `;
      document.getElementById("reset-filter-btn")?.addEventListener("click", () => {
        activeCategory = "All";
        activeSearch = "";
        if (searchInput) searchInput.value = "";
        updateActiveFilterBtn();
        renderProducts();
      });
      return;
    }

    productsContainer.innerHTML = filtered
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
              <a href="collections.html?category=${encodeURIComponent(item.category)}" class="product-cat-pill">${esc(item.category)}</a>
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

    // Re-observe dynamically rendered product cards for scroll-reveal
    const newRevealEls = productsContainer.querySelectorAll(".reveal-fade-up");
    if ("IntersectionObserver" in window) {
      const productObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("active");
              productObserver.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: "0px 0px -20px 0px" }
      );
      newRevealEls.forEach((el) => productObserver.observe(el));
    } else {
      newRevealEls.forEach((el) => el.classList.add("active"));
    }
  };

  // ======================================================================
  // 7. FILTER BUTTONS (Dynamic + Delegated)
  // ======================================================================
  const renderHomepageFilterPills = () => {
    if (!filterPillsWrap || typeof PRODUCTS === "undefined") return;
    const friendlyLabels = {
      "Fashion Accessories": "Accessories",
      "Kitchen Items": "Kitchen",
      "Household Items": "Household"
    };
    const seen = new Set();
    const categories = [];
    PRODUCTS.forEach((p) => {
      if (p.category && !seen.has(p.category)) {
        seen.add(p.category);
        categories.push([p.category, friendlyLabels[p.category] || p.category]);
      }
    });

    filterPillsWrap.innerHTML = [["All", "All"], ...categories]
      .map(
        ([cat, label]) =>
          `<button class="filter-btn${activeCategory === cat ? " active" : ""}" data-filter="${esc(cat)}">${esc(label)}</button>`
      )
      .join("");
  };

  const updateActiveFilterBtn = () => {
    document.querySelectorAll("#catalogue-filter-pills .filter-btn").forEach((btn) => {
      if (btn.getAttribute("data-filter") === activeCategory) {
        btn.classList.add("active");
      } else {
        btn.classList.remove("active");
      }
    });
  };

  if (filterPillsWrap) {
    filterPillsWrap.addEventListener("click", (e) => {
      const btn = e.target.closest(".filter-btn");
      if (!btn) return;
      activeCategory = btn.getAttribute("data-filter");
      updateActiveFilterBtn();
      renderProducts();
    });
  }

  // ======================================================================
  // 8. CATEGORY TILE CLICK HANDLERS (Navigate to Collections Page)
  // ======================================================================
  document.querySelectorAll(".cat-tile").forEach((tile) => {
    tile.addEventListener("click", () => {
      const cat = tile.getAttribute("data-cat");
      if (cat && cat !== "All") {
        window.location.href = `collections.html?category=${encodeURIComponent(cat)}`;
      } else {
        window.location.href = "collections.html";
      }
    });
  });

  // ======================================================================
  // 9. VIEW ALL LINK
  // ======================================================================
  if (viewAllBtn) {
    viewAllBtn.addEventListener("click", (e) => {
      // Let standard link navigation to collections.html take place
    });
  }

  // ======================================================================
  // 10. SEARCH INPUT
  // ======================================================================
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      activeSearch = e.target.value;
      renderProducts();
    });
  }

  // ======================================================================
  // 11. SMOOTH SCROLL FOR ALL ANCHOR LINKS
  // ======================================================================
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", function (e) {
      const targetId = this.getAttribute("href");
      if (targetId && targetId !== "#") {
        const target = document.querySelector(targetId);
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    });
  });

  // ======================================================================
  // 12. HERO BANNER SLIDESHOW
  // ======================================================================
  let activeHeroInterval = null;

  const initHeroSlider = () => {
    if (activeHeroInterval) {
      clearInterval(activeHeroInterval);
      activeHeroInterval = null;
    }

    const slides = document.querySelectorAll(".hero-slide");
    const dots = document.querySelectorAll(".slider-dot");
    const prevBtn = document.getElementById("hero-prev-btn");
    const nextBtn = document.getElementById("hero-next-btn");
    const sliderContainer = document.getElementById("hero-slider");

    if (!slides.length) return;

    let currentSlide = 0;
    const delayMs =
      Math.max(2, Number(window.BeaLuxeStore?.getConfig()?.hero?.autoplaySeconds) || 5) * 1000;

    const showSlide = (index) => {
      if (index < 0) index = slides.length - 1;
      if (index >= slides.length) index = 0;
      currentSlide = index;

      slides.forEach((slide, i) => {
        if (i === currentSlide) {
          slide.classList.add("active");
        } else {
          slide.classList.remove("active");
        }
      });

      dots.forEach((dot, i) => {
        if (i === currentSlide) {
          dot.classList.add("active");
        } else {
          dot.classList.remove("active");
        }
      });
    };

    const nextSlide = () => showSlide(currentSlide + 1);
    const prevSlide = () => showSlide(currentSlide - 1);

    if (nextBtn) {
      nextBtn.addEventListener("click", (e) => {
        e.preventDefault();
        nextSlide();
        resetAutoplay();
      });
    }

    if (prevBtn) {
      prevBtn.addEventListener("click", (e) => {
        e.preventDefault();
        prevSlide();
        resetAutoplay();
      });
    }

    dots.forEach((dot, i) => {
      dot.addEventListener("click", (e) => {
        e.preventDefault();
        showSlide(i);
        resetAutoplay();
      });
    });

    const startAutoplay = () => {
      if (activeHeroInterval) clearInterval(activeHeroInterval);
      activeHeroInterval = setInterval(nextSlide, delayMs);
    };

    const stopAutoplay = () => {
      if (activeHeroInterval) {
        clearInterval(activeHeroInterval);
        activeHeroInterval = null;
      }
    };

    const resetAutoplay = () => {
      stopAutoplay();
      startAutoplay();
    };

    if (sliderContainer && !sliderContainer.dataset.hoverBound) {
      sliderContainer.dataset.hoverBound = "true";
      sliderContainer.addEventListener("mouseenter", stopAutoplay);
      sliderContainer.addEventListener("mouseleave", startAutoplay);
    }

    startAutoplay();
  };

  // ======================================================================
  // INITIAL RENDER & LIVE CONFIG SYNC
  // ======================================================================
  renderHomepageFilterPills();
  initHeroSlider();
  renderProducts();

  window.addEventListener("bealuxe:store-updated", () => {
    renderHomepageFilterPills();
    initHeroSlider();
    renderProducts();
  });
});
