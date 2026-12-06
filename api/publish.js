/**
 * Vercel Serverless Function: /api/publish
 * Commits updated products.json, synced products.js, site-config.json, and uploaded images
 * in a single atomic commit to GitHub main branch, triggering Vercel auto-deploy.
 */

const { sendJson, readJsonBody, MAX_BODY_BYTES } = require('./_lib/http');
const { getAuthenticatedAdmin } = require('./_lib/auth');
const { publishAtomicCommit } = require('./_lib/github');

module.exports = async (req, res) => {
  if ((req.method || 'POST').toUpperCase() !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'POST' });
  }

  const session = getAuthenticatedAdmin(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Unauthorized. Please log in.' });
  }

  try {
    const body = await readJsonBody(req, MAX_BODY_BYTES);
    const result = await publishAtomicCommit({
      products: body.products,
      siteConfig: body.siteConfig,
      uploadedImages: body.uploadedImages || [],
      commitMessage: body.commitMessage || `chore(admin): store update by ${session.email}`
    });

    return sendJson(res, 200, {
      ok: true,
      ...result
    });
  } catch (err) {
    return sendJson(res, err.statusCode || 500, {
      ok: false,
      error: err.message || 'Failed to publish storefront changes.'
    });
  }
};
