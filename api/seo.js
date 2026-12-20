// Server-render the public catalogue for search engines, link previews and first paint.
// The browser still checks current inventory through the GoBase SDK before ordering.
const fs = require('node:fs');
const path = require('node:path');
const template = fs.readFileSync(path.join(process.cwd(), 'product.html'), 'utf8');
const origin = 'https://bealuxe-ng.vercel.app';
const catalog = 'https://gobase-silk.vercel.app/api/catalog/930ffb61-a144-43e0-9a5f-18aedc888368';
const productUrl = id => origin + '/products/' + encodeURIComponent(id);
const escape = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');

function render(product) {
  const url = productUrl(product.id);
  const name = product.title || product.name;
  const title = name + ' | Bea Luxe NG';
  const description = product.description || 'Shop ' + name + ' from Bea Luxe NG with delivery across Nigeria.';
  const summary = description.slice(0, 160);
  const images = (product.images || []).filter(src => typeof src === 'string' && /^https:\/\//.test(src));
  const image = images[0] || origin + '/images/unavailable.svg';
  const price = product.sale ?? product.price;
  const available = product.available !== false && product.stock !== 0 &&
    (!product.variants?.length || product.variants.some(v => v.available !== false && v.stock !== 0));
  const schema = {
    '@context':'https://schema.org', '@type':'Product', name, description, url,
    image: images, category: product.category, sku: product.source_id || product.id
  };
  let priceText = 'Ask for pricing';
  if (Number.isFinite(price) && /^[A-Z]{3}$/.test(product.currency)) {
    schema.offers = {
      '@type':'Offer', url, price, priceCurrency:product.currency,
      availability:'https://schema.org/' + (available ? 'InStock' : 'OutOfStock'),
      seller:{'@type':'Organization', name:'Bea Luxe NG'}
    };
    priceText = new Intl.NumberFormat('en-NG', {style:'currency',currency:product.currency}).format(price);
  }
  const head = `<base href="/">
  <title>${escape(title)}</title>
  <meta name="description" content="${escape(summary)}">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="product">
  <meta property="og:site_name" content="Bea Luxe NG">
  <meta property="og:title" content="${escape(title)}">
  <meta property="og:description" content="${escape(summary)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${escape(image)}">
  <script type="application/ld+json">${JSON.stringify(schema).replaceAll('<','\\u003c')}</script>`;
  const preview = `<div class="product-detail-grid" data-preview>
    <div class="product-gallery-main"><img fetchpriority="high" src="${escape(image)}" alt="${escape(name)}"></div>
    <div><a href="/collections.html">Collections</a>
      <h1 class="product-detail-title">${escape(name)}</h1>
      <p>${escape(priceText)} · ${available ? 'Available' : 'Sold out'}</p>
      <p>${escape(description)}</p>
    </div></div>`;
  return template.replace(/<title>[\s\S]*?(?=<meta name="twitter:card")/, () => head + '\n  ')
    .replace('<body>', () => `<body data-product-id="${escape(product.id)}">`)
    .replace('<!-- Rendered dynamically by product.js -->', () => preview);
}

module.exports = async (req,res) => {
  const {id, sitemap} = req.query;
  try {
    const response = await fetch(catalog, {signal:AbortSignal.timeout(5000)});
    if (!response.ok) throw Error('Catalogue unavailable');
    const {products} = await response.json();
    if (!Array.isArray(products)) throw Error('Invalid catalogue');
    let content;
    if (sitemap === '1' && !id) {
      const urls = [origin+'/',origin+'/collections.html',...products.map(p => productUrl(p.id))];
      content = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + urls.map(url => '<url><loc>'+escape(url)+'</loc></url>').join('\n') + '\n</urlset>';
      res.setHeader('Content-Type','application/xml; charset=utf-8');
    } else {
      const item = products.find(p => p.id === id);
      if (!item) {
        res.writeHead(404, {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
        return res.end('<title>Product unavailable | Bea Luxe NG</title><h1>Product unavailable</h1><a href="/collections.html">Browse all collections</a>');
      }
      content = render(item);
      res.setHeader('Content-Type','text/html; charset=utf-8');
    }
    res.setHeader('Cache-Control','public, max-age=0, must-revalidate');
    res.setHeader('Vercel-CDN-Cache-Control','s-maxage=120, stale-while-revalidate=300');
    res.end(content);
  } catch (err) {
    console.error('Catalogue preview failed',err.message);
    res.setHeader('Cache-Control','no-store');
    if (id) {
      res.writeHead(307,{Location:'/product.html?id='+encodeURIComponent(id)});
      return res.end();
    }
    res.writeHead(503,{'Retry-After':'60'});
    res.end('Catalogue temporarily unavailable');
  }
};
