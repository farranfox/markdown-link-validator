function removeInlineCode(line) {
  return line.replace(/(`+)(?:[^`]|`(?!\1))*\1/g, '');
}

function normaliseTarget(rawTarget) {
  let target = rawTarget.trim();
  if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1).trim();
  if (!target || target.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(target) && !/^https?:/i.test(target)) return null;
  return target;
}

function extractLinks(markdown) {
  const links = [];
  let inFence = false;
  let fenceMarker = null;
  const lines = markdown.split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const fence = line.match(/^\s*(`{3,}|~{3,})/);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceMarker = fence[1][0];
      } else if (fence[1][0] === fenceMarker) {
        inFence = false;
        fenceMarker = null;
      }
      continue;
    }
    if (inFence) continue;

    const visibleLine = removeInlineCode(line);
    const pattern = /!?\[[^\]]*\]\(([^()\r\n]*)\)/g;
    let match;
    let order = 0;
    while ((match = pattern.exec(visibleLine)) !== null) {
      const target = normaliseTarget(match[1]);
      if (target !== null) links.push({ target, line: index + 1, order: order++ });
    }
  }
  return links;
}

function isExternalLink(target) {
  return /^https?:\/\//i.test(target);
}

module.exports = { extractLinks, isExternalLink };
