#!/usr/bin/env node
const fs = require('node:fs/promises');
const path = require('node:path');
const { validateDirectory } = require('./index');

async function main() {
  const argument = process.argv[2];
  if (!argument) throw new Error('Usage: node src/cli.js <directory>');
  const directory = path.resolve(process.cwd(), argument);
  let stat;
  try { stat = await fs.stat(directory); } catch { throw new Error(`Directory does not exist: ${argument}`); }
  if (!stat.isDirectory()) throw new Error(`Path is not a directory: ${argument}`);
  await validateDirectory(directory);
}

main().catch((error) => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
