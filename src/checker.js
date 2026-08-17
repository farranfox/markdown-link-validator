const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');

async function checkInternalLink(target, sourceFile) {
  const pathname = target.split(/[?#]/, 1)[0];
  const resolved = path.isAbsolute(pathname) ? pathname : path.resolve(path.dirname(sourceFile), pathname);
  try {
    return (await fs.stat(resolved)).isFile() ? 'Valid' : 'Invalid';
  } catch {
    return 'Invalid';
  }
}

function requestOnce(url, method, timeout) {
  return new Promise((resolve) => {
    let parsed;
    try { parsed = new URL(url); } catch { resolve({ status: 'error' }); return; }
    const client = parsed.protocol === 'https:' ? https : parsed.protocol === 'http:' ? http : null;
    if (!client) { resolve({ status: 'error' }); return; }
    const request = client.request(parsed, { method }, (response) => {
      response.resume();
      resolve({ status: response.statusCode, location: response.headers.location });
    });
    request.setTimeout(timeout, () => request.destroy(Object.assign(new Error('Timed out'), { code: 'ETIMEDOUT' })));
    request.on('error', (error) => resolve({ status: error.code === 'ETIMEDOUT' ? 'timeout' : 'error' }));
    request.end();
  });
}

async function checkExternalLink(target, { timeout = 10_000, maxRedirects = 5, requestOnce: makeRequest = requestOnce } = {}) {
  let url = target;
  let method = 'HEAD';
  let redirects = 0;
  while (true) {
    const result = await makeRequest(url, method, timeout);
    if (result.status === 405 || result.status === 501) {
      if (method === 'HEAD') { method = 'GET'; continue; }
    }
    if (typeof result.status === 'number' && result.status >= 300 && result.status < 400 && result.location) {
      if (redirects >= maxRedirects) return String(result.status);
      try { url = new URL(result.location, url).toString(); } catch { return 'error'; }
      redirects += 1;
      method = 'HEAD';
      continue;
    }
    return String(result.status);
  }
}

module.exports = { checkInternalLink, checkExternalLink };
