// Short videos (_data/videos.json), called from tools/build-site.mjs.
//
// The JSON file is the only source and it lists published videos only. This repository is
// public, so an upcoming episode must not be here at all, not even hidden: checkVideos stops
// the commit and the build when an entry has no YouTube id or a publishAt in the future.
// At build time YouTube is asked as well (oEmbed), so a video that was taken down later
// disappears from the site. With no visible episode there is no /videos/ page, no menu item
// and no card in any article.
//
// Privacy: the poster is our own image. Nothing is loaded from Google until the reader
// presses play; the player then comes from youtube-nocookie.com. Without JavaScript the
// poster is a plain link to YouTube.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const watchUrl = (id) => `https://www.youtube.com/shorts/${id}`;

/** true = public, false = private, deleted or unknown, null = YouTube did not answer. */
async function isPublic(id) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, { signal: AbortSignal.timeout(10000) });
    if (r.ok) return true;
    return [400, 401, 403, 404].includes(r.status) ? false : null;
  } catch { return null; }
}

/** Throws on a broken file: a typo must stop the build, not hide a video. Also called by check-vault.mjs. */
export function checkVideos(cfg, { hasPage, hasFile, now = Date.now() }) {
  const seen = new Set();
  for (const e of cfg.episodes) {
    const at = `_data/videos.json: episode ${e.n}`;
    if (!Number.isInteger(e.n) || seen.has(e.n)) throw new Error(`${at}: "n" must be a unique whole number`);
    seen.add(e.n);
    for (const k of ['title', 'summary', 'poster', 'article']) if (!e[k]) throw new Error(`${at}: "${k}" is missing`);
    if (!(Number.isInteger(e.seconds) && e.seconds > 0 && e.seconds < 60)) throw new Error(`${at}: "seconds" must be a whole number below 60`);
    if (!/T.*(Z|[+-]\d\d:\d\d)$/.test(e.publishAt || '') || Number.isNaN(Date.parse(e.publishAt))) throw new Error(`${at}: "publishAt" needs a date, a time and an offset`);
    if (Date.parse(e.publishAt) > now) throw new Error(`${at}: not published yet, it must not be in a public repository`);
    if (!/^[\w-]{11}$/.test(e.youtube || '')) throw new Error(`${at}: "youtube" must be the 11-character id of a published video`);
    if (!hasPage(e.article)) throw new Error(`${at}: ${e.article} is not in the vault`);
    if (!hasFile(e.poster)) throw new Error(`${at}: ${e.poster} does not exist`);
  }
}

