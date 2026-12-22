// Meet-ups (meetups/YYYY-MM-DD-*.md), called from tools/build-site.mjs.
//
// The file is the only source: number and date come from its frontmatter, and the articles
// it links get a "live on …" badge. The site is rebuilt weekly at the least, so everything
// that depends on today's date is also settled in the browser (MEETUP_JS):
//   [data-next]   holds one child per upcoming meet-up ([data-end]); the first one that has not ended is shown
//   [data-until]  disappears once the meet-up is over
//   [data-st]     status pill in the programme table
//   [data-in]     "in 12 days"
const START = '17:00';
const END = '19:00';
const PAGE = 'https://easyportal365.cz/sharepoint-v-pet/';

/** "+01:00" or "+02:00": Prague time on that day. */
function pragueOffset(date) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Prague', timeZoneName: 'shortOffset' })
    .formatToParts(new Date(`${date}T12:00:00Z`)).find((x) => x.type === 'timeZoneName');
  const m = /GMT\+(\d{1,2})/.exec(p ? p.value : '');
  return `+${(m ? m[1] : '1').padStart(2, '0')}:00`;
}

export function loadMeetups({ pages, rewrite, esc, shortTitle }) {
  const byUrl = new Map(pages.map((p) => [p.url, p]));
  const all = pages.filter((p) => p.data && p.data.meetup).map((p) => {
    const date = String(p.data.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`${p.rel}: date: YYYY-MM-DD is missing`);
    const off = pragueOffset(date);
    const d = new Date(`${date}T12:00:00Z`);
    const links = [...p.body.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => byUrl.get(rewrite(m[1], p.rel).href)).filter((q) => q && q !== p);
    return {
      p, date, url: p.url, number: p.data.meetup, title: shortTitle(p), titleEn: p.data['title-en'] || shortTitle(p), start: START, links: new Set(links),
      startIso: `${date}T${START}:00${off}`, endIso: `${date}T${END}:00${off}`,
      day: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
      dayCs: d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', timeZone: 'UTC' }),
      longEn: `${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}, ${START}`,
      longCs: `${d.toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' })}, ${START}`,
    };
  }).sort((a, b) => a.date.localeCompare(b.date));
  const now = Date.now();
  const upcoming = all.filter((m) => Date.parse(m.endIso) > now);
  const of = (p) => upcoming.filter((m) => m.links.has(p));

  /** One slot that always shows the nearest meet-up; `none` is what is left when nothing is planned. */
  function next(render, none, attrs = '') {
    if (!upcoming.length) return none;
    return `<span data-next ${attrs}>${upcoming.map((m, i) => `<span data-end="${m.endIso}"${i ? ' hidden' : ''}>${render(m)}</span>`).join('')}<span data-none hidden>${none}</span></span>`;
  }

  function panel(L) {
    const cs = L === 'cs';
    const head = '<div class="ph"><span class="prompt">❯</span><b>Get-NextMeetup</b>';
    const kv = (k, v) => `<div class="kv"><span>${k}</span><span>${v}</span></div>`;
    const none = `${head}</div><div class="pb"><p class="none">${cs ? 'Další termín zatím není vypsaný.' : 'No date yet.'}</p><div class="acts"><a class="sv-btn" href="/meetups/">${cs ? 'co už proběhlo' : 'past meet-ups'}</a></div></div>`;
    return `<div class="panel">${next((m) => `${head}<span class="r" data-in="${m.startIso}" data-l="${L}"></span></div><div class="pb">
${kv('Name', `<a href="/meetups/">SharePoint v pět #${esc(m.number)}</a>`)}${kv('Topic', esc(cs ? m.title : m.titleEn))}${kv('Start', cs ? m.longCs : m.longEn)}${kv('Where', cs ? 'Brno, nebo online přes Teams' : 'Brno, or online via Teams')}${cs ? '' : kv('Language', 'Czech')}
<div class="acts"><a class="sv-btn" href="${PAGE}#prihlaska" target="_blank" rel="noopener">${cs ? 'přihlásit se' : 'sign up'}</a><a class="sv-btn" href="${m.url}">${cs ? 'co si přečíst předem' : 'read before you come'}</a></div></div>`, none)}</div>`;
  }

  const item = (m, cs) => `<a class="it" href="${m.url}">${esc(m.title)}<small>${cs ? m.dayCs : m.day}, ${START} · Brno + Teams${cs ? '' : ' · Czech'}</small></a>`;
  return {
    all, upcoming, of, next, panel,
    /** Badge under the title of an article that a coming meet-up is about. */
    badges: (p) => of(p).map((m) => `<a class="sv-tag lv" href="${m.url}" data-until="${m.endIso}">◷ ${p.lang === 'cs' ? `naživo ${m.dayCs}` : `live ${m.day}`} · SharePoint v pět</a>`),
    sideFor: (p) => of(p).map((m) => `<div class="grp" data-until="${m.endIso}"><div class="ide-h"><span>${p.lang === 'cs' ? 'Naživo k tématu' : 'Live on this topic'}</span></div>${item(m, p.lang === 'cs')}</div>`).join(''),
    sideAll: (url) => `<div class="grp"><div class="ide-h"><span>SharePoint v pět</span></div>${all.filter((m) => m.url !== url).map((m) => item(m, true)).join('')}<a class="it" href="${PAGE}" target="_blank" rel="noopener">Přihláška a odkaz na Teams<small>easyportal365.cz ↗</small></a><a class="it" href="/talks/">Prezentace z přednášek<small>talks/</small></a></div>`,
    metaOf: (p) => { const m = all.find((x) => x.p === p); return [`<span><b>kdy:</b> ${m.longCs}</span>`, '<span><b>kde:</b> Brno + Teams</span>', `<span data-in="${m.startIso}" data-l="cs" hidden></span>`]; },
    /** Programme table: a status pill after each date. */
    withStatus: (html) => all.reduce((h, m) => h.replace(new RegExp(`(<a href="${m.url}">[^<]*</a>)(</td>)`), `$1 <span class="stv" data-st="${m.endIso}"></span>$2`), html),
    eventLd: (p, SITE, AUTHOR) => {
      const m = all.find((x) => x.p === p);
      return {
        '@context': 'https://schema.org', '@type': 'Event', name: `SharePoint v pět: ${m.title}`, description: p.summary, startDate: m.startIso, endDate: m.endIso, inLanguage: 'cs', url: SITE + p.url,
        eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/MixedEventAttendanceMode', isAccessibleForFree: true, organizer: AUTHOR,
        location: [{ '@type': 'Place', name: 'EasyPortal 365', address: { '@type': 'PostalAddress', streetAddress: 'Hybešova 985/30', postalCode: '602 00', addressLocality: 'Brno', addressCountry: 'CZ' } }, { '@type': 'VirtualLocation', url: PAGE }],
      };
    },
  };
}

