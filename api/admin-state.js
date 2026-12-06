/**
 * Vercel Serverless Function: /api/admin-state
 * Fetches latest products.json & site-config.json directly from GitHub main branch
 * (authenticated owners only) so rapid consecutive edits never read stale CDN files.
 */

const { sendJson } = require('./_lib/http');
const { getAuthenticatedAdmin } = require('./_lib/auth');
const { fetchRepoState, getRepoConfig } = require('./_lib/github');

module.exports = async (req, res) => {
  if ((req.method || 'GET').toUpperCase() !== 'GET') {
    return sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'GET' });
  }

  const session = getAuthenticatedAdmin(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Unauthorized. Please log in.' });
  }

  try {
    const repoCfg = getRepoConfig();
    const state = await fetchRepoState();
    return sendJson(res, 200, {
      ok: true,
      email: session.email,
      repo: `${repoCfg.owner}/${repoCfg.repo}`,
      ...state
    });
  } catch (err) {
    return sendJson(res, err.statusCode || 500, {
      ok: false,
      error: err.message || 'Unable to load store state.'
    });
  }
};
