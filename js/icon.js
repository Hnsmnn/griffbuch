'use strict';
/* App icon: three shapes in any colour, chosen in the settings (stored per app copy, so the dev version keeps its own).
   The icon is drawn as SVG and used for the header, the browser tab and theme colour at once. For the home screen the
   app gets a generated manifest and touch icon (PNG), which the system reads when the app is added to the home screen. */
const ICON_KEY = NS + '.icon';
const ICON_SHAPES = ['board', 'hold', 'peak'];
const ICON_DEF = { shape: 'board', color: IS_TEST ? '#C2416B' : '#0E767C' };
const ICON_SWATCHES = ['#0E767C', '#C2416B', '#2F6FD0', '#6A4FB3', '#D97C10', '#5C7F1E', '#B23A2E', '#1F2A30'];
const ICON_ACC = '#D97C10';

function loadIcon() {
  let s = null; try { s = JSON.parse(localStorage.getItem(ICON_KEY) || 'null'); } catch (e) { }
  return s && ICON_SHAPES.includes(s.shape) && /^#[0-9a-f]{6}$/i.test(s.color) ? s : { ...ICON_DEF };
}
let ICON = loadIcon();
const iconIsDefault = () => ICON.shape === ICON_DEF.shape && ICON.color.toLowerCase() === ICON_DEF.color.toLowerCase();

/* Light background colours get a dark drawing so the icon stays readable. */
function iconInk(color) {
  const c = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 0.45 ? '#1F2A30' : '#F7F9F8';
}
function iconSVG(shape, color) {
  const bg = color, fg = iconInk(color);
  const body = {
    board: `<rect x="76" y="196" width="360" height="120" rx="28" fill="${fg}"/>
      <rect x="112" y="226" width="80" height="34" rx="12" fill="${bg}"/><rect x="216" y="226" width="80" height="34" rx="12" fill="${bg}"/><rect x="320" y="226" width="80" height="34" rx="12" fill="${bg}"/>
      <rect x="112" y="276" width="288" height="14" rx="7" fill="${ICON_ACC}"/>`,
    hold: `<g transform="translate(256 262) scale(1.2) translate(-262 -262)"><path d="M112 304C92 238 130 170 202 152C246 141 270 166 306 154C366 134 418 178 412 242C406 302 372 332 318 342C262 352 236 374 184 368C144 363 124 340 112 304Z" fill="${fg}"/>
      <path d="M176 186C222 166 262 190 302 176C334 165 362 170 384 188" stroke="${ICON_ACC}" stroke-width="16" stroke-linecap="round" fill="none"/>
      <circle cx="262" cy="270" r="32" fill="${bg}"/><circle cx="262" cy="270" r="13" fill="${fg}"/></g>`,
    peak: `<path d="M64 392L206 176L268 262L318 196L448 392Z" fill="${fg}"/>
      <path d="M206 176L232 216L206 236L184 210Z" fill="${bg}" opacity=".35"/>
      <path d="M318 196V112" stroke="${fg}" stroke-width="12" stroke-linecap="round"/>
      <path d="M318 112L380 132L318 152Z" fill="${ICON_ACC}"/>`
  }[shape] || '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="${bg}"/>${body}</svg>`;
}
const iconURL = (shape, color) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(iconSVG(shape, color));

/* PNG of the icon (square, no rounded corners: the system rounds it itself). */
function iconPNG(size) {
  return new Promise(res => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = size;
      const x = c.getContext('2d'); x.fillStyle = ICON.color; x.fillRect(0, 0, size, size); x.drawImage(img, 0, 0, size, size);
      res(c.toDataURL('image/png'));
    };
    img.onerror = () => res(null);
    img.src = iconURL(ICON.shape, ICON.color);
  });
}
/* The preset colour closest to c (the home screen icon has to be a file on the server, so it uses a preset). */
function iconNearest(c) {
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const a = rgb(c);
  return ICON_SWATCHES.reduce((best, s) => {
    const d = rgb(s).reduce((n, v, i) => n + (v - a[i]) ** 2, 0);
    return d < best.d ? { s, d } : best;
  }, { s: ICON_SWATCHES[0], d: Infinity }).s;
}
/* Home screen icon (Android/Chrome): the manifest must keep its address, otherwise Chrome stops updating the installed
   app. So the page only stores the choice (shape and closest preset colour) in Cache Storage, and the service worker
   (sw.js) serves manifest.webmanifest with the icon files from icons/ that match it. A new icon URL makes Chrome offer
   the new icon at the next launch. */