/** Runs on every page inside the site script; ES5, no backticks: it is pasted into a template. */
export const MEETUP_JS = `  /* meet-ups: what is next, what is over */
  (function () {
    var t = Date.now(), all = function (s, f) { Array.prototype.forEach.call(d.querySelectorAll(s), f); };
    all('[data-next]', function (box) {
      var hit = null;
      Array.prototype.forEach.call(box.children, function (x) {
        var e = x.getAttribute('data-end'); if (!e) { return; }
        x.hidden = !!hit || Date.parse(e) <= t; if (!x.hidden) { hit = x; }
      });
      var none = box.querySelector('[data-none]'); if (none) { none.hidden = !!hit; }
    });
    all('[data-until]', function (x) { if (Date.parse(x.getAttribute('data-until')) <= t) { x.hidden = true; x.style.display = 'none'; } });
    all('[data-in]', function (x) {
      var n = Math.ceil((Date.parse(x.getAttribute('data-in')) - t) / 86400000), cs = x.getAttribute('data-l') === 'cs';
      if (n < 1) { return; }
      x.textContent = cs ? 'za ' + n + (n === 1 ? ' den' : n < 5 ? ' dny' : ' dní') : 'in ' + n + (n === 1 ? ' day' : ' days'); x.hidden = false;
    });
    var first = false;
    all('[data-st]', function (x) {
      var past = Date.parse(x.getAttribute('data-st')) <= t;
      x.textContent = past ? '✓ proběhlo' : first ? '○ v plánu' : '● nejbližší'; if (!past && !first) { first = true; x.className = 'stv nx'; }
    });
  })();`;
