// Structural accessibility, layout and contrast checks that run inside a page. Used by the mocked and the real-app tests.
// This is NOT a full WCAG audit (no screen-reader testing, no axe); it catches the common mechanical failures.

/** Returns a list of problems (empty = none). */
export const a11yProblems = (page) => page.evaluate(() => {
  const out = [];
  const name = (el) => (el.getAttribute('aria-label') || el.getAttribute('title') || (el.labels && [...el.labels].map((l) => l.textContent).join(' ')) || '').trim()
    || (el.getAttribute('aria-labelledby') ? el.getAttribute('aria-labelledby').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim() : '');
  const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  if (!document.documentElement.lang) out.push('<html> has no lang attribute');
  if (!document.querySelector('main')) out.push('no <main> landmark');
  const h1 = [...document.querySelectorAll('h1')].filter(visible).length;
  if (h1 !== 1) out.push(`expected exactly one visible <h1>, found ${h1}`);
  for (const img of document.querySelectorAll('img')) if (!img.hasAttribute('alt')) out.push(`image without alt: ${img.src.slice(0, 60)}`);
  for (const b of document.querySelectorAll('button, a[href], [role=button], [role=tab], [role=menuitem]')) {
    if (!visible(b)) continue;
    if (!(b.innerText || '').trim() && !name(b)) out.push(`${b.tagName.toLowerCase()} without an accessible name: ${b.outerHTML.slice(0, 80)}`);
  }
  for (const f of document.querySelectorAll('input:not([type=hidden]):not([type=submit]), select, textarea')) {
    if (!visible(f)) continue;
    if (!name(f)) out.push(`form field without a label: ${f.outerHTML.slice(0, 90)}`);
  }
  for (const t of document.querySelectorAll('[role=tab]')) if (!t.hasAttribute('aria-selected')) out.push('tab without aria-selected');
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
  if (dup.length) out.push(`duplicate ids: ${[...new Set(dup)].join(', ')}`);
  return out;
});

/** Horizontal overflow of the page itself (tables that scroll inside their own box are fine). */
export const overflowProblems = (page) => page.evaluate(() => {
  const w = document.documentElement.clientWidth; const out = [];
  if (document.documentElement.scrollWidth > w + 1) {
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width && r.right > w + 1 && !el.closest('.table-wrap, [style*="overflow"]')) { out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 30)} ends at ${Math.round(r.right)}px (viewport ${w}px)`); if (out.length >= 5) break; }
    }
    if (!out.length) out.push(`page is wider than the screen (${document.documentElement.scrollWidth}px > ${w}px)`);
  }
  return out;
});

/** WCAG contrast ratios for the text on the page. Returns { fail: <3:1 (hard failures), warn: 3-4.5:1 }. */
export const contrastReport = (page) => page.evaluate(() => {
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[,/ ]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const overImage = (el) => { for (let e = el; e; e = e.parentElement) if (e.getAttribute && e.getAttribute('aria-hidden') === 'true') return true; for (let e = el; e; e = e.parentElement) if (getComputedStyle(e).backgroundImage !== 'none') return true; return false; };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0.95) return c; } return { r: 255, g: 255, b: 255, a: 1 }; };
  const fail = []; const warn = []; const seen = new Set();
  const walker = document.createTreeWalker(document.getElementById('root'), NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.textContent.trim(); const el = n.parentElement;
    if (!text || !el || !(el.offsetWidth || el.offsetHeight) || ['SCRIPT', 'STYLE'].includes(el.tagName)) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.opacity === '0' || overImage(el)) continue; // text on photos/gradients cannot be measured from CSS alone
    const fg = parse(cs.color); if (!fg) continue; const bg = bgOf(el);
    const mix = fg.a < 1 ? { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) } : fg;
    const L1 = lum(mix); const L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const size = parseFloat(cs.fontSize); const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
    const need = large ? 3 : 4.5;
    const key = `${el.tagName}.${el.className}|${cs.color}|${cs.backgroundColor}`; if (seen.has(key)) continue; seen.add(key);
    const row = `${ratio.toFixed(2)}:1 "${text.slice(0, 30)}" (${el.tagName.toLowerCase()}.${String(el.className).slice(0, 24)}, needs ${need}:1)`;
    if (ratio < 3) fail.push(row); else if (ratio < need) warn.push(row);
  }
  return { fail, warn };
});