const ICON_PREF = 'edgework-icon@' + new URL('./', location.href).href;
const iconChoice = () => (iconIsDefault() ? null : { shape: ICON.shape, hex: iconNearest(ICON.color).slice(1).toLowerCase() });
async function storeIconChoice() {
  if (!('caches' in window)) return;
  try {
    const c = await caches.open(ICON_PREF), ch = iconChoice();
    if (ch) await c.put('choice', new Response(JSON.stringify(ch), { headers: { 'Content-Type': 'application/json' } }));
    else await c.delete('choice');
  } catch (e) { }
}
async function applyIcon() {
  $('meta[name="theme-color"]').setAttribute('content', ICON.color);
  $('link[rel="icon"]').setAttribute('href', iconURL(ICON.shape, ICON.color));
  const head = $('#appicon'); if (head) head.innerHTML = iconSVG(ICON.shape, ICON.color);
  storeIconChoice();
  if (iconIsDefault()) { $('link[rel="apple-touch-icon"]').setAttribute('href', IS_TEST ? 'apple-touch-icon-dev.png' : 'apple-touch-icon.png'); return; }
  /* iPhone reads the touch icon only when the app is added; a generated one keeps the exact colour. */
  const p180 = await iconPNG(180);
  if (p180) $('link[rel="apple-touch-icon"]').setAttribute('href', p180);
}
function saveIcon() { delete ICON.man; try { localStorage.setItem(ICON_KEY, JSON.stringify(ICON)); } catch (e) { } applyIcon(); renderIconSettings(); }

/* ---------- settings card ---------- */
function renderIconSettings() {
  const box = $('#s-icons'); if (!box) return;
  box.innerHTML = ICON_SHAPES.map(sh => `<button type="button" class="icon-opt" data-ishape="${sh}" aria-pressed="${ICON.shape === sh}">
      <span class="icon-prev">${iconSVG(sh, ICON.color)}</span><span>${esc(t('s_icon_' + sh))}</span></button>`).join('');
  const cur = ICON.color.toLowerCase();
  $('#s-swatches').innerHTML = ICON_SWATCHES.map(c => `<button type="button" class="swatch" data-icolor="${c}" style="background:${c}" aria-pressed="${c.toLowerCase() === cur}" aria-label="${c}"></button>`).join('')
    + `<label class="swatch custom" style="background:${ICON_SWATCHES.some(c => c.toLowerCase() === cur) ? 'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)' : ICON.color}" aria-pressed="${!ICON_SWATCHES.some(c => c.toLowerCase() === cur)}">
        <input type="color" id="s-icolor" value="${ICON.color}" aria-label="${esc(t('s_icon_own'))}"></label>`;
  $('#s-icon-reset').hidden = iconIsDefault();
}
document.addEventListener('click', ev => {
  const sh = ev.target.closest('[data-ishape]'), co = ev.target.closest('[data-icolor]');
  if (sh) { ICON.shape = sh.dataset.ishape; saveIcon(); }
  else if (co) { ICON.color = co.dataset.icolor; saveIcon(); }
  else if (ev.target.closest('#s-icon-reset')) { ICON = { ...ICON_DEF }; saveIcon(); }
});
/* Live preview while dragging in the colour picker, saved when it closes. */
document.addEventListener('input', ev => {
  if (ev.target.id !== 's-icolor') return;
  ICON.color = ev.target.value;
  $$('.icon-prev').forEach((p, i) => { p.innerHTML = iconSVG(ICON_SHAPES[i], ICON.color); });
  const head = $('#appicon'); if (head) head.innerHTML = iconSVG(ICON.shape, ICON.color);
  ev.target.parentElement.style.background = ICON.color;
});
document.addEventListener('change', ev => { if (ev.target.id === 's-icolor') { ICON.color = ev.target.value; saveIcon(); } });

Object.assign(I18N.de, {
  s_icon: 'App-Icon', s_icon_board: 'Hangboard', s_icon_hold: 'Klettergriff', s_icon_peak: 'Gipfel',
  s_icon_color: 'Farbe', s_icon_own: 'Eigene Farbe', s_icon_reset: 'Standard wiederherstellen',
  s_icon_hint: 'Gilt sofort in der App. Auf Android übernimmt Chrome das Icon auf dem Startbildschirm von selbst: Öffne die App einmal, danach wird sie im Hintergrund aktualisiert, sobald sie geschlossen ist und das Handy im WLAN lädt. Eventuell fragt Chrome im ⋮-Menü nach. Eigene Farben erscheinen dort in der nächstliegenden Vorschlagsfarbe. Auf dem iPhone ändert sich das Icon nur, wenn du die App neu hinzufügst (vorher Sicherung speichern).'
});
Object.assign(I18N.en, {
  s_icon: 'App icon', s_icon_board: 'Hangboard', s_icon_hold: 'Climbing hold', s_icon_peak: 'Summit',
  s_icon_color: 'Colour', s_icon_own: 'Custom colour', s_icon_reset: 'Restore default',
  s_icon_hint: 'Applies right away in the app. On Android Chrome updates the home screen icon by itself: open the app once, then it is updated in the background once it is closed and the phone is charging on Wi-Fi. Chrome may ask in the ⋮ menu. Custom colours show there in the closest preset colour. On iPhone the icon only changes when you add the app again (save a backup first).'
});