export async function loadVideos({ ROOT, SITE, byRel, trackedSet, esc, publisher }) {
  const file = join(ROOT, '_data/videos.json');
  const cfg = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { episodes: [] };
  checkVideos(cfg, { hasPage: (rel) => byRel.has(rel), hasFile: (rel) => trackedSet.has(rel) });
  const notes = [];
  const state = await Promise.all(cfg.episodes.map((e) => isPublic(e.youtube)));
  // "Not public" takes the episode off the site; no answer from YouTube must not.
  const live = cfg.episodes.filter((e, i) => {
    if (state[i] === false) notes.push(`episode ${e.n} is not public on YouTube, left out`);
    if (state[i] === null) notes.push(`episode ${e.n}: YouTube did not answer, shown anyway`);
    return state[i] !== false;
  }).sort((a, b) => b.n - a.n);
  const of = (p) => live.filter((e) => e.article === p.rel);
  const len = (e) => `0:${String(e.seconds).padStart(2, '0')}`;

  const poster = (e) => `<a class="vd-p" href="${watchUrl(e.youtube)}" data-yt="${e.youtube}" data-t="${esc(e.title)}" target="_blank" rel="noopener" aria-label="Play video: ${esc(e.title)}"><img src="/${esc(e.poster)}" alt="" width="540" height="960" loading="lazy"><span class="vd-b" aria-hidden="true"></span><span class="vd-l">${len(e)}</span></a>`;
  const note = 'The player loads from YouTube only after you press play.';

  return {
    live, of, notes,
    stat: `videos: ${live.length} of ${cfg.episodes.length} live`,
    /** Card in the article or script the video belongs to. */
    card: (p) => of(p).map((e) => `<div class="panel vd-card" data-pagefind-ignore><div class="ph"><span class="prompt">❯</span><b>Play-Video</b><span class="r"><a href="/videos/">${esc(cfg.series)} #${e.n}</a></span></div><div class="vd-in">${poster(e)}<div><b class="vd-t">${esc(e.title)}</b><p>The short version, in ${e.seconds} seconds.</p><p class="vd-n">${note}</p></div></div></div>`).join('\n'),
    /** Newest episodes with posters, one full-width panel on the home page. */
    home: (L, n) => {
      if (!live.length) return '';
      const t = L === 'cs' ? { all: 'všechna videa →', lead: 'Jeden tip pro SharePoint do minuty, anglicky.', note: 'Přehrávač se načte z YouTube až po kliknutí.' } : { all: 'all videos →', lead: 'One SharePoint tip in under a minute.', note };
      return `<div class="panel vd-home"><div class="ph"><span class="prompt">❯</span><b>Get-Video -Latest</b><span class="r"><a href="/videos/">${esc(cfg.series)} · ${t.all}</a></span></div><div class="vd-row">${live.slice(0, n).map((e) => {
        const p = byRel.get(e.article);
        const more = L === 'cs' ? (p.kind === 'script' ? 'skript' : 'článek') : (p.kind === 'script' ? 'get the script' : 'read the article');
        return `<div class="vd-h">${poster(e)}<div><span class="vd-k">#${e.n}</span><b class="vd-t">${esc(e.title)}</b><a href="${p.url}">${more} →</a></div></div>`;
      }).join('')}</div><p class="vd-n">${t.lead} ${t.note}</p></div>`;
    },
    ld: (e) => ({
      '@context': 'https://schema.org', '@type': 'VideoObject', name: e.title, description: e.summary, inLanguage: 'en',
      thumbnailUrl: `${SITE}/${e.poster}`, uploadDate: e.publishAt, duration: `PT${e.seconds}S`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${e.youtube}`, url: watchUrl(e.youtube), publisher,
    }),
    page: () => `<h1 id="videos">${esc(cfg.series)}</h1>
<p class="sv-lead">One field-tested SharePoint Online tip in under a minute. Each video belongs to an article or a script in the vault, where you will find the commands and the details.</p>
<ul class="vd-list">${live.map((e) => {
    const p = byRel.get(e.article);
    return `<li id="v${e.n}">${poster(e)}<div><span class="vd-k">#${e.n} · ${e.publishAt.slice(0, 10)}</span><h2 id="episode-${e.n}">${esc(e.title)}</h2><p>${esc(e.summary)}</p><p><a href="${p.url}">${p.kind === 'script' ? 'Get the script' : 'Read the article'} →</a></p></div></li>`;
  }).join('')}</ul>
<p class="vd-n">${note} All episodes are also on <a href="${esc(cfg.playlist || cfg.channel)}" target="_blank" rel="noopener">our YouTube channel</a>.</p>`,
  };
}

/** Runs on every page inside the site script; ES5, no backticks: it is pasted into a template. */
export const VIDEO_JS = `  /* videos: nothing is requested from Google before the click */
  (function () {
    var ps = d.querySelectorAll('[data-yt]'); if (!ps.length || !window.HTMLDialogElement) { return; }
    var dlg = d.createElement('dialog'); dlg.className = 'vd-dlg';
    dlg.innerHTML = '<div class="vd-f"></div><button type="button" class="sv-btn">close</button>';
    b.appendChild(dlg);
    var f = dlg.querySelector('.vd-f');
    dlg.addEventListener('close', function () { f.innerHTML = ''; });
    dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.tagName === 'BUTTON') { dlg.close(); } });
    Array.prototype.forEach.call(ps, function (a) {
      a.addEventListener('click', function (e) {
        if (e.ctrlKey || e.metaKey || e.shiftKey) { return; }
        e.preventDefault();
        var x = d.createElement('iframe');
        x.title = a.getAttribute('data-t');
        x.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
        x.allowFullscreen = true;
        x.referrerPolicy = 'strict-origin-when-cross-origin'; /* YouTube refuses to play without a referrer */
        x.src = 'https://www.youtube-nocookie.com/embed/' + a.getAttribute('data-yt') + '?autoplay=1&rel=0';
        f.innerHTML = ''; f.appendChild(x); dlg.setAttribute('aria-label', x.title); dlg.showModal();
      });
    });
  })();`;
