/**
 * GitHub Repository Sync & Atomic Multi-File Commit Helper
 * Zero external dependencies — uses native global fetch.
 */

const fs = require('fs');
const path = require('path');

const DEFAULT_OWNER = 'olabodejuwon20-glitch';
const DEFAULT_REPO = 'Bea-Luxe-NG';
const DEFAULT_BRANCH = 'main';
const SAFE_IMAGE_NAME_RE = /^[a-z0-9][a-z0-9-_]{1,80}\.(jpg|jpeg|png|webp)$/i;
const MAX_SINGLE_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB binary limit per image

function getRepoConfig(env = process.env) {
  return {
    token: (env.GITHUB_TOKEN || '').trim(),
    owner: (env.GITHUB_OWNER || DEFAULT_OWNER).trim(),
    repo: (env.GITHUB_REPO || DEFAULT_REPO).trim(),
    branch: (env.GITHUB_BRANCH || DEFAULT_BRANCH).trim()
  };
}

function makeGitHubHeaders(token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Bea-Luxe-NG-Admin',
    'X-GitHub-Api-Version': '2022-11-28'
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function githubRequest(url, options, fetchImpl = fetch) {
  const res = await fetchImpl(url, options);
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }

  if (!res.ok) {
    const err = new Error(
      (data && data.message) ? `GitHub API (${res.status}): ${data.message}` : `GitHub API error (${res.status})`
    );
    err.statusCode = res.status;
    err.details = data;
    throw err;
  }
  return data;
}

/**
 * Format products array into the fallback products.js script so static script stays synced.
 */
function formatProductsJs(products) {
  const serialized = JSON.stringify(products, null, 2);
  return (
    `/**\n` +
    ` * Bea Luxe NG - Complete Curated Product Database\n` +
    ` * Total ${products.length} Curated Lifestyle Pieces\n` +
    ` * (Synced via Bea Luxe Admin Portal)\n` +
    ` */\n\n` +
    `const PRODUCTS = ${serialized};\n`
  );
}

/**
 * Validate products and siteConfig payloads before committing.
 */
function validatePublishPayload({ products, siteConfig, uploadedImages = [] }) {
  if (!Array.isArray(products) || products.length === 0) {
    const err = new Error('Products list must be a non-empty array.');
    err.statusCode = 400;
    throw err;
  }

  const seenIds = new Set();
  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    if (!p || typeof p !== 'object') {
      const err = new Error(`Product at index ${i} is invalid.`);
      err.statusCode = 400;
      throw err;
    }
    const id = String(p.id || '').trim();
    const name = String(p.name || '').trim();
    const category = String(p.category || '').trim();
    if (!id || !/^[a-z0-9][a-z0-9-_]{1,90}$/i.test(id)) {
      const err = new Error(`Product "${name || i}" has an invalid ID slug: "${id}".`);
      err.statusCode = 400;
      throw err;
    }
    if (seenIds.has(id)) {
      const err = new Error(`Duplicate product ID detected: "${id}".`);
      err.statusCode = 400;
      throw err;
    }
    seenIds.add(id);

    if (!name) {
      const err = new Error(`Product "${id}" must have a name.`);
      err.statusCode = 400;
      throw err;
    }
    if (!category) {
      const err = new Error(`Product "${name}" must have a category.`);
      err.statusCode = 400;
      throw err;
    }
  }

  if (!siteConfig || typeof siteConfig !== 'object' || Array.isArray(siteConfig)) {
    const err = new Error('siteConfig must be a valid JSON object.');
    err.statusCode = 400;
    throw err;
  }

  if (!Array.isArray(uploadedImages)) {
    const err = new Error('uploadedImages must be an array.');
    err.statusCode = 400;
    throw err;
  }

  const validatedImages = uploadedImages.map((img) => {
    const filename = String(img && img.filename ? img.filename : '').trim();
    if (!SAFE_IMAGE_NAME_RE.test(filename)) {
      const err = new Error(`Invalid uploaded image filename: "${filename}".`);
      err.statusCode = 400;
      throw err;
    }
    let b64 = String(img.base64 || '').trim();
    const prefixIdx = b64.indexOf(',');
    if (b64.startsWith('data:') && prefixIdx !== -1) {
      b64 = b64.slice(prefixIdx + 1);
    }
    if (!b64 || !/^[A-Za-z0-9+/=\s]+$/.test(b64)) {
      const err = new Error(`Invalid base64 payload for image "${filename}".`);
      err.statusCode = 400;
      throw err;
    }
    const cleanB64 = b64.replace(/\s+/g, '');
    const byteSize = Buffer.from(cleanB64, 'base64').length;
    if (byteSize > MAX_SINGLE_IMAGE_BYTES) {
      const err = new Error(`Image "${filename}" exceeds the 2 MB maximum size.`);
      err.statusCode = 413;
      throw err;
    }
    return {
      path: `images/${filename}`,
      base64: cleanB64
    };
  });

  return { validatedImages };
}

