// Shared navigation for the homepage, collection and product pages.
(() => {
  const menu = document.querySelector('#mobile-drawer');
  const toggle = document.querySelector('#mobile-toggle');
  const header = document.querySelector('.site-header');
  const phone = matchMedia('(max-width: 1024px)');
  toggle.setAttribute('aria-controls', menu.id);

  function measureHeader() {
    document.documentElement.style.setProperty('--header-height', header.offsetHeight + 'px');
  }
  new ResizeObserver(measureHeader).observe(header);
  measureHeader();

  function setMenu(open) {
    toggle.setAttribute('aria-expanded', String(open));
    menu.inert = !open;
    menu.classList.toggle('open', open);
    toggle.classList.toggle('open', open);
    document.body.classList.toggle('menu-open', open);
  }
  setMenu(false);
  toggle.addEventListener('click', () => setMenu(menu.inert));
  phone.addEventListener('change', () => setMenu(false));
  document.addEventListener('click', event => {
    if (!menu.inert && !toggle.contains(event.target) &&
        (!menu.contains(event.target) || event.target.closest("a"))) setMenu(false);
  });
  document.addEventListener('focusin', event => {
    if (!menu.inert && !menu.contains(event.target) && !toggle.contains(event.target)) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    const dialog = document.querySelector(".rec-modal-overlay.open") || document.querySelector(".cart-drawer.open");
    if (dialog && event.key === "Tab") {
      const controls = [...dialog.querySelectorAll("button:enabled, a[href]")].filter(el => el.offsetWidth);
      const first = controls[0], last = controls.at(-1);
      if (!dialog.contains(document.activeElement) || document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    if (event.key !== 'Escape') return;
    if (document.querySelector('.rec-modal-overlay.open')) BeaLuxeCart.closeRecommendationModal();
    else if (document.querySelector('.cart-drawer.open')) BeaLuxeCart.closeDrawer();
    else if (!menu.inert) {
      setMenu(false);
      toggle.focus();
    }
  });
  document.querySelectorAll('.search-input-box').forEach(input => {
    input.type = 'search';
    input.setAttribute('aria-label', 'Search products');
  });
  document.querySelectorAll('.filter-pills').forEach(group => {
    const sync = () => group.querySelectorAll('.filter-btn').forEach(button => {
      const active = button.classList.contains('active');
      button.setAttribute('aria-pressed', String(active));
      if (active && group.scrollWidth > group.clientWidth) {
        const x = button.getBoundingClientRect().left - group.getBoundingClientRect().left;
        if (x < 0 || x + button.offsetWidth > group.clientWidth) {
          group.scrollLeft += x - (group.clientWidth - button.offsetWidth) / 2;
        }
      }
    });
    sync();
    new MutationObserver(sync).observe(group, {subtree:true, childList:true, attributeFilter:['class']});
  });
})();
