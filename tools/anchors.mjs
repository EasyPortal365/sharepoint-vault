// Heading anchors the way GitHub makes them - one rule for the website (build-site.mjs)
// and for the check of links to a section (check-vault.mjs), so both places agree.

/** Markdown of a heading -> its visible text. */
export const headingText = (md) => String(md)
  .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/`([^`]*)`/g, '$1')
  .replace(/\*\*([^*]+)\*\*/g, '$1')
  .replace(/(^|[^\w*])\*([^*]+)\*/g, '$1$2')
  .replace(/\\([\\`*_{}[\]()#+.!<>|-])/g, '$1')
  .trim();

/** Letters, digits, _ and - stay; every space becomes one hyphen (GitHub does not collapse them). */
export const slug = (text) => String(text).toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replace(/ /g, '-');

/** A function that numbers repeated headings on one page: fix, fix-1, fix-2. */
export function slugger(reserved = []) {
  const seen = new Map(reserved.map((r) => [r, 0]));
  return (text) => {
    const base = slug(text) || 'section';
    let s = base;
    while (seen.has(s)) { seen.set(base, seen.get(base) + 1); s = `${base}-${seen.get(base)}`; }
    seen.set(s, 0);
    return s;
  };
}

/** Links to a section of our own site that lead nowhere. `site` = Map of page URL -> HTML. */
export function deadAnchors(site) {
  const ids = new Map();
  const idsOf = (url) => {
    if (!ids.has(url)) ids.set(url, site.has(url) ? new Set([...site.get(url).matchAll(/\sid="([^"]*)"/g)].map((m) => m[1])) : null);
    return ids.get(url);
  };
  const dead = [];
  for (const [url, html] of site) {
    for (const [, path, hash] of html.replace(/<script[\s\S]*?<\/script>/g, '').matchAll(/href="((?:\/(?!\/)[^"#?]*)?)#([^"]+)"/g)) {
      const target = idsOf(path || url);
      if (!target || !target.has(decodeURIComponent(hash))) dead.push(`${url}: ${path}#${hash}`);
    }
  }
  return dead;
}

/** All anchors of a markdown document: headings outside code blocks and frontmatter. */
export function anchorsOf(md) {
  const next = slugger();
  const out = new Set();
  let fence = null;
  for (const line of String(md).replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n/, '').split(/\r?\n/)) {
    const f = /^\s*(`{3,}|~{3,})/.exec(line);
    if (f) { if (!fence) fence = f[1]; else if (f[1][0] === fence[0] && f[1].length >= fence.length) fence = null; continue; }
    if (fence) continue;
    const h = /^ {0,3}#{1,6}\s+(.+?)(?:\s+#+)?\s*$/.exec(line);
    if (h) out.add(next(headingText(h[1])));
  }
  return out;
}