/**
 * Fetch latest data/products.json and data/site-config.json directly from GitHub main branch
 * (or local disk in offline non-Vercel dev mode when GITHUB_TOKEN is unset).
 */
async function fetchRepoState(env = process.env, fetchImpl = fetch) {
  const cfg = getRepoConfig(env);

  if (!cfg.token && env.VERCEL !== '1') {
    const rootDir = path.resolve(__dirname, '..', '..');
    const products = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'products.json'), 'utf8'));
    const siteConfig = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'site-config.json'), 'utf8'));
    return {
      mode: 'local-preview',
      branch: cfg.branch,
      commitSha: null,
      products,
      siteConfig
    };
  }

  if (!cfg.token) {
    const err = new Error('GITHUB_TOKEN environment variable is missing in Vercel.');
    err.statusCode = 500;
    throw err;
  }

  const headers = makeGitHubHeaders(cfg.token);
  const baseUrl = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}`;

  const refData = await githubRequest(`${baseUrl}/git/ref/heads/${cfg.branch}`, { headers }, fetchImpl);
  const commitSha = refData.object.sha;

  const [prodFile, configFile] = await Promise.all([
    githubRequest(`${baseUrl}/contents/data/products.json?ref=${commitSha}`, { headers }, fetchImpl),
    githubRequest(`${baseUrl}/contents/data/site-config.json?ref=${commitSha}`, { headers }, fetchImpl)
  ]);

  const products = JSON.parse(Buffer.from(prodFile.content, 'base64').toString('utf8'));
  const siteConfig = JSON.parse(Buffer.from(configFile.content, 'base64').toString('utf8'));

  return {
    mode: 'github-live',
    branch: cfg.branch,
    commitSha,
    products,
    siteConfig
  };
}

/**
 * Create a single atomic commit on GitHub containing updated JSON data, synced products.js,
 * and any newly cropped/uploaded image blobs.
 */
async function publishAtomicCommit(payload, env = process.env, fetchImpl = fetch) {
  const cfg = getRepoConfig(env);
  if (!cfg.token) {
    const err = new Error('GITHUB_TOKEN environment variable is required to publish live changes.');
    err.statusCode = 500;
    throw err;
  }

  const { products, siteConfig, uploadedImages = [], commitMessage } = payload;
  const { validatedImages } = validatePublishPayload({ products, siteConfig, uploadedImages });

  const headers = {
    ...makeGitHubHeaders(cfg.token),
    'Content-Type': 'application/json'
  };
  const baseUrl = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}`;

  // 1. Resolve current branch HEAD commit & base tree
  const refData = await githubRequest(`${baseUrl}/git/ref/heads/${cfg.branch}`, { headers }, fetchImpl);
  const parentSha = refData.object.sha;
  const commitData = await githubRequest(`${baseUrl}/git/commits/${parentSha}`, { headers }, fetchImpl);
  const baseTreeSha = commitData.tree.sha;

  // 2. Upload blobs for text files and cropped images
  const textFiles = [
    { path: 'data/products.json', content: JSON.stringify(products, null, 2) + '\n', encoding: 'utf-8' },
    { path: 'products.js', content: formatProductsJs(products), encoding: 'utf-8' },
    { path: 'data/site-config.json', content: JSON.stringify(siteConfig, null, 2) + '\n', encoding: 'utf-8' }
  ];

  const allBlobsInput = [
    ...textFiles,
    ...validatedImages.map((img) => ({ path: img.path, content: img.base64, encoding: 'base64' }))
  ];

  const treeEntries = await Promise.all(
    allBlobsInput.map(async (item) => {
      const blob = await githubRequest(
        `${baseUrl}/git/blobs`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ content: item.content, encoding: item.encoding })
        },
        fetchImpl
      );
      return {
        path: item.path,
        mode: '100644',
        type: 'blob',
        sha: blob.sha
      };
    })
  );

  // 3. Create Git Tree
  const tree = await githubRequest(
    `${baseUrl}/git/trees`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ base_tree: baseTreeSha, tree: treeEntries })
    },
    fetchImpl
  );

  // 4. Create Commit
  const safeMsg = String(commitMessage || 'chore(admin): publish storefront update').slice(0, 140);
  const newCommit = await githubRequest(
    `${baseUrl}/git/commits`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message: safeMsg,
        tree: tree.sha,
        parents: [parentSha]
      })
    },
    fetchImpl
  );

  // 5. Fast-forward branch pointer
  await githubRequest(
    `${baseUrl}/git/refs/heads/${cfg.branch}`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ sha: newCommit.sha, force: false })
    },
    fetchImpl
  );

  return {
    commitSha: newCommit.sha,
    commitUrl: newCommit.html_url || `https://github.com/${cfg.owner}/${cfg.repo}/commit/${newCommit.sha}`,
    branch: cfg.branch,
    filesUpdated: treeEntries.map((e) => e.path)
  };
}

module.exports = {
  SAFE_IMAGE_NAME_RE,
  getRepoConfig,
  formatProductsJs,
  validatePublishPayload,
  fetchRepoState,
  publishAtomicCommit
};
