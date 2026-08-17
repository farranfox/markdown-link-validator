const fs = require('node:fs/promises');
const path = require('node:path');

function displayPath(file, cwd) {
  const relative = path.relative(cwd, file);
  return relative && !relative.startsWith(`..${path.sep}`) && relative !== '..' ? relative : file;
}

function isValidStatus(status) {
  return status === 'Valid' || (/^\d+$/.test(status) && Number(status) >= 200 && Number(status) <= 399);
}

function formatRecord(record, { color = false } = {}) {
  const status = color ? `\x1b[${isValidStatus(record.status) ? 32 : 31}m${record.status}\x1b[0m` : record.status;
  return `- ${record.file}:${record.line}\n  Link: ${record.target}\n  Status: ${status}`;
}

function sortRecords(records) {
  return [...records].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.order - b.order);
}

async function writeReport(records, cwd) {
  const contents = records.map((record) => formatRecord(record)).join('\n');
  await fs.writeFile(path.join(cwd, 'report.txt'), contents ? `${contents}\n` : '', 'utf8');
}

module.exports = { displayPath, isValidStatus, formatRecord, sortRecords, writeReport };
