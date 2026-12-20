/**
 * Bea Luxe NG — Live Storefront Configuration & GoBase Catalog Loader
 * Connects to GoBase (via gobase-client.js ES module) for live products
 * and loads site-config.json for editorial sections, preserving layout & styles.
 */

window.PRODUCTS = [];

window.BeaLuxeStore = (() => {
  const HOSTED_SHOP_URL = 'https://gobase-silk.vercel.app/shop/930ffb61-a144-43e0-9a5f-18aedc888368';

  const DEFAULT_CONFIG = {
    display: { showPrices: true, currencySymbol: '₦' },
    announcement: {
      enabled: true,
      text: '🎄 Merry Christmas & Happy Holidays to all our customers — Thank you for buying from Bea Luxe NG! ✨',
      linkText: '',
      linkUrl: '',
      theme: 'crimson'
    },
    contact: {
      primaryWhatsapp: '2348162040699',
      primaryPhoneDisplay: '0816 204 0699',
      secondaryWhatsapp: '2348159495250',
      secondaryPhoneDisplay: '0815 949 5250',
      hours: 'Monday – Saturday: 9:00am – 6:00pm'
    }
  };

  let currentConfig = DEFAULT_CONFIG;
  let catalogStatus = 'loading'; // 'loading' | 'ready' | 'error'
  let catalogError = null;

  const THEME_STYLES = {
    crimson: 'linear-gradient(90deg, #991b1b 0%, #b91c1c 50%, #991b1b 100%)',
    forest: 'linear-gradient(90deg, #0e2017 0%, #163024 50%, #0e2017 100%)',
    gold: 'linear-gradient(90deg, #876831 0%, #a58345 50%, #876831 100%)',
    obsidian: 'linear-gradient(90deg, #111827 0%, #1f2937 50%, #111827 100%)'
  };

  const CURRENCY_SYMBOLS = {
    NGN: '₦',
    USD: '$',
    GBP: '£',
    EUR: '€',
    CAD: 'CA$',
    GHS: '₵',
    KES: 'KSh ',
    ZAR: 'R'
  };

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeUrl(url, fallback = '#') {
    const raw = String(url || '').trim();
    if (!raw) return fallback;
    if (raw.startsWith('#') || raw.startsWith('http://') || raw.startsWith('https://')) {
      return raw;
    }
    if (raw.startsWith('/') && !raw.startsWith('//')) {
      return raw;
    }
    if (/^[a-z0-9][a-z0-9/_\-.?=&%]*$/i.test(raw)) return raw;
    return fallback;
  }

  function formatMoney(amount, currencyCode) {
    if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) {
      return '';
    }
    const num = Number(amount);
    const code = String(currencyCode || 'NGN').trim();
    const upper = code.toUpperCase();
    const symbol = CURRENCY_SYMBOLS[upper] || (code.length <= 3 && !/^[A-Z]{3}$/.test(code) ? code : `${code} `);
    return `${symbol}${num.toLocaleString()}`;
  }

  function applyGlobalDisplay(cfg) {
    const showPrices = cfg.display ? cfg.display.showPrices !== false : true;
    document.body.classList.toggle('show-prices', showPrices);
    document.body.dataset.showPrices = showPrices ? 'true' : 'false';
  }

  function applyAnnouncement(cfg) {
    const annEl = document.querySelector('.header-announcement');
    if (!annEl || !cfg.announcement) return;

    const ann = cfg.announcement;
    if (ann.enabled === false) {
      annEl.style.display = 'none';
      return;
    }

    annEl.style.display = 'flex';
    annEl.style.background = THEME_STYLES[ann.theme] || THEME_STYLES.crimson;

    const linkHtml =
      ann.linkText && ann.linkUrl
        ? ` <a href="${escapeHtml(sanitizeUrl(ann.linkUrl))}" style="color: #ffffff; text-decoration: underline; margin-left: 0.35rem;">${escapeHtml(ann.linkText)}</a>`
        : '';

    annEl.innerHTML = `<span>${escapeHtml(ann.text || '')}${linkHtml}</span>`;
  }

  function applyContactInfo(cfg) {
    const c = cfg.contact;
    if (!c) return;

    const primaryWa = String(c.primaryWhatsapp || '2348162040699').replace(/[^0-9]/g, '');
    const secondaryWa = String(c.secondaryWhatsapp || '2348159495250').replace(/[^0-9]/g, '');

    document.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href') || '';
      if (href.startsWith('https://wa.me/2348162040699')) {
        a.setAttribute('href', href.replace('2348162040699', primaryWa));
      } else if (href.startsWith('https://wa.me/2348159495250')) {
        a.setAttribute('href', href.replace('2348159495250', secondaryWa));
      } else if (href === 'tel:+2348162040699') {
        a.setAttribute('href', `tel:+${primaryWa}`);
        if (/^(\+?234|0\d{2,3})/.test(a.textContent.trim())) {
          a.textContent = a.textContent.includes('+234')
            ? `+${primaryWa.slice(0, 3)} ${c.primaryPhoneDisplay?.replace(/^0/, '') || primaryWa.slice(3)}`
            : (c.primaryPhoneDisplay || primaryWa);
        }
      } else if (href === 'tel:+2348159495250') {
        a.setAttribute('href', `tel:+${secondaryWa}`);
        if (/^(\+?234|0\d{2,3})/.test(a.textContent.trim())) {
          a.textContent = c.secondaryPhoneDisplay || secondaryWa;
        }
      }
    });

    document.querySelectorAll('.btn-cta-call').forEach((btn) => {
      if (/\d{3}/.test(btn.textContent)) {
        btn.textContent = `Call ${c.primaryPhoneDisplay || primaryWa}`;
      }
    });

    document.querySelectorAll('.site-footer div').forEach((div) => {
      if (div.children.length === 0 && div.textContent.includes('Monday')) {
        if (c.hours) div.textContent = c.hours;
      }
    });

    const ctaBanner = document.querySelector('#contact .cta-banner-card');
    if (ctaBanner) {
      const kicker = ctaBanner.querySelector('.cta-kicker');
      const title = ctaBanner.querySelector('.cta-title');
      const desc = ctaBanner.querySelector('.cta-desc');
      if (kicker && c.ctaKicker) kicker.textContent = c.ctaKicker;
      if (title && c.ctaTitle) title.textContent = c.ctaTitle;
      if (desc && c.ctaDesc) desc.textContent = c.ctaDesc;
    }
  }

  // The published catalogue determines destinations and counts. Preserve
  // editorial ordering, colours and imagery for unambiguous category cards.
  function renderCategories() {
    const grid = document.querySelector('.category-cards-grid');
    if (!grid || catalogStatus !== 'ready') return;
    const groups = new Map();
    const cards = currentConfig.categoryCards || [];
    for (const card of cards) groups.set(card.category, []);
    for (const product of window.PRODUCTS) {
      if (!groups.has(product.category)) groups.set(product.category, []);
      groups.get(product.category).push(product);
    }
    const tiles = [];
    for (const [category, items] of groups) {
      if (!items.length) continue;
      const matches = cards.filter(card => card.category === category);
      const card = matches.length === 1 ? matches[0] : null;
      const photo = card?.image || items.find(item => item.image)?.image;
      const tile = document.createElement('a');
      tile.className = 'category-visual-card cat-tile ' + (matches[0]?.theme || 'card-sand');
      tile.href = 'collections.html?category=' + encodeURIComponent(category);
      const label = card?.title || (category === 'Clothings' ? 'Clothing' : category);
      tile.innerHTML = `
        <div class="category-card-img-wrap"></div>
        <div class="category-card-info">
          <span class="category-card-title">${escapeHtml(label)}</span>
          <span class="category-card-count">${items.length} ${items.length === 1 ? 'piece' : 'pieces'}</span>
        </div>`;
      if (photo) {
        const image = new Image();
        image.alt = '';
        image.loading = 'lazy';
        image.className = 'category-card-img';
        image.onerror = () => image.parentElement.hidden = true;
        image.src = sanitizeUrl(photo, '');
        tile.firstElementChild.append(image);
      } else tile.firstElementChild.hidden = true;
      tiles.push(tile);
    }
    if (tiles.length) grid.replaceChildren(...tiles);
  }

  function updateCatalogCounters() {
    const total = Array.isArray(window.PRODUCTS) ? window.PRODUCTS.length : 0;
    const distinctCats = new Set((window.PRODUCTS || []).map((p) => p.category).filter(Boolean));
    const viewAllBtn = document.getElementById('view-all-prod-btn');
    const exploreTitle = document.querySelector('.explore-title');

    if (viewAllBtn) {
      viewAllBtn.textContent = total > 0 ? `View All ${total} Pieces →` : 'View Full Collection →';
    }
    if (exploreTitle) {
      exploreTitle.textContent =
        total > 0
          ? `Explore All ${total} Pieces Across ${distinctCats.size || 1} ${distinctCats.size === 1 ? 'Category' : 'Categories'}`
          : 'Explore Our Curated Collection';
    }
  }

  function applyHomepageSections(cfg) {
    const heroSection = document.getElementById('home');
    if (heroSection && cfg.hero) {
      const h = cfg.hero;
      const kicker = heroSection.querySelector('.hero-kicker');
      const title = heroSection.querySelector('.hero-title');
      const desc = heroSection.querySelector('.hero-desc');
      const primaryBtn = heroSection.querySelector('.hero-btn-row .btn-dark span:first-child');
      const secondaryBtn = heroSection.querySelector('.hero-btn-row .btn-outline');

      if (kicker && h.kicker) kicker.textContent = h.kicker;
      if (title && h.headline) {
        title.innerHTML = escapeHtml(h.headline).replace(/\r?\n/g, '<br>');
      }
      if (desc && h.description) desc.textContent = h.description;
      if (primaryBtn && h.primaryCtaText) primaryBtn.textContent = h.primaryCtaText;
      if (secondaryBtn && h.secondaryCtaText) secondaryBtn.textContent = h.secondaryCtaText;

      const slider = document.getElementById('hero-slider');
      const activeSlides = (h.slides || []).filter((s) => s.active !== false);
      if (slider && activeSlides.length > 0) {
        const slidesHtml = activeSlides
          .map((slide, idx) => {
            const imgTag = `<img ${idx === 0 ? 'fetchpriority="high" src' : 'decoding="async" data-src'}="${escapeHtml(sanitizeUrl(slide.image, ''))}" alt="${escapeHtml(slide.alt || slide.badgeText || 'Bea Luxe NG Feature')}">`;
            const innerContent = slide.linkedProductId
              ? `<a href="product.html?id=${encodeURIComponent(slide.linkedProductId)}" style="display:block;width:100%;height:100%;">${imgTag}</a>`
              : imgTag;
            return `
              <div class="hero-slide${idx === 0 ? ' active' : ''}" data-slide="${idx}">
                <div class="hero-inner-photo">
                  ${innerContent}
                  ${
                    slide.badgeText
                      ? `<div class="hero-slide-badge"><span class="badge-dot"></span><span>${escapeHtml(slide.badgeText)}</span></div>`
                      : ''
                  }
                </div>
              </div>
            `;
          })
          .join('');

        const dotsHtml = activeSlides
          .map(
            (_, idx) =>
              `<button class="slider-dot${idx === 0 ? ' active' : ''}" data-dot="${idx}" aria-label="Go to slide ${idx + 1}"></button>`
          )
          .join('');

        slider.innerHTML = `
          ${slidesHtml}
          <div class="hero-slider-nav">
            <button class="hero-nav-arrow" id="hero-prev-btn" aria-label="Previous Slide">‹</button>
            <div class="hero-slider-dots" id="hero-dots">${dotsHtml}</div>
            <button class="hero-nav-arrow" id="hero-next-btn" aria-label="Next Slide">›</button>
          </div>
        `;
      }
    }

    updateCatalogCounters();

    const storySection = document.getElementById('about');
    if (storySection && cfg.story) {
      const s = cfg.story;
      const kicker = storySection.querySelector('.section-kicker');
      const title = storySection.querySelector('.story-title');
      const paras = storySection.querySelector('.story-paragraphs');
      const img = storySection.querySelector('.story-photo-box img');

      if (kicker && s.kicker) kicker.textContent = s.kicker;
      if (title && s.title) title.textContent = s.title;
      if (paras && Array.isArray(s.paragraphs)) {
        paras.innerHTML = s.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('');
      }
      if (img && s.image) {
        img.src = sanitizeUrl(s.image, '');
        if (s.imageAlt) img.alt = s.imageAlt;
      }
    }

    const reviewsGrid = document.querySelector('#reviews .reviews-grid');
    if (reviewsGrid && Array.isArray(cfg.reviews) && cfg.reviews.length > 0) {
      const starSvg =
        '<svg viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>';
      reviewsGrid.innerHTML = cfg.reviews
        .map((rev, idx) => {
          const starsCount = Math.max(1, Math.min(5, Number(rev.rating) || 5));
          const delayClass = `delay-${(idx % 4) + 1}`;
          return `
            <div class="popular-review-card reveal-fade-up active ${delayClass}">
              <div class="review-card-top">
                <img loading="lazy" decoding="async" class="review-avatar" src="${escapeHtml(sanitizeUrl(rev.avatar, ''))}" alt="${escapeHtml(rev.name)}">
                <div class="review-user-info">
                  <span class="review-user-name">${escapeHtml(rev.name)}</span>
                  ${
                    rev.verified !== false
                      ? `<span class="review-badge-verified">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="20 6 9 17 4 12"></polyline></svg>
                          Verified Buyer
                        </span>`
                      : ''
                  }
                  <span class="review-date">${escapeHtml(rev.date || '')}</span>
                </div>
              </div>
              <div class="review-stars-row" aria-label="${starsCount} out of 5 stars">
                ${starSvg.repeat(starsCount)}
              </div>
              <p class="popular-review-text">${escapeHtml(rev.quote || '')}</p>
            </div>
          `;
        })
        .join('');
    }
  }

  function emitUpdate() {
    window.dispatchEvent(
      new CustomEvent('bealuxe:store-updated', {
        detail: {
          status: catalogStatus,
          error: catalogError,
          products: window.PRODUCTS,
          siteConfig: currentConfig
        }
      })
    );
  }

  async function loadGoBaseCatalog(forceReload = false) {
    catalogStatus = 'loading';
    catalogError = null;
    emitUpdate();

    try {
      if (!window.BeaLuxeGoBase || typeof window.BeaLuxeGoBase.loadProducts !== 'function') {
        throw new Error('GoBase storefront client failed to initialize.');
      }
      const products = forceReload
        ? await window.BeaLuxeGoBase.reload()
        : await window.BeaLuxeGoBase.loadProducts();

      window.PRODUCTS.length = 0;
      window.PRODUCTS.push(...products);
      catalogStatus = 'ready';
      renderCategories();
      catalogError = null;
    } catch (err) {
      window.PRODUCTS.length = 0;
      catalogStatus = 'error';
      catalogError = err && err.message ? err.message : 'Unable to load products from catalog.';
      console.error('BeaLuxeStore GoBase load error:', err);
    }

    updateCatalogCounters();
    emitUpdate();
    return window.PRODUCTS;
  }

  async function hydrateFromLive() {
    // 1. Load site configuration (announcement, hero, reviews, story, contact)
    try {
      const cfgRes = await fetch('data/site-config.json');
      if (cfgRes.ok) {
        const liveConfig = await cfgRes.json();
        if (liveConfig && typeof liveConfig === 'object') {
          currentConfig = {
            ...DEFAULT_CONFIG,
            ...liveConfig,
            display: { ...DEFAULT_CONFIG.display, ...(liveConfig.display || {}), showPrices: true }
          };
        }
      }
    } catch (err) {
      console.warn('BeaLuxeStore: using default site-config.', err);
    }

    applyGlobalDisplay(currentConfig);
    applyAnnouncement(currentConfig);
    applyContactInfo(currentConfig);
    applyHomepageSections(currentConfig);

    // 2. Load GoBase catalog products
    await loadGoBaseCatalog(false);
    return currentConfig;
  }

  const ready =
    document.readyState === 'loading'
      ? new Promise((resolve) => {
          document.addEventListener('DOMContentLoaded', () => hydrateFromLive().then(resolve));
        })
      : hydrateFromLive();

  return {
    ready,
    HOSTED_SHOP_URL,
    escapeHtml,
    sanitizeUrl,
    formatMoney,
    getConfig: () => currentConfig,
    getCatalogStatus: () => ({ status: catalogStatus, error: catalogError }),
    retryCatalog: () => loadGoBaseCatalog(true),
    shouldShowPrices: () => (currentConfig.display ? currentConfig.display.showPrices !== false : true),
    getCurrencySymbol: () => (currentConfig.display && currentConfig.display.currencySymbol) || '₦',
    getPrimaryWhatsapp: () => String(currentConfig.contact?.primaryWhatsapp || '2348162040699').replace(/[^0-9]/g, '')
  };
})();
