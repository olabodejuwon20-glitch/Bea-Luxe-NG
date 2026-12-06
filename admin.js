/**
 * Bea Luxe NG — Store Owner Admin Dashboard Engine
 * Handles Email+Password session auth, full catalog & storefront editing,
 * client-side WhatsApp screenshot cropping/compression, and atomic GitHub publishing.
 */

(() => {
  const DEFAULT_CATEGORIES = [
    'Unisex Wears',
    'Footwear',
    'Bags',
    'Perfumes',
    'Fashion Accessories',
    'Kitchen Items',
    'Household Items'
  ];

  const PASTEL_THEMES = [
    { value: 'card-peach', label: 'Soft Peach' },
    { value: 'card-yellow', label: 'Warm Yellow' },
    { value: 'card-mint', label: 'Fresh Mint' },
    { value: 'card-rose', label: 'Blush Rose' },
    { value: 'card-sand', label: 'Warm Sand' }
  ];

  const FALLBACK_IMG =
    'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=400&q=80';

  const state = {
    authenticated: false,
    email: '',
    mode: 'github-live',
    branch: 'main',
    commitSha: null,
    products: [],
    siteConfig: null,
    baselineProductsJson: '[]',
    baselineConfigJson: '{}',
    uploadedImages: new Map(), // "images/foo.jpg" -> { filename, base64, dataUrl }
    editingProductIndex: -1,
    activeTab: 'overview'
  };

  // =========================================================================
  // UTILITIES
  // =========================================================================
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function slugify(text) {
    return String(text || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || `item-${Date.now()}`;
  }

  function resolvePreviewSrc(imgPath) {
    if (!imgPath) return FALLBACK_IMG;
    const staged = state.uploadedImages.get(imgPath);
    if (staged && staged.dataUrl) return staged.dataUrl;
    return imgPath;
  }

  function showToast(msg) {
    const toast = document.getElementById('admin-toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove('show'), 3200);
  }

  function showGlobalBanner(type, html) {
    const el = document.getElementById('admin-global-banner');
    if (!el) return;
    el.className = `alert-box alert-${type}`;
    el.innerHTML = html;
    el.classList.remove('hidden');
  }

  function hideGlobalBanner() {
    const el = document.getElementById('admin-global-banner');
    if (el) el.classList.add('hidden');
  }

  function getUsedCategories() {
    const set = new Set(DEFAULT_CATEGORIES);
    for (const p of state.products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set);
  }

  function computeChangeStats() {
    const productsChanged = JSON.stringify(state.products) !== state.baselineProductsJson;
    const configChanged = JSON.stringify(state.siteConfig) !== state.baselineConfigJson;
    const stagedFiles = findReferencedUploads();
    let dirtyUnits = 0;
    if (productsChanged) dirtyUnits += 1;
    if (configChanged) dirtyUnits += 1;
    return {
      isDirty: productsChanged || configChanged || stagedFiles.length > 0,
      productsChanged,
      configChanged,
      stagedImageCount: stagedFiles.length,
      dirtyUnits
    };
  }

  function findReferencedUploads() {
    const referenced = new Set();
    for (const p of state.products) referenced.add(p.image);
    const cfg = state.siteConfig;
    if (cfg) {
      (cfg.hero?.slides || []).forEach((s) => referenced.add(s.image));
      (cfg.categoryCards || []).forEach((c) => referenced.add(c.image));
      (cfg.reviews || []).forEach((r) => referenced.add(r.avatar));
      if (cfg.story?.image) referenced.add(cfg.story.image);
    }

    const uploads = [];
    for (const [imgPath, fileObj] of state.uploadedImages.entries()) {
      if (referenced.has(imgPath)) {
        uploads.push({ filename: fileObj.filename, base64: fileObj.base64 });
      }
    }
    return uploads;
  }

  function markUpdated() {
    const stats = computeChangeStats();
    const badge = document.getElementById('admin-status-badge');
    const pubBtn = document.getElementById('btn-publish-changes');
    const tabCount = document.getElementById('tab-prod-count');

    if (tabCount) tabCount.textContent = String(state.products.length);

    if (badge) {
      if (stats.isDirty) {
        badge.textContent = 'Unsaved Changes';
        badge.classList.add('dirty');
      } else {
        badge.textContent = state.mode === 'local-preview' ? 'Local Preview' : 'Live Synced';
        badge.classList.remove('dirty');
      }
    }

    if (pubBtn) {
      pubBtn.disabled = !stats.isDirty;
      const changeParts = [];
      if (stats.productsChanged) changeParts.push('Products');
      if (stats.configChanged) changeParts.push('Settings');
      if (stats.stagedImageCount) changeParts.push(`${stats.stagedImageCount} Photo${stats.stagedImageCount > 1 ? 's' : ''}`);
      pubBtn.textContent = stats.isDirty ? `Publish Live (${changeParts.join(' + ')})` : 'Publish Live';
    }

    renderOverviewStats();
  }

  // =========================================================================
  // API CALLS & SESSION AUTH
  // =========================================================================
  async function apiJson(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      ...options
    });
    const text = await res.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { error: text || `HTTP ${res.status}` };
    }
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function bootstrapAuth() {
    const loginScreen = document.getElementById('admin-login-screen');
    const adminApp = document.getElementById('admin-app');
    const loginAlert = document.getElementById('login-alert');

    try {
      const data = await apiJson('/api/auth', { method: 'GET' });
      if (data.authenticated) {
        state.authenticated = true;
        state.email = data.email;
        loginScreen.classList.add('hidden');
        adminApp.classList.remove('hidden');
        await loadAdminState();
        return;
      }
    } catch (err) {
      if (err.status === 500 && loginAlert) {
        loginAlert.textContent = err.message;
        loginAlert.classList.remove('hidden');
      }
    }

    loginScreen.classList.remove('hidden');
    adminApp.classList.add('hidden');
  }

  async function loadAdminState() {
    try {
      const data = await apiJson('/api/admin-state', { method: 'GET' });
      state.mode = data.mode || 'github-live';
      state.branch = data.branch || 'main';
      state.commitSha = data.commitSha || null;
      state.products = Array.isArray(data.products) ? data.products : [];
      state.siteConfig = data.siteConfig || {};
      state.baselineProductsJson = JSON.stringify(state.products);
      state.baselineConfigJson = JSON.stringify(state.siteConfig);
      state.uploadedImages.clear();

      if (state.mode === 'local-preview') {
        showGlobalBanner(
          'warning',
          '<strong>Local Preview Mode:</strong> Add <code>GITHUB_TOKEN</code> in Vercel Environment Variables (or local <code>.env</code>) to publish live commits directly to GitHub.'
        );
      } else {
        hideGlobalBanner();
      }

      renderAll();
    } catch (err) {
      if (err.status === 401) {
        bootstrapAuth();
        return;
      }
      showGlobalBanner('error', `<strong>Unable to load live data:</strong> ${escapeHtml(err.message)}`);
    }
  }

  // =========================================================================
  // RENDERING SECTIONS
  // =========================================================================
  function renderAll() {
    renderOverviewStats();
    populateCategoryFilters();
    renderProductsList();
    renderHeroAndAnnouncement();
    renderCategoriesAndReviews();
    renderStoryAndContact();
    markUpdated();
  }

  function renderOverviewStats() {
    const grid = document.getElementById('overview-stats-grid');
    if (!grid || !state.siteConfig) return;

    const total = state.products.length;
    const availableCount = state.products.filter((p) => p.available !== false).length;
    const soldOutCount = total - availableCount;
    const featuredCount = state.products.filter((p) => Boolean(p.featured)).length;
    const activeSlides = (state.siteConfig.hero?.slides || []).filter((s) => s.active !== false).length;
    const pricesVisible = Boolean(state.siteConfig.display?.showPrices);

    grid.innerHTML = `
      <div class="stat-card">
        <div class="stat-label">Total Pieces</div>
        <div class="stat-value">${total}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">In Stock</div>
        <div class="stat-value" style="color: var(--admin-green);">${availableCount}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Sold Out</div>
        <div class="stat-value" style="color: ${soldOutCount > 0 ? 'var(--admin-red)' : 'var(--admin-muted)'};">${soldOutCount}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Homepage Featured</div>
        <div class="stat-value">${featuredCount}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Active Hero Slides</div>
        <div class="stat-value">${activeSlides}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Price Display</div>
        <div class="stat-value" style="font-size: 1.15rem; margin-top: 0.6rem; color: ${pricesVisible ? 'var(--admin-green)' : 'var(--admin-muted)'};">
          ${pricesVisible ? '₦ Prices Shown' : 'Hidden (Concierge)'}
        </div>
      </div>
    `;

    const priceToggle = document.getElementById('toggle-global-prices');
    const priceHint = document.getElementById('overview-price-hint');
    if (priceToggle) priceToggle.checked = pricesVisible;
    if (priceHint) {
      priceHint.textContent = pricesVisible
        ? 'Prices (₦) are currently displayed across product cards, detail pages, cart, and WhatsApp summaries.'
        : 'Currently hidden — customers view curated pieces and inquire via WhatsApp concierge.';
    }
  }

  function populateCategoryFilters() {
    const filterEl = document.getElementById('admin-prod-cat-filter');
    if (!filterEl) return;
    const prev = filterEl.value || 'All';
    const cats = getUsedCategories();
    filterEl.innerHTML =
      `<option value="All">All Categories (${state.products.length})</option>` +
      cats
        .map((c) => {
          const count = state.products.filter((p) => p.category === c).length;
          return `<option value="${escapeHtml(c)}">${escapeHtml(c)} (${count})</option>`;
        })
        .join('');
    filterEl.value = cats.includes(prev) ? prev : 'All';
  }

  function renderProductsList() {
    const container = document.getElementById('admin-products-list');
    if (!container) return;

    const search = (document.getElementById('admin-prod-search')?.value || '').trim().toLowerCase();
    const catFilter = document.getElementById('admin-prod-cat-filter')?.value || 'All';
    const statusFilter = document.getElementById('admin-prod-status-filter')?.value || 'all';

    const indexed = state.products
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        if (catFilter !== 'All' && item.category !== catFilter) return false;
        const isAvailable = item.available !== false;
        if (statusFilter === 'available' && !isAvailable) return false;
        if (statusFilter === 'soldout' && isAvailable) return false;
        if (statusFilter === 'featured' && !item.featured) return false;
        if (search) {
          const blob = `${item.name} ${item.id} ${item.category} ${item.description || ''}`.toLowerCase();
          if (!blob.includes(search)) return false;
        }
        return true;
      });

    if (indexed.length === 0) {
      container.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 2.5rem 1rem; color: var(--admin-muted);">
          No products match this filter. Try clearing your search or add a new item.
        </div>
      `;
      return;
    }

    container.innerHTML = indexed
      .map(({ item, idx }) => {
        const isAvailable = item.available !== false;
        const priceStr = item.price ? `₦${Number(item.price).toLocaleString()}` : 'No price set';
        return `
          <div class="admin-product-item">
            <div class="admin-product-top">
              <img
                class="admin-product-thumb"
                src="${escapeHtml(resolvePreviewSrc(item.image))}"
                alt="${escapeHtml(item.name)}"
                onerror="this.src='${FALLBACK_IMG}'"
              >
              <div class="admin-product-meta">
                <div class="admin-product-name">${escapeHtml(item.name)}</div>
                <div style="display: flex; flex-wrap: wrap; gap: 0.35rem; margin-bottom: 0.35rem;">
                  <span class="admin-pill">${escapeHtml(item.category)}</span>
                  <span class="admin-pill ${isAvailable ? 'available' : 'soldout'}">
                    ${isAvailable ? 'Available' : 'Sold Out'}
                  </span>
                  ${item.featured ? '<span class="admin-pill featured">★ Featured</span>' : ''}
                </div>
                <div style="font-size: 0.78rem; color: var(--admin-muted);">
                  Stored price: <strong>${escapeHtml(priceStr)}</strong>
                </div>
              </div>
            </div>

            <div class="admin-product-controls">
              <div style="display: flex; gap: 0.35rem; flex-wrap: wrap;">
                <button type="button" class="btn btn-secondary btn-sm" data-action="toggle-stock" data-index="${idx}">
                  ${isAvailable ? 'Mark Sold Out' : 'Mark Available'}
                </button>
                <button type="button" class="btn btn-secondary btn-sm" data-action="toggle-featured" data-index="${idx}">
                  ${item.featured ? 'Unfeature' : 'Feature'}
                </button>
              </div>
              <div style="display: flex; gap: 0.35rem;">
                <button type="button" class="btn btn-primary btn-sm" data-action="edit-product" data-index="${idx}">Edit</button>
                <button type="button" class="btn btn-danger btn-sm" data-action="delete-product" data-index="${idx}">Delete</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderHeroAndAnnouncement() {
    const cfg = state.siteConfig;
    if (!cfg) return;
    const ann = cfg.announcement || {};
    const hero = cfg.hero || {};

    document.getElementById('ann-enabled').checked = ann.enabled !== false;
    document.getElementById('ann-text').value = ann.text || '';
    document.getElementById('ann-link-text').value = ann.linkText || '';
    document.getElementById('ann-link-url').value = ann.linkUrl || '';

    const activeTheme = ann.theme || 'crimson';
    document.querySelectorAll('#ann-theme-swatches .theme-swatch-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.theme === activeTheme);
    });

    document.getElementById('hero-kicker').value = hero.kicker || '';
    document.getElementById('hero-autoplay').value = hero.autoplaySeconds || 5;
    document.getElementById('hero-headline').value = hero.headline || '';
    document.getElementById('hero-desc').value = hero.description || '';
    document.getElementById('hero-cta-primary').value = hero.primaryCtaText || '';
    document.getElementById('hero-cta-secondary').value = hero.secondaryCtaText || '';

    const slidesContainer = document.getElementById('admin-hero-slides-list');
    const slides = hero.slides || [];
    const productOptionsHtml =
      '<option value="">No linked product</option>' +
      state.products
        .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`)
        .join('');

    slidesContainer.innerHTML = slides
      .map((slide, idx) => {
        return `
          <div class="repeater-card">
            <img
              class="repeater-preview-img"
              src="${escapeHtml(resolvePreviewSrc(slide.image))}"
              alt="${escapeHtml(slide.alt || 'Hero slide')}"
              onerror="this.src='${FALLBACK_IMG}'"
            >
            <div>
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.65rem; flex-wrap: wrap; gap: 0.5rem;">
                <strong style="font-size: 0.92rem;">Slide ${idx + 1}</strong>
                <div style="display: flex; gap: 0.4rem; align-items: center; flex-wrap: wrap;">
                  <label style="font-size: 0.78rem; display: inline-flex; align-items: center; gap: 0.35rem; cursor: pointer;">
                    <input type="checkbox" data-slide-field="active" data-index="${idx}" ${slide.active !== false ? 'checked' : ''}>
                    Active
                  </label>
                  <button type="button" class="btn btn-secondary btn-sm" data-slide-action="up" data-index="${idx}" ${idx === 0 ? 'disabled' : ''}>↑</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-slide-action="down" data-index="${idx}" ${idx === slides.length - 1 ? 'disabled' : ''}>↓</button>
                  <button type="button" class="btn btn-danger btn-sm" data-slide-action="delete" data-index="${idx}">Delete</button>
                </div>
              </div>

              <div class="form-grid-2">
                <div class="form-group" style="margin-bottom: 0.65rem;">
                  <label class="form-label">Badge Caption</label>
                  <input type="text" class="form-input" data-slide-field="badgeText" data-index="${idx}" value="${escapeHtml(slide.badgeText || '')}">
                </div>
                <div class="form-group" style="margin-bottom: 0.65rem;">
                  <label class="form-label">Linked Product (Optional)</label>
                  <select class="form-select" data-slide-field="linkedProductId" data-index="${idx}">
                    ${productOptionsHtml}
                  </select>
                </div>
              </div>

              <div style="display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap;">
                <input type="text" class="form-input" style="flex: 1; min-width: 180px;" data-slide-field="image" data-index="${idx}" value="${escapeHtml(slide.image || '')}" placeholder="Image URL or uploaded filename">
                <button type="button" class="btn btn-secondary btn-sm" data-slide-action="upload" data-index="${idx}">Upload &amp; Crop Photo</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    slides.forEach((slide, idx) => {
      const sel = slidesContainer.querySelector(`select[data-slide-field="linkedProductId"][data-index="${idx}"]`);
      if (sel) sel.value = slide.linkedProductId || '';
    });
  }

  function renderCategoriesAndReviews() {
    const cfg = state.siteConfig;
    if (!cfg) return;

    const catsContainer = document.getElementById('admin-category-cards-list');
    const cards = cfg.categoryCards || [];
    const availableCats = getUsedCategories();

    catsContainer.innerHTML = cards
      .map((card, idx) => {
        const catOptions = availableCats
          .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
          .join('');
        const themeOptions = PASTEL_THEMES
          .map((t) => `<option value="${escapeHtml(t.value)}">${escapeHtml(t.label)}</option>`)
          .join('');

        return `
          <div class="repeater-card">
            <img
              class="repeater-preview-img"
              src="${escapeHtml(resolvePreviewSrc(card.image))}"
              alt="${escapeHtml(card.title)}"
              onerror="this.src='${FALLBACK_IMG}'"
            >
            <div>
              <div class="form-grid-2">
                <div class="form-group" style="margin-bottom: 0.65rem;">
                  <label class="form-label">Card Title</label>
                  <input type="text" class="form-input" data-catcard-field="title" data-index="${idx}" value="${escapeHtml(card.title || '')}">
                </div>
                <div class="form-group" style="margin-bottom: 0.65rem;">
                  <label class="form-label">Items Count Badge</label>
                  <input type="text" class="form-input" data-catcard-field="countLabel" data-index="${idx}" value="${escapeHtml(card.countLabel || '')}" placeholder="e.g. 120+ Items">
                </div>
              </div>
              <div class="form-grid-2">
                <div class="form-group" style="margin-bottom: 0.65rem;">
                  <label class="form-label">Filter Target Category</label>
                  <select class="form-select" data-catcard-field="category" data-index="${idx}">${catOptions}</select>
                </div>
                <div class="form-group" style="margin-bottom: 0.65rem;">
                  <label class="form-label">Card Pastel Color</label>
                  <select class="form-select" data-catcard-field="theme" data-index="${idx}">${themeOptions}</select>
                </div>
              </div>
              <div style="display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap;">
                <input type="text" class="form-input" style="flex: 1; min-width: 180px;" data-catcard-field="image" data-index="${idx}" value="${escapeHtml(card.image || '')}">
                <button type="button" class="btn btn-secondary btn-sm" data-catcard-upload="${idx}">Upload &amp; Crop Photo</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    cards.forEach((card, idx) => {
      const catSel = catsContainer.querySelector(`select[data-catcard-field="category"][data-index="${idx}"]`);
      const themeSel = catsContainer.querySelector(`select[data-catcard-field="theme"][data-index="${idx}"]`);
      if (catSel) catSel.value = card.category || 'Unisex Wears';
      if (themeSel) themeSel.value = card.theme || 'card-peach';
    });

    const revContainer = document.getElementById('admin-reviews-list');
    const reviews = cfg.reviews || [];
    revContainer.innerHTML = reviews
      .map((rev, idx) => {
        return `
          <div class="repeater-card">
            <img
              class="repeater-preview-img"
              style="border-radius: 50%;"
              src="${escapeHtml(resolvePreviewSrc(rev.avatar))}"
              alt="${escapeHtml(rev.name)}"
              onerror="this.src='${FALLBACK_IMG}'"
            >
            <div>
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.65rem; flex-wrap: wrap; gap: 0.5rem;">
                <strong style="font-size: 0.92rem;">Review #${idx + 1}</strong>
                <div style="display: flex; gap: 0.5rem; align-items: center;">
                  <label style="font-size: 0.78rem; display: inline-flex; align-items: center; gap: 0.35rem; cursor: pointer;">
                    <input type="checkbox" data-rev-field="verified" data-index="${idx}" ${rev.verified !== false ? 'checked' : ''}>
                    Verified Buyer Badge
                  </label>
                  <button type="button" class="btn btn-danger btn-sm" data-rev-delete="${idx}">Delete</button>
                </div>
              </div>

              <div class="form-grid-2">
                <div class="form-group" style="margin-bottom: 0.65rem;">
                  <label class="form-label">Customer Name</label>
                  <input type="text" class="form-input" data-rev-field="name" data-index="${idx}" value="${escapeHtml(rev.name || '')}">
                </div>
                <div class="form-group" style="margin-bottom: 0.65rem;">
                  <label class="form-label">Date &amp; Stars</label>
                  <div style="display: flex; gap: 0.5rem;">
                    <input type="text" class="form-input" data-rev-field="date" data-index="${idx}" value="${escapeHtml(rev.date || '')}" placeholder="Dec 12, 2024">
                    <select class="form-select" style="width: 100px;" data-rev-field="rating" data-index="${idx}">
                      <option value="5">5 ★</option>
                      <option value="4">4 ★</option>
                      <option value="3">3 ★</option>
                    </select>
                  </div>
                </div>
              </div>

              <div class="form-group" style="margin-bottom: 0.65rem;">
                <label class="form-label">Customer Quote</label>
                <textarea class="form-textarea" style="min-height: 68px;" data-rev-field="quote" data-index="${idx}">${escapeHtml(rev.quote || '')}</textarea>
              </div>

              <div style="display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap;">
                <input type="text" class="form-input" style="flex: 1; min-width: 180px;" data-rev-field="avatar" data-index="${idx}" value="${escapeHtml(rev.avatar || '')}" placeholder="Avatar image URL">
                <button type="button" class="btn btn-secondary btn-sm" data-rev-upload="${idx}">Upload Avatar</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    reviews.forEach((rev, idx) => {
      const sel = revContainer.querySelector(`select[data-rev-field="rating"][data-index="${idx}"]`);
      if (sel) sel.value = String(rev.rating || 5);
    });
  }

  function renderStoryAndContact() {
    const cfg = state.siteConfig;
    if (!cfg) return;
    const c = cfg.contact || {};
    const s = cfg.story || {};

    document.getElementById('contact-wa-1').value = c.primaryWhatsapp || '';
    document.getElementById('contact-phone-1').value = c.primaryPhoneDisplay || '';
    document.getElementById('contact-wa-2').value = c.secondaryWhatsapp || '';
    document.getElementById('contact-phone-2').value = c.secondaryPhoneDisplay || '';
    document.getElementById('contact-hours').value = c.hours || '';
    document.getElementById('contact-cta-kicker').value = c.ctaKicker || '';
    document.getElementById('contact-cta-title').value = c.ctaTitle || '';
    document.getElementById('contact-cta-desc').value = c.ctaDesc || '';

    document.getElementById('story-kicker').value = s.kicker || '';
    document.getElementById('story-title').value = s.title || '';
    document.getElementById('story-p1').value = (s.paragraphs && s.paragraphs[0]) || '';
    document.getElementById('story-p2').value = (s.paragraphs && s.paragraphs[1]) || '';
    document.getElementById('story-img-url').value = s.image || '';
    document.getElementById('story-img-preview').src = resolvePreviewSrc(s.image || '');
  }

  // =========================================================================
  // PRODUCT ADD/EDIT MODAL
  // =========================================================================
  function openProductModal(index = -1) {
    state.editingProductIndex = index;
    const isEdit = index >= 0;
    const item = isEdit
      ? state.products[index]
      : {
          id: '',
          name: '',
          category: 'Unisex Wears',
          description: '',
          price: null,
          available: true,
          featured: true,
          image: ''
        };

    document.getElementById('product-modal-title').textContent = isEdit ? `Edit: ${item.name}` : 'Add New Product';

    const catSelect = document.getElementById('prod-category');
    const cats = getUsedCategories();
    catSelect.innerHTML =
      cats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('') +
      '<option value="__custom__">+ Create New Category...</option>';

    catSelect.value = cats.includes(item.category) ? item.category : cats[0];
    document.getElementById('prod-custom-cat-wrap').classList.add('hidden');
    document.getElementById('prod-custom-cat').value = '';

    document.getElementById('prod-name').value = item.name || '';
    document.getElementById('prod-id').value = item.id || '';
    document.getElementById('prod-id').dataset.manual = isEdit ? 'true' : 'false';
    document.getElementById('prod-price').value = item.price !== null && item.price !== undefined ? item.price : '';
    document.getElementById('prod-desc').value = item.description || '';
    document.getElementById('prod-image').value = item.image || '';
    document.getElementById('prod-img-preview').src = resolvePreviewSrc(item.image || '');
    document.getElementById('prod-available').checked = item.available !== false;
    document.getElementById('prod-featured').checked = Boolean(item.featured);

    document.getElementById('product-modal').classList.remove('hidden');
  }

  function closeProductModal() {
    document.getElementById('product-modal').classList.add('hidden');
  }

  // =========================================================================
  // CLIENT-SIDE CANVAS IMAGE CROPPER & COMPRESSOR
  // =========================================================================
  const cropperState = {
    img: null,
    scale: 1,
    ratio: 'free', // 'free' | number (width / height)
    rect: { x: 0, y: 0, w: 0, h: 0 }, // canvas pixel coordinates
    dragging: false,
    startX: 0,
    startY: 0,
    suggestedSlug: 'upload',
    onApply: null
  };

  function pickAndCropImage({ ratio = 'free', suggestedSlug = 'photo', onApply }) {
    const picker = document.getElementById('hidden-image-picker');
    picker.value = '';
    picker.onchange = () => {
      const file = picker.files && picker.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => openCropperWithImage(img, ratio, suggestedSlug, onApply);
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    };
    picker.click();
  }

  function openCropperWithImage(img, ratio, suggestedSlug, onApply) {
    cropperState.img = img;
    cropperState.ratio = ratio;
    cropperState.suggestedSlug = slugify(suggestedSlug || 'photo');
    cropperState.onApply = onApply;

    const canvas = document.getElementById('cropper-canvas');
    const maxW = 540;
    const maxH = 440;
    const scale = Math.min(maxW / img.width, maxH / img.height, 1);
    cropperState.scale = scale;

    canvas.width = Math.max(120, Math.round(img.width * scale));
    canvas.height = Math.max(120, Math.round(img.height * scale));

    document.querySelectorAll('.crop-ratio-btn').forEach((btn) => {
      btn.classList.toggle('active', String(btn.dataset.ratio) === String(ratio));
    });

    resetCropRect();
    document.getElementById('cropper-modal').classList.remove('hidden');
  }

  function resetCropRect() {
    const canvas = document.getElementById('cropper-canvas');
    if (cropperState.ratio === 'free') {
      cropperState.rect = { x: 0, y: 0, w: canvas.width, h: canvas.height };
    } else {
      const targetRatio = Number(cropperState.ratio) || 1;
      let w = canvas.width;
      let h = Math.round(w / targetRatio);
      if (h > canvas.height) {
        h = canvas.height;
        w = Math.round(h * targetRatio);
      }
      cropperState.rect = {
        x: Math.round((canvas.width - w) / 2),
        y: Math.round((canvas.height - h) / 2),
        w,
        h
      };
    }
    drawCropperCanvas();
  }

  function drawCropperCanvas() {
    const canvas = document.getElementById('cropper-canvas');
    const ctx = canvas.getContext('2d');
    const { img, rect } = cropperState;
    if (!img || !ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    // Darken exterior regions around selection box cleanly
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.fillRect(0, 0, canvas.width, rect.y);
    ctx.fillRect(0, rect.y + rect.h, canvas.width, canvas.height - (rect.y + rect.h));
    ctx.fillRect(0, rect.y, rect.x, rect.h);
    ctx.fillRect(rect.x + rect.w, rect.y, canvas.width - (rect.x + rect.w), rect.h);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(rect.x + 1, rect.y + 1, Math.max(1, rect.w - 2), Math.max(1, rect.h - 2));
    ctx.setLineDash([]);

    const realW = Math.round(rect.w / cropperState.scale);
    const realH = Math.round(rect.h / cropperState.scale);
    const label = document.getElementById('crop-dimensions-label');
    if (label) label.textContent = `Output crop: ${realW} × ${realH} px`;
  }

  function setupCropperEvents() {
    const canvas = document.getElementById('cropper-canvas');

    const getCanvasCoords = (evt) => {
      const bounds = canvas.getBoundingClientRect();
      const x = ((evt.clientX - bounds.left) / bounds.width) * canvas.width;
      const y = ((evt.clientY - bounds.top) / bounds.height) * canvas.height;
      return {
        x: Math.max(0, Math.min(canvas.width, x)),
        y: Math.max(0, Math.min(canvas.height, y))
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      const pt = getCanvasCoords(e);
      cropperState.dragging = true;
      cropperState.startX = pt.x;
      cropperState.startY = pt.y;
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!cropperState.dragging) return;
      const pt = getCanvasCoords(e);
      let x = Math.min(cropperState.startX, pt.x);
      let y = Math.min(cropperState.startY, pt.y);
      let w = Math.abs(pt.x - cropperState.startX);
      let h = Math.abs(pt.y - cropperState.startY);

      if (cropperState.ratio !== 'free') {
        const targetRatio = Number(cropperState.ratio) || 1;
        h = w / targetRatio;
        if (y + h > canvas.height) {
          h = canvas.height - y;
          w = h * targetRatio;
        }
      }

      if (w >= 16 && h >= 16) {
        cropperState.rect = {
          x: Math.round(x),
          y: Math.round(y),
          w: Math.round(Math.min(w, canvas.width - x)),
          h: Math.round(Math.min(h, canvas.height - y))
        };
        drawCropperCanvas();
      }
    });

    const endDrag = () => {
      cropperState.dragging = false;
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    document.querySelectorAll('.crop-ratio-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        cropperState.ratio = btn.dataset.ratio === 'free' ? 'free' : Number(btn.dataset.ratio);
        document.querySelectorAll('.crop-ratio-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        resetCropRect();
      });
    });

    document.getElementById('crop-reset-btn').addEventListener('click', resetCropRect);

    const closeCrop = () => document.getElementById('cropper-modal').classList.add('hidden');
    document.getElementById('close-cropper-modal').addEventListener('click', closeCrop);
    document.getElementById('cancel-cropper-modal').addEventListener('click', closeCrop);

    document.getElementById('apply-crop-btn').addEventListener('click', () => {
      const { img, rect, scale, suggestedSlug, onApply } = cropperState;
      if (!img) return;

      const srcX = Math.max(0, Math.round(rect.x / scale));
      const srcY = Math.max(0, Math.round(rect.y / scale));
      const srcW = Math.max(10, Math.round(rect.w / scale));
      const srcH = Math.max(10, Math.round(rect.h / scale));

      const maxDim = 1200;
      const outScale = Math.min(maxDim / srcW, maxDim / srcH, 1);
      const outW = Math.max(10, Math.round(srcW * outScale));
      const outH = Math.max(10, Math.round(srcH * outScale));

      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const outCtx = outCanvas.getContext('2d');
      outCtx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, outW, outH);

      const dataUrl = outCanvas.toDataURL('image/jpeg', 0.86);
      const base64 = dataUrl.split(',')[1];
      const suffix = Date.now().toString(36).slice(-5);
      const filename = `${slugify(suggestedSlug).slice(0, 50)}-${suffix}.jpg`;
      const relPath = `images/${filename}`;

      state.uploadedImages.set(relPath, { filename, base64, dataUrl });
      closeCrop();
      if (typeof onApply === 'function') onApply(relPath, dataUrl);
      markUpdated();
      showToast('Photo cropped & ready to publish!');
    });
  }

  // =========================================================================
  // EVENT WIRING
  // =========================================================================
  function bindEvents() {
    // Login form
    document.getElementById('toggle-login-pw').addEventListener('click', (e) => {
      const pwInput = document.getElementById('login-password');
      const isHidden = pwInput.type === 'password';
      pwInput.type = isHidden ? 'text' : 'password';
      e.currentTarget.textContent = isHidden ? 'Hide' : 'Show';
    });

    document.getElementById('admin-login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('login-submit-btn');
      const alertBox = document.getElementById('login-alert');
      alertBox.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Signing in...';

      try {
        await apiJson('/api/auth', {
          method: 'POST',
          body: JSON.stringify({
            email: document.getElementById('login-email').value,
            password: document.getElementById('login-password').value
          })
        });
        document.getElementById('login-password').value = '';
        await bootstrapAuth();
      } catch (err) {
        alertBox.textContent = err.message;
        alertBox.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Sign In to Dashboard';
      }
    });

    // Logout
    document.getElementById('btn-admin-logout').addEventListener('click', async () => {
      await apiJson('/api/auth', { method: 'DELETE' });
      state.authenticated = false;
      bootstrapAuth();
    });

    // Navigation Tabs
    const switchTab = (tabName) => {
      state.activeTab = tabName;
      document.querySelectorAll('.admin-tab-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.tab === tabName);
      });
      document.querySelectorAll('.admin-tab-panel').forEach((panel) => {
        panel.classList.toggle('hidden', panel.id !== `tab-${tabName}`);
      });
    };

    document.querySelectorAll('.admin-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.querySelectorAll('[data-jump-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.jumpTab));
    });

    // Overview quick controls & exports
    document.getElementById('quick-add-product').addEventListener('click', () => {
      switchTab('products');
      openProductModal(-1);
    });

    document.getElementById('btn-add-product').addEventListener('click', () => openProductModal(-1));

    document.getElementById('toggle-global-prices').addEventListener('change', (e) => {
      if (!state.siteConfig.display) state.siteConfig.display = { currencySymbol: '₦' };
      state.siteConfig.display.showPrices = e.target.checked;
      markUpdated();
      showToast(e.target.checked ? 'Prices enabled (ready to publish)' : 'Prices hidden (ready to publish)');
    });

    const downloadJson = (filename, obj) => {
      const blob = new Blob([JSON.stringify(obj, null, 2) + '\n'], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    };

    document.getElementById('btn-export-products').addEventListener('click', () => {
      downloadJson('products.json', state.products);
    });
    document.getElementById('btn-export-config').addEventListener('click', () => {
      downloadJson('site-config.json', state.siteConfig);
    });
    document.getElementById('btn-reload-remote').addEventListener('click', async () => {
      if (computeChangeStats().isDirty && !confirm('Discard unsaved edits and reload saved data?')) return;
      await loadAdminState();
      showToast('Reloaded latest data.');
    });

    // Product Filters & List Delegation
    ['admin-prod-search', 'admin-prod-cat-filter', 'admin-prod-status-filter'].forEach((id) => {
      document.getElementById(id).addEventListener('input', renderProductsList);
      document.getElementById(id).addEventListener('change', renderProductsList);
    });

    document.getElementById('admin-products-list').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const idx = Number(btn.dataset.index);
      const item = state.products[idx];
      if (!item) return;

      switch (btn.dataset.action) {
        case 'toggle-stock':
          item.available = item.available === false;
          renderProductsList();
          markUpdated();
          break;
        case 'toggle-featured':
          item.featured = !item.featured;
          renderProductsList();
          markUpdated();
          break;
        case 'edit-product':
          openProductModal(idx);
          break;
        case 'delete-product':
          if (confirm(`Remove "${item.name}" from your catalog?`)) {
            state.products.splice(idx, 1);
            populateCategoryFilters();
            renderProductsList();
            markUpdated();
            showToast('Product removed from draft.');
          }
          break;
      }
    });

    // Product Modal Controls
    document.getElementById('close-product-modal').addEventListener('click', closeProductModal);
    document.getElementById('cancel-product-modal').addEventListener('click', closeProductModal);

    document.getElementById('prod-category').addEventListener('change', (e) => {
      document.getElementById('prod-custom-cat-wrap').classList.toggle('hidden', e.target.value !== '__custom__');
    });

    document.getElementById('prod-name').addEventListener('input', (e) => {
      const idEl = document.getElementById('prod-id');
      if (idEl.dataset.manual !== 'true') {
        idEl.value = slugify(e.target.value);
      }
    });

    document.getElementById('prod-id').addEventListener('input', (e) => {
      e.target.dataset.manual = 'true';
    });

    document.getElementById('prod-image').addEventListener('input', (e) => {
      document.getElementById('prod-img-preview').src = resolvePreviewSrc(e.target.value);
    });

    document.getElementById('btn-upload-prod-img').addEventListener('click', () => {
      const slugHint = document.getElementById('prod-name').value || document.getElementById('prod-id').value || 'product';
      pickAndCropImage({
        ratio: 1,
        suggestedSlug: slugHint,
        onApply: (relPath, dataUrl) => {
          document.getElementById('prod-image').value = relPath;
          document.getElementById('prod-img-preview').src = dataUrl;
        }
      });
    });

    document.getElementById('product-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const catVal = document.getElementById('prod-category').value;
      const finalCategory =
        catVal === '__custom__' ? document.getElementById('prod-custom-cat').value.trim() : catVal;
      if (!finalCategory) {
        alert('Please enter a category name.');
        return;
      }

      let finalId = slugify(document.getElementById('prod-id').value || document.getElementById('prod-name').value);
      const isEdit = state.editingProductIndex >= 0;

      // Ensure unique slug ID
      const conflictIdx = state.products.findIndex((p) => p.id === finalId);
      if (conflictIdx !== -1 && conflictIdx !== state.editingProductIndex) {
        finalId = `${finalId}-${Date.now().toString(36).slice(-4)}`;
      }

      const priceRaw = document.getElementById('prod-price').value.trim();
      const parsedPrice = priceRaw === '' ? null : Number(priceRaw);

      const nextObj = {
        id: finalId,
        name: document.getElementById('prod-name').value.trim(),
        category: finalCategory,
        description: document.getElementById('prod-desc').value.trim(),
        price: Number.isFinite(parsedPrice) ? parsedPrice : null,
        available: document.getElementById('prod-available').checked,
        featured: document.getElementById('prod-featured').checked,
        image: document.getElementById('prod-image').value.trim()
      };

      if (isEdit) {
        state.products[state.editingProductIndex] = nextObj;
      } else {
        state.products.unshift(nextObj);
      }

      closeProductModal();
      populateCategoryFilters();
      renderProductsList();
      renderHeroAndAnnouncement();
      markUpdated();
      showToast(isEdit ? 'Product updated in draft.' : 'New product added to top of catalog.');
    });

    // Announcement & Hero inputs
    document.getElementById('ann-enabled').addEventListener('change', (e) => {
      state.siteConfig.announcement.enabled = e.target.checked;
      markUpdated();
    });
    document.getElementById('ann-text').addEventListener('input', (e) => {
      state.siteConfig.announcement.text = e.target.value;
      markUpdated();
    });
    document.getElementById('ann-link-text').addEventListener('input', (e) => {
      state.siteConfig.announcement.linkText = e.target.value;
      markUpdated();
    });
    document.getElementById('ann-link-url').addEventListener('input', (e) => {
      state.siteConfig.announcement.linkUrl = e.target.value;
      markUpdated();
    });

    document.getElementById('ann-theme-swatches').addEventListener('click', (e) => {
      const btn = e.target.closest('.theme-swatch-btn');
      if (!btn) return;
      state.siteConfig.announcement.theme = btn.dataset.theme;
      document.querySelectorAll('#ann-theme-swatches .theme-swatch-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      markUpdated();
    });

    document.getElementById('hero-kicker').addEventListener('input', (e) => {
      state.siteConfig.hero.kicker = e.target.value;
      markUpdated();
    });
    document.getElementById('hero-autoplay').addEventListener('input', (e) => {
      state.siteConfig.hero.autoplaySeconds = Math.max(2, Number(e.target.value) || 5);
      markUpdated();
    });
    document.getElementById('hero-headline').addEventListener('input', (e) => {
      state.siteConfig.hero.headline = e.target.value;
      markUpdated();
    });
    document.getElementById('hero-desc').addEventListener('input', (e) => {
      state.siteConfig.hero.description = e.target.value;
      markUpdated();
    });
    document.getElementById('hero-cta-primary').addEventListener('input', (e) => {
      state.siteConfig.hero.primaryCtaText = e.target.value;
      markUpdated();
    });
    document.getElementById('hero-cta-secondary').addEventListener('input', (e) => {
      state.siteConfig.hero.secondaryCtaText = e.target.value;
      markUpdated();
    });

    document.getElementById('btn-add-slide').addEventListener('click', () => {
      const slides = state.siteConfig.hero.slides;
      slides.push({
        id: `slide-${Date.now().toString(36)}`,
        image: FALLBACK_IMG,
        alt: 'Bea Luxe NG Feature',
        badgeText: `Slide ${slides.length + 1} • New Arrival`,
        linkedProductId: '',
        active: true
      });
      renderHeroAndAnnouncement();
      markUpdated();
    });

    const heroListEl = document.getElementById('admin-hero-slides-list');
    heroListEl.addEventListener('input', (e) => {
      const field = e.target.dataset.slideField;
      if (!field) return;
      const idx = Number(e.target.dataset.index);
      const slide = state.siteConfig.hero.slides[idx];
      if (!slide) return;
      slide[field] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (field === 'image') {
        const imgEl = heroListEl.querySelectorAll('.repeater-preview-img')[idx];
        if (imgEl) imgEl.src = resolvePreviewSrc(e.target.value);
      }
      markUpdated();
    });

    heroListEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-slide-action]');
      if (!btn) return;
      const idx = Number(btn.dataset.index);
      const slides = state.siteConfig.hero.slides;
      const action = btn.dataset.slideAction;

      if (action === 'up' && idx > 0) {
        [slides[idx - 1], slides[idx]] = [slides[idx], slides[idx - 1]];
        renderHeroAndAnnouncement();
        markUpdated();
      } else if (action === 'down' && idx < slides.length - 1) {
        [slides[idx + 1], slides[idx]] = [slides[idx], slides[idx + 1]];
        renderHeroAndAnnouncement();
        markUpdated();
      } else if (action === 'delete') {
        if (slides.length <= 1) {
          alert('Keep at least 1 hero slide on the homepage.');
          return;
        }
        slides.splice(idx, 1);
        renderHeroAndAnnouncement();
        markUpdated();
      } else if (action === 'upload') {
        pickAndCropImage({
          ratio: 1.15,
          suggestedSlug: `hero-slide-${idx + 1}`,
          onApply: (relPath) => {
            slides[idx].image = relPath;
            renderHeroAndAnnouncement();
          }
        });
      }
    });

    // Category Cards
    const catListEl = document.getElementById('admin-category-cards-list');
    catListEl.addEventListener('input', (e) => {
      const field = e.target.dataset.catcardField;
      if (!field) return;
      const idx = Number(e.target.dataset.index);
      const card = state.siteConfig.categoryCards[idx];
      if (!card) return;
      card[field] = e.target.value;
      if (field === 'image') {
        const imgEl = catListEl.querySelectorAll('.repeater-preview-img')[idx];
        if (imgEl) imgEl.src = resolvePreviewSrc(e.target.value);
      }
      markUpdated();
    });

    catListEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-catcard-upload]');
      if (!btn) return;
      const idx = Number(btn.dataset.catcardUpload);
      const card = state.siteConfig.categoryCards[idx];
      pickAndCropImage({
        ratio: 1,
        suggestedSlug: `category-${card?.title || idx + 1}`,
        onApply: (relPath) => {
          card.image = relPath;
          renderCategoriesAndReviews();
        }
      });
    });

    // Reviews
    document.getElementById('btn-add-review').addEventListener('click', () => {
      state.siteConfig.reviews.unshift({
        name: 'New Customer',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
        date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        rating: 5,
        verified: true,
        quote: '"Lovely pieces and quick WhatsApp delivery!"'
      });
      renderCategoriesAndReviews();
      markUpdated();
    });

    const revListEl = document.getElementById('admin-reviews-list');
    revListEl.addEventListener('input', (e) => {
      const field = e.target.dataset.revField;
      if (!field) return;
      const idx = Number(e.target.dataset.index);
      const rev = state.siteConfig.reviews[idx];
      if (!rev) return;
      rev[field] =
        e.target.type === 'checkbox'
          ? e.target.checked
          : field === 'rating'
            ? Number(e.target.value)
            : e.target.value;
      if (field === 'avatar') {
        const imgEl = revListEl.querySelectorAll('.repeater-preview-img')[idx];
        if (imgEl) imgEl.src = resolvePreviewSrc(e.target.value);
      }
      markUpdated();
    });

    revListEl.addEventListener('click', (e) => {
      const delBtn = e.target.closest('button[data-rev-delete]');
      if (delBtn) {
        const idx = Number(delBtn.dataset.revDelete);
        state.siteConfig.reviews.splice(idx, 1);
        renderCategoriesAndReviews();
        markUpdated();
        return;
      }
      const upBtn = e.target.closest('button[data-rev-upload]');
      if (upBtn) {
        const idx = Number(upBtn.dataset.revUpload);
        const rev = state.siteConfig.reviews[idx];
        pickAndCropImage({
          ratio: 1,
          suggestedSlug: `review-${rev?.name || idx + 1}`,
          onApply: (relPath) => {
            rev.avatar = relPath;
            renderCategoriesAndReviews();
          }
        });
      }
    });

    // Story & Contact inputs
    const contactMap = [
      ['contact-wa-1', 'primaryWhatsapp'],
      ['contact-phone-1', 'primaryPhoneDisplay'],
      ['contact-wa-2', 'secondaryWhatsapp'],
      ['contact-phone-2', 'secondaryPhoneDisplay'],
      ['contact-hours', 'hours'],
      ['contact-cta-kicker', 'ctaKicker'],
      ['contact-cta-title', 'ctaTitle'],
      ['contact-cta-desc', 'ctaDesc']
    ];
    contactMap.forEach(([domId, key]) => {
      document.getElementById(domId).addEventListener('input', (e) => {
        state.siteConfig.contact[key] = e.target.value;
        markUpdated();
      });
    });

    document.getElementById('story-kicker').addEventListener('input', (e) => {
      state.siteConfig.story.kicker = e.target.value;
      markUpdated();
    });
    document.getElementById('story-title').addEventListener('input', (e) => {
      state.siteConfig.story.title = e.target.value;
      markUpdated();
    });
    document.getElementById('story-p1').addEventListener('input', (e) => {
      if (!Array.isArray(state.siteConfig.story.paragraphs)) state.siteConfig.story.paragraphs = ['', ''];
      state.siteConfig.story.paragraphs[0] = e.target.value;
      markUpdated();
    });
    document.getElementById('story-p2').addEventListener('input', (e) => {
      if (!Array.isArray(state.siteConfig.story.paragraphs)) state.siteConfig.story.paragraphs = ['', ''];
      state.siteConfig.story.paragraphs[1] = e.target.value;
      markUpdated();
    });
    document.getElementById('story-img-url').addEventListener('input', (e) => {
      state.siteConfig.story.image = e.target.value;
      document.getElementById('story-img-preview').src = resolvePreviewSrc(e.target.value);
      markUpdated();
    });
    document.getElementById('btn-upload-story-img').addEventListener('click', () => {
      pickAndCropImage({
        ratio: 1,
        suggestedSlug: 'bea-luxe-story',
        onApply: (relPath, dataUrl) => {
          state.siteConfig.story.image = relPath;
          document.getElementById('story-img-url').value = relPath;
          document.getElementById('story-img-preview').src = dataUrl;
        }
      });
    });

    // Publish Flow
    const openPublishModal = () => {
      const stats = computeChangeStats();
      const parts = [];
      if (stats.productsChanged) parts.push(`Catalog (${state.products.length} products)`);
      if (stats.configChanged) parts.push('Store configuration & content');
      if (stats.stagedImageCount) parts.push(`${stats.stagedImageCount} newly uploaded image(s)`);

      document.getElementById('publish-summary-box').innerHTML =
        `<strong>Ready to publish to GitHub (${escapeHtml(state.branch)}):</strong><br>${escapeHtml(parts.join(' • '))}`;
      document.getElementById('publish-commit-msg').value = `chore(admin): update ${parts.join(', ')}`.slice(0, 100);
      document.getElementById('publish-error-box').classList.add('hidden');
      document.getElementById('publish-modal').classList.remove('hidden');
    };

    const closePublishModal = () => document.getElementById('publish-modal').classList.add('hidden');
    document.getElementById('btn-publish-changes').addEventListener('click', openPublishModal);
    document.getElementById('close-publish-modal').addEventListener('click', closePublishModal);
    document.getElementById('cancel-publish-modal').addEventListener('click', closePublishModal);

    document.getElementById('confirm-publish-btn').addEventListener('click', async () => {
      const btn = document.getElementById('confirm-publish-btn');
      const errBox = document.getElementById('publish-error-box');
      errBox.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Publishing to GitHub...';

      try {
        const result = await apiJson('/api/publish', {
          method: 'POST',
          body: JSON.stringify({
            products: state.products,
            siteConfig: state.siteConfig,
            uploadedImages: findReferencedUploads(),
            commitMessage: document.getElementById('publish-commit-msg').value.trim()
          })
        });

        state.baselineProductsJson = JSON.stringify(state.products);
        state.baselineConfigJson = JSON.stringify(state.siteConfig);
        state.uploadedImages.clear();
        state.commitSha = result.commitSha;

        closePublishModal();
        renderAll();
        showGlobalBanner(
          'success',
          `<strong>Published to GitHub!</strong> Commit <code>${escapeHtml((result.commitSha || '').slice(0, 7))}</code> pushed. Vercel is rebuilding the live site now (usually live in ~20–30 seconds).`
        );
        showToast('Changes committed & pushed!');
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Confirm & Publish to GitHub';
      }
    });

    window.addEventListener('beforeunload', (e) => {
      if (state.authenticated && computeChangeStats().isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  // Initialize
  document.addEventListener('DOMContentLoaded', () => {
    setupCropperEvents();
    bindEvents();
    bootstrapAuth();
  });
})();
