'use strict';
/* Board boulders from the Android helper app "Edgework Board-Sync" (Kilter, Tension, Moonboard).
   The helper shares a JSON file to Edgework (share target in the manifest, received by the service worker), or the
   same text can be pasted under Backup. Format:
   { app: 'edgework-sync', v: 1, ascents: [{ src: 'kilter'|'tension'|'moon', id, date: 'YYYY-MM-DD', name, grade, angle,
     tries, flash, mirror }] }
   Every ascent becomes a board ascent; ext = src:id keeps a second import from adding it again. */

const BS_AREA = { kilter: 'Kilterboard', tension: 'Tensionboard', moon: 'Moonboard' };
/* "6A+", "6a+/V3", "6A+/V3", "4b", "V5" → index in FONT, or null. */
function bsFontDiff(g) {
  if (g == null) return null;
  let s = String(g).trim();
  const v = /^V(\d+)$/i.exec(s);
  if (v) { const i = FONT_V.indexOf('V' + Number(v[1])); return i >= 0 ? i : null; }
  s = s.split('/')[0].trim().toUpperCase();
  const low = /^([345])([ABC])(\+?)$/.exec(s);
  if (low) s = low[1] + (low[2] === 'C' || low[3] ? '+' : '');
  const i = FONT.indexOf(s);
  return i >= 0 ? i : null;
}

function boardImport(data) {
  const list = Array.isArray(data.ascents) ? data.ascents : [];
  const have = new Set(state.entries.filter(e => e.ext).map(e => e.ext));
  let dupes = 0, bad = 0;
  const fresh = [];
  list.forEach(a => {
    if (!a || !a.id || !BS_AREA[a.src] || !/^\d{4}-\d{2}-\d{2}$/.test(a.date || '')) { bad++; return; }
    const ext = a.src + ':' + a.id;
    if (have.has(ext)) { dupes++; return; }
    const diff = bsFontDiff(a.grade);
    if (diff == null) { bad++; return; }
    const note = a.mirror ? t('bs_mirror') : '';
    const tries = Number(a.tries) > 0 ? Math.round(Number(a.tries)) : null;
    const e = {
      id: newId(), type: 'ascent', ts: new Date(a.date + 'T12:00:00').getTime(), kind: 'board', env: 'gym',
      flash: !!a.flash || tries === 1, name: String(a.name || '').slice(0, 120), area: BS_AREA[a.src], note,
      diff, grade: FONT[diff], ext
    };
    if (tries != null) e.attempts = tries;
    if (Number.isFinite(Number(a.angle)) && a.angle !== null) e.angle = Number(a.angle);
    have.add(ext); fresh.push(e);
  });
  if (fresh.length) {
    state.entries = [...fresh, ...state.entries];
    if (!persist()) { state.entries = state.entries.filter(e => !fresh.includes(e)); toast(t('quota')); return; }
  }
  const parts = [t('bs_new', { n: fresh.length })];
  if (dupes) parts.push(t('bs_dupes', { n: dupes }));
  if (bad) parts.push(t('bs_bad', { n: bad }));
  bsResult(parts.join(' · '), fresh.length);
  state.prefilled = false; render();
}
function bsResult(text, n) {
  const dlg = document.createElement('div');
  dlg.className = 'modal'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'bs-t');
  dlg.innerHTML = `<div class="modal-box"><h2 id="bs-t">${esc(t('bs_title'))}</h2><p>${esc(text)}</p>
    <div class="row">${n ? `<button type="button" class="btn" data-bs="hist">${esc(t('bs_show'))}</button>` : ''}<button type="button" class="btn ${n ? 'ghost' : ''}" data-bs="ok">${esc(t('news_ok'))}</button></div></div>`;
  const close = () => { dlg.remove(); document.removeEventListener('keydown', key); };
  const key = e => { if (e.key === 'Escape') close(); };
  dlg.addEventListener('click', e => {
    const b = e.target.closest('[data-bs]');
    if (b && b.dataset.bs === 'hist') { close(); const h = $('[data-tab="hist"]'); if (h) h.click(); }
    else if (b || e.target === dlg) close();
  });
  document.addEventListener('keydown', key);
  document.body.appendChild(dlg);
}
/* A file shared from the helper app: the service worker keeps it and opens ./?shared=1. */
async function bsReceiveShared() {
  if (!/[?&]shared=1/.test(location.search)) return;
  history.replaceState(null, '', location.pathname);
  try {
    const c = await caches.open('edgework-share|' + new URL('./', location.href).href);
    const key = new URL('./__shared', location.href).href;
    const res = await c.match(key);
    if (!res) return;
    const text = await res.text();
    await c.delete(key);
    await importText(text);
  } catch (e) { toast(t('b_bad')); }
}
setTimeout(bsReceiveShared, 300);

Object.assign(I18N.de, {
  bs_title: 'Board-Boulder übernommen', bs_new: '{n} neue Boulder', bs_dupes: '{n} schon vorhanden', bs_bad: '{n} ohne passenden Grad übersprungen',
  bs_show: 'Im Verlauf ansehen', bs_mirror: 'gespiegelt',
  ang_all: 'Alle Winkel', angle: 'Winkel', ph_angle: 'z. B. 40', m_pts_sess: 'Kletterpunkte pro Session',
  lvl_hint_board: 'Niveau = Ø deiner {n} schwersten Boulder pro Session. Jeder Punkt ist eine Board-Session, so siehst du den Vergleich von Session zu Session.',
  pts_hint_board: 'Kletterpunkte pro Session: Jede Gradstufe zählt {f}-mal so viel wie die darunter, ein Flash eine halbe Stufe mehr. Zeigt, wie viel du in einer Session geschafft hast.',
  bs_s_title: 'Board-Sync (Android)', bs_s_dl: 'Helfer-App laden', bs_s_more: 'Anleitung',
  bs_s_hint: 'Die Helfer-App holt geschaffte Boulder aus Kilter, Tension und Moonboard und schickt sie über das Teilen-Menü an Edgework. Edgework muss dafür über Chrome installiert sein.'
});
Object.assign(I18N.en, {
  bs_title: 'Board boulders added', bs_new: '{n} new boulders', bs_dupes: '{n} already there', bs_bad: '{n} skipped without a matching grade',
  bs_show: 'Show in history', bs_mirror: 'mirrored',
  ang_all: 'All angles', angle: 'Angle', ph_angle: 'e.g. 40', m_pts_sess: 'Climbing points per session',
  lvl_hint_board: 'Level = average of your {n} hardest boulders per session. Every point is one board session, so you compare session to session.',
  pts_hint_board: 'Climbing points per session: each grade step counts {f}× the one below, a flash half a step more. Shows how much you got done in a session.',
  bs_s_title: 'Board sync (Android)', bs_s_dl: 'Get helper app', bs_s_more: 'Guide',
  bs_s_hint: 'The helper app fetches sent boulders from Kilter, Tension and Moonboard and passes them to Edgework through the share menu. Edgework has to be installed through Chrome for this.'
});
