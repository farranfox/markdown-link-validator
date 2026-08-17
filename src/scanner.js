const fs = require('node:fs/promises');
const path = require('node:path');

async function findMarkdownFiles(directory) {
  const files = [];

  async function visit(current) {
    const entries = await fs.readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await visit(fullPath);
      } else if (entry.isFile() && /\.md$/i.test(entry.name)) {
        files.push(fullPath);
      } else if (entry.isSymbolicLink() && /\.md$/i.test(entry.name)) {
        try {
          if ((await fs.stat(fullPath)).isFile()) files.push(fullPath);
        } catch {
          // A dangling link is not a readable Markdown file.
        }
      }
    }
  }

  await visit(directory);
  return files.sort();
}

module.exports = { findMarkdownFiles };
