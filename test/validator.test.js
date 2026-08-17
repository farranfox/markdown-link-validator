const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { findMarkdownFiles } = require('../src/scanner');
const { extractLinks, isExternalLink } = require('../src/links');
const { checkInternalLink, checkExternalLink } = require('../src/checker');
const { validateDirectory } = require('../src');
const { formatRecord } = require('../src/report');

async function temporaryDirectory() {
  return fs.mkdtemp(path.join(os.tmpdir(), 'markdown-link-validator-'));
}

test('recursively finds only Markdown files without regard to extension case', async () => {
  const root = await temporaryDirectory();
  await fs.mkdir(path.join(root, 'nested'));
  await Promise.all([
    fs.writeFile(path.join(root, 'one.md'), ''),
    fs.writeFile(path.join(root, 'nested', 'two.MD'), ''),
    fs.writeFile(path.join(root, 'skip.txt'), '')
  ]);
  const files = await findMarkdownFiles(root);
  assert.deepEqual(files.map((file) => path.basename(file)), ['two.MD', 'one.md']);
});

test('extracts inline links and images with line numbers while ignoring code and unsupported targets', () => {
  const markdown = [
    '[one]( a.md ) and ![image](<images/logo file.png>)',
    '`[hidden](no.md)` [two](b.md)',
    '```md',
    '[hidden too](c.md)',
    '```',
    '[empty]() [anchor](#here) [mail](mailto:a@example.com) [good](https://example.test)'
  ].join('\n');
  assert.deepEqual(extractLinks(markdown).map(({ target, line }) => ({ target, line })), [
    { target: 'a.md', line: 1 },
    { target: 'images/logo file.png', line: 1 },
    { target: 'b.md', line: 2 },
    { target: 'https://example.test', line: 6 }
  ]);
});

test('checks internal paths relative to their source and rejects directories', async () => {
  const root = await temporaryDirectory();
  const source = path.join(root, 'docs', 'page.md');
  await fs.mkdir(path.dirname(source), { recursive: true });
  await fs.writeFile(source, '');
  await fs.writeFile(path.join(root, 'target.md'), '');
  await fs.mkdir(path.join(root, 'docs', 'folder'));
  assert.equal(await checkInternalLink('../target.md#part', source), 'Valid');
  assert.equal(await checkInternalLink('missing.md', source), 'Invalid');
  assert.equal(await checkInternalLink('folder', source), 'Invalid');
});

test('classifies only HTTP(S) as external', () => {
  assert.equal(isExternalLink('HTTP://example.test'), true);
  assert.equal(isExternalLink('https://example.test'), true);
  assert.equal(isExternalLink('ftp://example.test'), false);
  assert.equal(isExternalLink('file.md'), false);
});

test('validates HTTP statuses and falls back from HEAD to GET', async () => {
  const methods = [];
  const responder = async (url, method) => {
    methods.push(`${method} ${url}`);
    if (url.endsWith('/fallback') && method === 'HEAD') return { status: 405 };
    if (url.endsWith('/bad')) return { status: 503 };
    if (url.endsWith('/redirect')) return { status: 302, location: '/ok' };
    return { status: 200 };
  };
  const options = { requestOnce: responder };
  assert.equal(await checkExternalLink('http://example.test/fallback', options), '200');
  assert.deepEqual(methods.slice(0, 2), ['HEAD http://example.test/fallback', 'GET http://example.test/fallback']);
  assert.equal(await checkExternalLink('http://example.test/redirect', options), '200');
  assert.equal(await checkExternalLink('http://example.test/bad', options), '503');
});

test('records timeout and connection failures as invalid statuses', async () => {
  assert.equal(await checkExternalLink('http://example.test', { requestOnce: async () => ({ status: 'timeout' }) }), 'timeout');
  assert.equal(await checkExternalLink('http://example.test', { requestOnce: async () => ({ status: 'error' }) }), 'error');
});

test('writes a complete plain report, limits console detail, and calculates totals', async () => {
  const root = await temporaryDirectory();
  const scanned = path.join(root, 'docs');
  await fs.mkdir(scanned);
  await fs.writeFile(path.join(scanned, 'present.md'), '');
  const links = Array.from({ length: 21 }, (_, index) => `[${index}](present.md)`).join('\n');
  await fs.writeFile(path.join(scanned, 'links.md'), links);
  let output = '';
  const stdout = { isTTY: false, write: (text) => { output += text; } };
  const result = await validateDirectory(scanned, { cwd: root, stdout, stderr: { write() {} } });
  const report = await fs.readFile(path.join(root, 'report.txt'), 'utf8');
  assert.equal(result.filesScanned, 2);
  assert.match(output, /Total Links: 21/);
  assert.match(output, /Valid Links: 21/);
  assert.match(output, /\.\.\. and 1 more links/);
  assert.equal((report.match(/^  Status: Valid$/gm) || []).length, 21);
  assert.doesNotMatch(report, /\x1b\[/);
});

test('uses ANSI status color only when requested for a TTY', () => {
  const record = { file: 'page.md', line: 1, target: 'target.md', status: 'Valid' };
  assert.doesNotMatch(formatRecord(record), /\x1b\[/);
  assert.match(formatRecord(record, { color: true }), /\x1b\[32mValid\x1b\[0m/);
  assert.match(formatRecord({ ...record, status: 'Invalid' }, { color: true }), /\x1b\[31mInvalid\x1b\[0m/);
});
