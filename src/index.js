const fs = require('node:fs/promises');
const { findMarkdownFiles } = require('./scanner');
const { extractLinks, isExternalLink } = require('./links');
const { checkInternalLink, checkExternalLink } = require('./checker');
const { displayPath, isValidStatus, sortRecords, writeReport, formatRecord } = require('./report');

async function validateDirectory(directory, { cwd = process.cwd(), stderr = process.stderr, stdout = process.stdout } = {}) {
  const files = await findMarkdownFiles(directory);
  const records = [];
  for (const file of files) {
    let contents;
    try { contents = await fs.readFile(file, 'utf8'); }
    catch (error) { stderr.write(`Cannot read ${file}: ${error.message}\n`); continue; }
    for (const link of extractLinks(contents)) {
      const external = isExternalLink(link.target);
      const status = external ? await checkExternalLink(link.target) : await checkInternalLink(link.target, file);
      records.push({ ...link, target: link.target, file: displayPath(file, cwd), status, external });
    }
  }
  const sorted = sortRecords(records);
  await writeReport(sorted, cwd);
  const internal = sorted.filter((record) => !record.external).length;
  const valid = sorted.filter((record) => isValidStatus(record.status)).length;
  const summary = [
    `Files scanned: ${files.length}`,
    `Total Links: ${sorted.length}`,
    `Internal Links: ${internal}`,
    `External Links: ${sorted.length - internal}`,
    `Valid Links: ${valid}`,
    `Invalid Links: ${sorted.length - valid}`
  ];
  stdout.write(`${summary.join('\n')}\n`);
  const displayed = sorted.slice(0, 20);
  if (displayed.length) stdout.write(`${displayed.map((record) => formatRecord(record, { color: Boolean(stdout.isTTY) })).join('\n')}\n`);
  if (sorted.length > displayed.length) stdout.write(`... and ${sorted.length - displayed.length} more links\n`);
  return { filesScanned: files.length, records: sorted, summary };
}

module.exports = { validateDirectory };
