'use strict';
/* Logbook: entry forms, history, backup, settings, progress charts, timer. */

/* ---------- tabs + mode ---------- */
const LOG_TABS = ['log', 'hist', 'prog', 'timer'];
function showTab(tab) {
  if (tab !== 'settings') state.prevTab = tab;
  if (LOG_TABS.includes(tab)) state.lastLogTab = tab;
  state.tab = tab;
  const inPlan = tab === 'plan' || (tab === 'settings' && state.prevTab === 'plan');
  $$('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === (inPlan ? 'plan' : 'log')));
  $('#modeseg').hidden = tab === 'settings';
  $('nav.tabs').hidden = inPlan;
  $$('nav.tabs button').forEach(b => { if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  [...LOG_TABS, 'settings', 'plan'].forEach(v => { $('#v-' + v).hidden = v !== tab; });
  $('#gear').setAttribute('aria-pressed', tab === 'settings');
  window.scrollTo(0, 0);
  render();
}
$$('nav.tabs button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
$('#gear').addEventListener('click', () => showTab(state.tab === 'settings' ? state.prevTab : 'settings'));
$$('[data-mode]').forEach(b => b.addEventListener('click', () => showTab(b.dataset.mode === 'plan' ? 'plan' : state.lastLogTab)));

const LOG_FORMS = { hang: '#f-hang', kraft: '#f-kraft', ascent: '#f-asc', session: '#f-sess' };
function setLogType(type) {
  state.logType = type;
  $$('[data-lt]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lt === type));
  Object.entries(LOG_FORMS).forEach(([k, sel]) => { $(sel).hidden = k !== type; });
  renderPlanLink();
  if (typeof renderEditBar === 'function') renderEditBar();
}
$$('[data-lt]').forEach(b => b.addEventListener('click', () => setLogType(b.dataset.lt)));

function resetDates() { ['#h-date', '#k-date', '#a-date', '#ss-date'].forEach(id => { $(id).value = todayStr(); }); }

async function saveEntry(entry, errEl) {
  const old = state.editing && state.editing.type === entry.type ? state.entries.find(x => x.id === state.editing.id) : null;
  if (old) return updateEntry(old, entry, errEl);
  try {
    await saveRecord(entry);
    toast(t('saved'));
    afterSaveLink(entry);
    return true;
  } catch (e) {
    errEl.textContent = e && e.code === 'quota_exceeded' ? t('quota') : t('save_fail');
    return false;
  }
}
/* ---------- editing an entry from the history ----------
   The matching form is filled with the entry; saving replaces it (same id, same time if the day stays). */
function updateEntry(old, entry, errEl) {
  const next = { ...entry, id: old.id, ts: dateKey(entry.ts) === dateKey(old.ts) ? old.ts : entry.ts };
  if (old.ext) next.ext = old.ext;
  const i = state.entries.indexOf(old);
  state.entries[i] = next;
  if (!persist()) { state.entries[i] = old; errEl.textContent = t('quota'); return false; }
  endEdit(true);
  toast(t('edit_saved'));
  showTab('hist');
  return true;
}
function editEntry(e) {
  state.planLink = null;
  state.editing = { id: e.id, type: e.type };
  const day = dateKey(e.ts);
  if (e.type === 'hang') {
    applyHangFull(e); hangPrefillNote(null);
    $('#h-date').value = day; $('#h-rpe').value = e.rpe || ''; $('#h-note').value = e.note || ''; $('#h-test').checked = !!e.test;
  } else if (e.type === 'kraft') {
    $('#k-ex').value = e.ex; setKraftSets(e.sets); $('#k-bw').value = e.bw || ''; kraftPrefillNote(null);
    setKraftTest(!!e.test); if (e.test) $('#k-bwex').checked = !!e.bwex;
    $('#k-date').value = day; $('#k-note').value = e.note || '';
  } else if (e.type === 'ascent') {
    applyAscent(e, true); setAttempts(e.attempts != null ? e.attempts : null); $('#a-flash').checked = !!e.flash;
    $('#a-prefill').textContent = ''; $('#a-date').value = day; $('#a-note').value = e.note || '';
  } else {
    fillSessTypes(); $('#ss-type').value = e.stype; $('#ss-dur').value = e.dur || ''; $('#ss-rpe').value = e.rpe || '';
    $('#ss-desc').value = e.desc || ''; $('#ss-note').value = e.note || ''; $('#ss-date').value = day;
  }
  setLogType(e.type);
  showTab('log');
  window.scrollTo(0, 0);
}
function endEdit(saved) {
  const ed = state.editing; if (!ed) return;
  state.editing = null;
  if (ed.type === 'hang') { $('#h-note').value = ''; $('#h-rpe').value = ''; $('#h-test').checked = false; }
  else if (ed.type === 'kraft') { $('#k-note').value = ''; setKraftTest(false); }
  else if (ed.type === 'ascent') { $('#a-name').value = ''; $('#a-note').value = ''; setAttempts(null); }
  else ['#ss-dur', '#ss-rpe', '#ss-desc', '#ss-note'].forEach(id => { $(id).value = ''; });
  resetDates();
  renderEditBar();
  if (!saved) toast(t('edit_cancelled'));
}
function renderEditBar() {
  const ed = state.editing, show = !!ed && ed.type === state.logType;
  $('#editbar').hidden = !show;
  if (show) { const e = state.entries.find(x => x.id === ed.id); $('#editbar-t').textContent = t('edit_bar', { date: e ? dayDate(dateKey(e.ts)) : '' }); }
  Object.entries(LOG_FORMS).forEach(([k, sel]) => {
    const b = $(sel + ' [type="submit"]');
    b.textContent = ed && ed.type === k ? t('edit_save') : t(b.dataset.i);
  });
}
$('#editbar-x').addEventListener('click', () => endEdit(false));

function fillBw(force) { if (!S.bw) return; ['#h-bw', '#k-bw'].forEach(id => { if (force || !$(id).value) $(id).value = S.bw; }); }

/* Banner shown while the open form was filled from a planned session. */
function renderPlanLink() {
  const L = state.planLink, show = !!L && L.kind === state.logType;
  $('#planlink').hidden = !show;
  if (show) $('#planlink-t').textContent = t('plan_from', { s: L.label, date: dayDate(L.date) });
}
$('#planlink-x').addEventListener('click', () => { state.planLink = null; renderPlanLink(); });

let rowCounter = 0;
function numberRows(wrap) { $$('.setrow', wrap).forEach((r, i) => { r.querySelector('.n').textContent = i + 1; }); }

/* ---------- hangboard form ---------- */
const PROTO_DEFAULTS = {
  max: { hang: 10, rest: 0, reps: 1, sets: 5 }, rep: { hang: 7, rest: 3, reps: 6, sets: 3 },
  minedge: { hang: 10, rest: 0, reps: 1, sets: 4 }, long: { hang: 30, rest: 0, reps: 1, sets: 3 }
};
function fillSelect(sel, list) {
  const cur = $(sel).value;
  $(sel).innerHTML = list.map(x => `<option value="${esc(x.id)}">${esc(x[S.lang])}</option>`).join('');
  if (cur) $(sel).value = cur;
}
function addHangRow(edge, load) {
  const wrap = $('#h-rows');
  if (edge === undefined) {
    const prev = wrap.lastElementChild;
    edge = prev ? prev.querySelector('.ed').value : '20';
    load = prev ? prev.querySelector('.ld').value : '0';
  }
  rowCounter++;
  const row = document.createElement('div');
  row.className = 'setrow';
  row.innerHTML = `<span class="n"></span>
    <input class="ed" id="h-e-${rowCounter}" type="number" inputmode="decimal" min="1" step="1" placeholder="mm" aria-label="${esc(t('edge_mm'))}" value="${esc(edge)}">
    <input class="ld" id="h-l-${rowCounter}" type="number" inputmode="decimal" step="0.5" placeholder="0" aria-label="${esc(t('load_kg'))}" value="${esc(load)}">
    <button type="button" class="x" aria-label="−">×</button>`;
  row.querySelector('.x').addEventListener('click', () => { row.remove(); numberRows(wrap); dirty.hang = true; });
  wrap.appendChild(row); numberRows(wrap);
}
function setHangRows(edges, loads) { $('#h-rows').innerHTML = ''; edges.forEach((e, i) => addHangRow(String(e), String(loads[i] ?? 0))); }
function currentRows() {
  return $$('#h-rows .setrow').map(r => ({ e: parseFloat(r.querySelector('.ed').value), l: parseFloat(r.querySelector('.ld').value) }));
}
$('#h-add').addEventListener('click', () => { addHangRow(); dirty.hang = true; });

function lastHang(match) { return sorted().find(e => e.type === 'hang' && match(e)); }
function applyHang(e) {
  $('#h-hang').value = e.hang; $('#h-rest').value = e.rest; $('#h-reps').value = e.reps;
  setHangRows(edgesOf(e), loadsOf(e));
  if (e.bw) $('#h-bw').value = e.bw;
}
function applyHangFull(e) {
  $('#h-proto').value = e.proto; $('#h-grip').value = e.grip; $('#h-arm').value = armOf(e);
  applyHang(e);
}
let hangNoteEntry = null;
function hangPrefillNote(e) {
  hangNoteEntry = e;
  $('#h-prefill').textContent = e ? t('pf_hang', { date: shortDate(e.ts), proto: nameOf(PROTOS, e.proto), grip: nameOf(GRIPS, e.grip) }) : '';
}
function onHangCategoryChange() {
  const p = $('#h-proto').value, g = $('#h-grip').value, a = $('#h-arm').value;
  const m = lastHang(e => e.proto === p && e.grip === g && armOf(e) === a);
  if (m) { applyHang(m); hangPrefillNote(m); return; }
  hangPrefillNote(null);
  const d = PROTO_DEFAULTS[p]; if (!d) return;
  $('#h-hang').value = d.hang; $('#h-rest').value = d.rest; $('#h-reps').value = d.reps;
  const first = currentRows()[0] || { e: 20, l: 0 };
  setHangRows(Array(d.sets).fill(Number.isFinite(first.e) ? first.e : 20), Array(d.sets).fill(Number.isFinite(first.l) ? first.l : 0));
}
['#h-proto', '#h-grip', '#h-arm'].forEach(id => $(id).addEventListener('change', onHangCategoryChange));
$('#f-hang').addEventListener('input', () => { dirty.hang = true; });

$('#f-hang').addEventListener('submit', async ev => {
  ev.preventDefault();
  const err = $('#h-err'); err.textContent = '';
  const rows = currentRows();
  const hang = num('#h-hang');
  if (!rows.length) { err.textContent = t('e_sets'); return; }
  if (rows.some(r => !Number.isFinite(r.e) || r.e <= 0)) { err.textContent = t('e_edge'); return; }
  if (!hang || hang <= 0) { err.textContent = t('e_hang'); return; }
  const isTest = $('#h-test').checked, lift = $('#h-grip').value === 'lift';
  if (isTest && !lift && !num('#h-bw')) { err.textContent = t('e_test_bw'); return; }
  /* Endurance test (repeaters to failure): the reps are the result and have to be entered. */
  if (isTest && $('#h-proto').value === 'rep' && !num('#h-reps')) { err.textContent = t('e_etest_reps'); return; }
  const edges = rows.map(r => r.e), loads = rows.map(r => (Number.isFinite(r.l) ? r.l : 0));
  const entry = {
    id: newId(), type: 'hang', ts: dateToTs($('#h-date').value),
    proto: $('#h-proto').value, grip: $('#h-grip').value, arm: $('#h-arm').value,
    edges, loads, sets: edges.length,
    edge: Math.round(avg(edges) * 10) / 10, load: Math.round(avg(loads) * 10) / 10,
    hang, rest: num('#h-rest') || 0, reps: Math.max(1, Math.round(num('#h-reps') || 1)),
    bw: num('#h-bw'), rpe: num('#h-rpe'), note: $('#h-note').value.trim()
  };
  if (isTest) entry.test = true;
  if (isTest && entry.proto === 'rep') entry.etest = true;
  if (await saveEntry(entry, err)) { $('#h-note').value = ''; $('#h-rpe').value = ''; $('#h-test').checked = false; hangPrefillNote(null); }
});

/* ---------- strength form ---------- */
function addSetRow(r = '', kg = '') {
  const wrap = $('#k-sets');
  const prev = wrap.lastElementChild;
  if (prev && r === '' && kg === '') { r = prev.querySelector('.r').value; kg = prev.querySelector('.kg').value; }
  rowCounter++;
  const row = document.createElement('div');
  row.className = 'setrow';
  row.innerHTML = `<span class="n"></span>
    <input class="r" id="k-r-${rowCounter}" type="number" inputmode="numeric" min="0" step="1" aria-label="${esc(t('reps_short'))}" value="${esc(r)}">
    <input class="kg" id="k-kg-${rowCounter}" type="number" inputmode="decimal" step="0.5" placeholder="0" aria-label="${esc(t('addkg'))}" value="${esc(kg)}">
    <button type="button" class="x" aria-label="−">×</button>`;
  row.querySelector('.x').addEventListener('click', () => { row.remove(); numberRows(wrap); dirty.kraft = true; });
  wrap.appendChild(row); numberRows(wrap);
}
function setKraftSets(sets) { $('#k-sets').innerHTML = ''; sets.forEach(s => addSetRow(String(s.r), s.kg ? String(s.kg) : '')); }
$('#k-add').addEventListener('click', () => { addSetRow(); dirty.kraft = true; });
$('#f-kraft').addEventListener('input', () => { dirty.kraft = true; });

const normEx = s => String(s || '').trim().toLowerCase();
function lastKraft(ex) { return sorted().find(e => e.type === 'kraft' && (ex == null || normEx(e.ex) === normEx(ex))); }
let kraftNoteEntry = null;
function kraftPrefillNote(e) { kraftNoteEntry = e; $('#k-prefill').textContent = e ? t('pf_kraft', { date: shortDate(e.ts) }) : ''; }
function setKraftTest(on) {
  $('#k-test').checked = on;
  $('#k-bwex-l').hidden = !on;
  if (on) $('#k-bwex').checked = guessBwEx($('#k-ex').value);
}
$('#k-test').addEventListener('change', () => setKraftTest($('#k-test').checked));
$('#k-ex').addEventListener('change', () => {
  if ($('#k-test').checked) $('#k-bwex').checked = guessBwEx($('#k-ex').value);
  const m = lastKraft($('#k-ex').value);
  if (m) { setKraftSets(m.sets); if (m.bw) $('#k-bw').value = m.bw; }
  kraftPrefillNote(m || null);
});
function fillExList() {
  const used = [...new Set(sorted().filter(e => e.type === 'kraft').map(e => e.ex))];
  const all = [...used, ...BASE_EX[S.lang].filter(x => !used.some(u => normEx(u) === normEx(x)))];
  $('#exlist').innerHTML = all.map(x => `<option value="${esc(x)}"></option>`).join('');
}
$('#f-kraft').addEventListener('submit', async ev => {
  ev.preventDefault();
  const err = $('#k-err'); err.textContent = '';
  const ex = $('#k-ex').value.trim();
  if (!ex) { err.textContent = t('e_ex'); return; }
  const sets = $$('#k-sets .setrow').map(row => ({
    r: parseFloat(row.querySelector('.r').value), kg: parseFloat(row.querySelector('.kg').value) || 0
  })).filter(s => Number.isFinite(s.r) && s.r > 0).map(s => ({ r: Math.round(s.r), kg: s.kg }));
  if (!sets.length) { err.textContent = t('e_kset'); return; }
  const isTest = $('#k-test').checked, bwex = isTest ? $('#k-bwex').checked : guessBwEx(ex);
  const bw = num('#k-bw') || (isTest ? S.bw : null);
  if (isTest && bwex && !bw) { err.textContent = t('e_test_bw'); return; }
  const entry = { id: newId(), type: 'kraft', ts: dateToTs($('#k-date').value), ex, sets, bw, bwex, note: $('#k-note').value.trim() };
  if (isTest) entry.test = true;
  if (await saveEntry(entry, err)) { $('#k-note').value = ''; setKraftTest(false); kraftPrefillNote(null); }
});

/* ---------- ascents form ---------- */
const asc = { kind: 'boulder', env: 'rock', att: null };
function lastAscent(kind, env) { return sorted().find(e => e.type === 'ascent' && (!kind || e.kind === kind) && (!env || e.env === env)); }
/* Rebuilds the grade list for the current kind/env; `pick` is the stored grade of an entry to preselect. */
function buildGradeSelect(pick) {
  const sc = catScale(asc.kind, asc.env);
  let want = null;
  const src = pick || lastAscent(asc.kind, asc.env);
  if (src) want = sc.value(src);
  if (want == null) want = sc.numeric ? Math.round((S.gym[asc.kind].min + S.gym[asc.kind].max) / 2) : sc.value({ diff: (asc.kind === 'route' ? FR : FONT).indexOf(asc.kind === 'route' ? '6a' : '6A') });
  $('#a-grade').innerHTML = sc.options.map(o => `<option value="${o.v}"${o.v === want ? ' selected' : ''}>${esc(o.label)}</option>`).join('');
  $('#a-scale').textContent = sc.title;
}
/* Board boulders: only under gym; the place field names the board instead of the gym, with the common ones as chips. */
const BOARDS = ['Kilterboard', 'Moonboard', 'Tensionboard'];
function renderBoardChips() {
  const box = $('#a-boards'); box.hidden = asc.kind !== 'board';
  $('#a-angle-f').hidden = asc.kind !== 'board';
  const cur = $('#a-area').value.trim().toLowerCase();
  box.innerHTML = BOARDS.map(n => `<button type="button" class="chip" data-board="${esc(n)}" aria-pressed="${n.toLowerCase() === cur}">${esc(n)}</button>`).join('');
}
function setAsc(kind, env, pick) {
  if (kind === 'board' && env !== 'gym') kind = 'boulder';
  asc.kind = kind; asc.env = env;
  const board = kind === 'board';
  $$('[data-ak]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ak === kind));
  $('[data-ak="board"]').hidden = env !== 'gym';
  $$('[data-env]').forEach(b => b.setAttribute('aria-pressed', b.dataset.env === env));
  $('#a-area-l').dataset.i = board ? 'boardname' : env === 'gym' ? 'gymname' : 'area';
  $('#a-area-l').textContent = t($('#a-area-l').dataset.i);
  $('#a-area').dataset.iph = board ? 'ph_board' : env === 'gym' ? 'ph_gym' : 'ph_area';
  $('#a-area').placeholder = t($('#a-area').dataset.iph);
  buildGradeSelect(pick);
  fillAreaList();
  renderBoardChips();
}
function ascPlaceDefault() {
  const last = lastAscent(asc.kind, asc.env);
  if (last && last.area) return last.area;
  if (asc.kind === 'board') return BOARDS[0];
  return asc.env === 'gym' ? (S.gym[asc.kind].name || '') : '';
}
$('#a-boards').addEventListener('click', ev => {
  const b = ev.target.closest('[data-board]'); if (!b) return;
  $('#a-area').value = b.dataset.board; renderBoardChips(); dirty.ascent = true;
});
$('#a-area').addEventListener('input', renderBoardChips);
$$('[data-ak]').forEach(b => b.addEventListener('click', () => { setAsc(b.dataset.ak, asc.env); $('#a-area').value = ascPlaceDefault(); renderBoardChips(); dirty.ascent = true; }));
$$('[data-env]').forEach(b => b.addEventListener('click', () => { setAsc(asc.kind, b.dataset.env); $('#a-area').value = ascPlaceDefault(); renderBoardChips(); dirty.ascent = true; }));
$('#f-asc').addEventListener('input', () => { dirty.ascent = true; });

/* Flash and attempts stay consistent: flash = 1 attempt, 2+ attempts = no flash. */
function setAttempts(n) {
  asc.att = n;
  $('#a-att').textContent = n == null ? '–' : String(n);
  $('#a-flash').checked = n === 1;
}
$('#a-plus').addEventListener('click', () => { setAttempts(asc.att == null ? 1 : Math.min(999, asc.att + 1)); dirty.ascent = true; });
$('#a-minus').addEventListener('click', () => { if (asc.att == null) return; setAttempts(asc.att <= 1 ? null : asc.att - 1); dirty.ascent = true; });
$('#a-flash').addEventListener('change', () => { setAttempts($('#a-flash').checked ? 1 : null); });

function fillAreaList() {
  const board = asc.kind === 'board';
  const areas = [...new Set(sorted().filter(e => e.type === 'ascent' && e.env === asc.env && (e.kind === 'board') === board && e.area).map(e => e.area))];
  if (board) BOARDS.forEach(n => { if (!areas.includes(n)) areas.push(n); });
  else if (asc.env === 'gym') ['boulder', 'route'].forEach(k => { const n = S.gym[k].name; if (n && !areas.includes(n)) areas.push(n); });
  $('#arealist').innerHTML = areas.map(a => `<option value="${esc(a)}"></option>`).join('');
}
function applyAscent(e, withName) {
  setAsc(e.kind, e.env || 'rock', e);
  $('#a-area').value = e.area || ''; $('#a-angle').value = e.kind === 'board' && ascAngle(e) != null ? ascAngle(e) : ''; renderBoardChips();
  if (withName) $('#a-name').value = e.name || '';
}
$('#f-asc').addEventListener('submit', async ev => {
  ev.preventDefault();
  const err = $('#a-err'); err.textContent = '';
  const sc = catScale(asc.kind, asc.env);
  const v = parseInt($('#a-grade').value, 10);
  if (!Number.isFinite(v)) { err.textContent = t('e_grade'); return; }
  const entry = {
    id: newId(), type: 'ascent', ts: dateToTs($('#a-date').value), kind: asc.kind, env: asc.env,
    flash: $('#a-flash').checked, name: $('#a-name').value.trim(), area: $('#a-area').value.trim(), note: $('#a-note').value.trim()
  };
  if (sc.numeric) { entry.gnum = v; entry.gym = 'g1'; entry.grade = String(v); }
  else { entry.diff = sc.toDiff(v); entry.grade = (asc.kind === 'route' ? FR : FONT)[entry.diff]; }
  if (asc.att != null) entry.attempts = asc.att;
  if (asc.kind === 'board' && num('#a-angle') != null) entry.angle = num('#a-angle');
  if (await saveEntry(entry, err)) {
    $('#a-name').value = ''; $('#a-note').value = ''; setAttempts(null); $('#a-prefill').textContent = '';
  }
});

/* ---------- session form (climbing and other sessions) ---------- */
function fillSessTypes() {
  const cur = $('#ss-type').value;
  $('#ss-type').innerHTML = allTypes().filter(x => !['hang', 'kraft', 'rest'].includes(x.id))
    .map(x => `<option value="${esc(x.id)}">${esc(typeName(x.id))}</option>`).join('');
  if (cur && allTypes().some(x => x.id === cur)) $('#ss-type').value = cur;
}
$('#f-sess').addEventListener('submit', async ev => {
  ev.preventDefault();
  const err = $('#ss-err'); err.textContent = '';
  const stype = $('#ss-type').value;
  if (!stype) { err.textContent = t('e_stype'); return; }
  const entry = {
    id: newId(), type: 'session', ts: dateToTs($('#ss-date').value), stype,
    dur: num('#ss-dur'), rpe: num('#ss-rpe'), desc: $('#ss-desc').value.trim(), note: $('#ss-note').value.trim()
  };
  if (await saveEntry(entry, err)) { ['#ss-dur', '#ss-rpe', '#ss-desc', '#ss-note'].forEach(id => { $(id).value = ''; }); }
});

/* ---------- prefill ---------- */
let ascNoteEntry = null;
function initialPrefill() {
  if (state.prefilled) return;
  state.prefilled = true;
  const h = lastHang(() => true);
  if (h && !dirty.hang) { applyHangFull(h); hangPrefillNote(h); }
  const k = lastKraft(null);
  if (k && !dirty.kraft) { $('#k-ex').value = k.ex; setKraftSets(k.sets); if (k.bw) $('#k-bw').value = k.bw; kraftPrefillNote(k); }
  const a = lastAscent();
  if (a && !dirty.ascent) { applyAscent(a); ascNoteEntry = a; $('#a-prefill').textContent = t('pf_asc', { date: shortDate(a.ts) }); }
}
function prefill(e) {
  resetDates();
  state.planLink = null;
  if (e.type === 'hang') { applyHangFull(e); hangPrefillNote(e); setLogType('hang'); }
  else if (e.type === 'ascent') { applyAscent(e, true); setAttempts(null); $('#a-prefill').textContent = ''; setLogType('ascent'); }
  else if (e.type === 'session') { fillSessTypes(); $('#ss-type').value = e.stype; $('#ss-dur').value = e.dur || ''; $('#ss-desc').value = e.desc || ''; setLogType('session'); }
  else { $('#k-ex').value = e.ex; setKraftSets(e.sets); if (e.bw) $('#k-bw').value = e.bw; kraftPrefillNote(e); setLogType('kraft'); }
  showTab('log');
  toast(t('prefilled_toast'));
}

/* ---------- descriptions ---------- */
const signed = l => (l > 0 ? '+' + fmt(l) : l < 0 ? '−' + fmt(-l) : '0');
function loadStr(e) {
  const ls = loadsOf(e), a = avg(ls);
  if (isLift(e)) {
    let s = (ls.every(x => x === ls[0]) ? fmt(ls[0]) : ls.map(x => fmt(x)).join('/')) + ' kg';
    if (e.bw) s += ' (' + fmt(a / e.bw * 100, 0) + ' ' + t('pctbw') + ')';
    return s;
  }
  let s = ls.every(x => x === ls[0]) ? (ls[0] ? signed(ls[0]) + ' kg' : t('bwonly')) : ls.map(signed).join('/') + ' kg';
  if (e.bw) s += ' (' + fmt((e.bw + a) / e.bw * 100, 0) + ' ' + t('pctbw') + ')';
  return s;
}
function edgeStr(e) {
  const ed = edgesOf(e);
  if (ed.every(x => x === ed[0])) return fmt(ed[0], 1) + ' mm';
  return ed.map(x => fmt(x, 1)).join('/') + ' mm (Ø ' + fmt(avg(ed), 1) + ')';
}
const gripLabel = e => nameOf(GRIPS, e.grip) + (armOf(e) === '1' ? ' · ' + t('one').toLowerCase() : '');
const attStr = n => (n === 1 ? t('att_1') : t('att_n', { n }));
const hangTiming = e => (e.reps > 1 ? `${fmt(e.hang, 0)} s / ${fmt(e.rest, 0)} s` : `${fmt(e.hang, 0)} s`);
const setsStr = sets => (sets || []).map(s => s.kg ? `${s.r} × ${fmt(s.kg)} kg` : `${s.r} ${t('u_reps')}`).join(' · ');

/* ---------- test values ---------- */
const BWEX_RE = /klimm|pull|chin|dip|lock|lever|einarm|one-arm|muscle|liegest|push|campus/i;
const guessBwEx = ex => BWEX_RE.test(ex || '');
const epley = (load, reps) => load * (1 + reps / 30);
/* Hangboard test: the heaviest set; total = body weight + added weight. */
function hangTestTotal(e) {
  const ed = edgesOf(e), ls = loadsOf(e), i = ls.indexOf(Math.max(...ls));
  return { total: bwPart(e) + ls[i], edge: ed[i], load: ls[i] };
}
/* Max test vs. endurance test (repeaters 7/3 to failure at ~60 % of the max; result = reps). */
const isETest = e => !!e.test && e.type === 'hang' && (!!e.etest || e.proto === 'rep');
const isMaxTest = e => !!e.test && e.type === 'hang' && !isETest(e) && (!!e.bw || isLift(e));
/* Estimated 1RM as total load (body weight included for body-weight exercises), best set by the Epley formula. */
function kraftOrm(e) {
  const bwex = e.bwex ?? guessBwEx(e.ex), bw = e.bw || S.bw || 0;
  if (bwex && !bw) return null;
  return { total: Math.max(...e.sets.map(s => epley((bwex ? bw : 0) + (s.kg || 0), s.r))), bwex, bw };
}
function describe(e) {
  if (e.type === 'ascent') {
    const g = gradeText(e);
    return {
      t: `${e.name || t(e.kind)} · ${g}${e.flash ? ' · ' + t('flash') : ''}`,
      d: [t(e.kind) + ' ' + g, e.kind === 'board' ? '' : t(e.env === 'gym' ? 'gym' : 'rock'), e.flash ? t('flash') : (e.attempts ? attStr(e.attempts) : ''), e.area, e.kind === 'board' && ascAngle(e) != null ? ascAngle(e) + '°' : ''].filter(Boolean).join(' · ')
    };
  }
  const tag = e.test ? t('test_tag') + ' · ' : '';
  if (e.type === 'hang') {
    const tt = isMaxTest(e) ? hangTestTotal(e) : null;
    if (isETest(e)) return { t: `${t('etest_tag')} · ${gripLabel(e)} · ${edgeStr(e)}`, d: `${t('etest_res', { n: e.reps })} · ${hangTiming(e)} · ${loadStr(e)}` };
    return {
      t: `${tag}${gripLabel(e)} · ${edgeStr(e)}`,
      d: tt ? t('test_max', { kg: fmt(tt.total), p: e.bw ? fmt(tt.total / e.bw * 100, 0) : '–', e: fmt(tt.edge, 1) }) + ` · ${hangTiming(e)}`
        : `${nameOf(PROTOS, e.proto)} · ${edgesOf(e).length} × ${e.reps} · ${hangTiming(e)} · ${loadStr(e)}${e.rpe ? ' · RPE ' + e.rpe : ''}`
    };
  }
  if (e.type === 'kraft' && e.test) {
    const o = kraftOrm(e);
    return { t: tag + e.ex, d: setsStr(e.sets) + (o ? ' · ' + t('test_orm', { kg: o.bwex ? signed(o.total - o.bw) : fmt(o.total) }) : '') };
  }
  if (e.type === 'session') {
    const day = dateKey(e.ts);
    const n = state.entries.filter(x => x.type === 'ascent' && dateKey(x.ts) === day).length;
    return {
      t: typeName(e.stype) + (e.dur ? ` · ${fmt(e.dur, 0)} ${t('min')}` : ''),
      d: [e.desc, e.rpe ? 'RPE ' + e.rpe : '', n ? (n === 1 ? t('asc_same_day_1') : t('asc_same_day', { n })) : ''].filter(Boolean).join(' · ')
    };
  }
  return { t: e.ex, d: setsStr(e.sets) };
}

/* ---------- history ---------- */
$$('[data-hf]').forEach(b => b.addEventListener('click', () => {
  state.histFilter = b.dataset.hf;
  $$('[data-hf]').forEach(x => x.setAttribute('aria-pressed', x === b));
  renderHist();
}));
function renderStats() {
  const days = new Set(state.entries.map(e => dateKey(e.ts)));
  const now = new Date(); const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const d30 = Date.now() - 30 * 864e5;
  let w = 0, m = 0;
  days.forEach(k => { const ts = new Date(k + 'T12:00:00').getTime(); if (ts >= monday.getTime()) w++; if (ts >= d30) m++; });
  $('#s-week').textContent = w; $('#s-30').textContent = m; $('#s-total').textContent = state.entries.length;
}
function renderHist() {
  renderStats();
  const list = sorted().filter(e => state.histFilter === 'all' || e.type === state.histFilter);
  const box = $('#hist');
  if (!list.length) {
    box.innerHTML = `<div class="card">${emptyBox(t('empty_hist_t'), t('empty_hist'))}</div>`;
    return;
  }
  const groups = [];
  list.forEach(e => { const k = dateKey(e.ts); const g = groups[groups.length - 1]; if (g && g.k === k) g.items.push(e); else groups.push({ k, items: [e] }); });
  box.innerHTML = groups.map(g => `<div class="day"><h3>${esc(new Date(g.k + 'T12:00:00').toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }))}</h3>
    ${g.items.map(e => { const x = describe(e); return `<div class="entry ${e.type}"><span class="tag"></span><div>
      <div class="t">${esc(x.t)}</div><div class="d">${esc(x.d)}</div>${e.note ? `<div class="note">${esc(e.note)}</div>` : ''}
      <div class="acts"><button type="button" data-edit="${esc(e.id)}">${esc(t('edit'))}</button><button type="button" data-again="${esc(e.id)}">${esc(t('again'))}</button>${e.type !== 'ascent' ? `<button type="button" data-toplan="${esc(e.id)}">${esc(t('to_plan'))}</button>` : ''}<button type="button" data-del="${esc(e.id)}">${esc(t('del'))}</button></div>
    </div></div>`; }).join('')}</div>`).join('');
}
$('#hist').addEventListener('click', async ev => {
  const again = ev.target.closest('[data-again]'), del = ev.target.closest('[data-del]'), toplan = ev.target.closest('[data-toplan]');
  const edit = ev.target.closest('[data-edit]');
  if (edit) { const e = state.entries.find(x => x.id === edit.dataset.edit); if (e) editEntry(e); return; }
  if (again) { const e = state.entries.find(x => x.id === again.dataset.again); if (e) { if (state.editing) endEdit(true); prefill(e); } }
  if (toplan) openPlanFromEntry(toplan.dataset.toplan);
  if (del) {
    if (!del.classList.contains('armed')) {
      del.classList.add('armed'); del.textContent = t('del_sure');
      setTimeout(() => { del.classList.remove('armed'); del.textContent = t('del'); }, 3500);
      return;
    }
    if (state.editing && state.editing.id === del.dataset.del) endEdit(true);
    try { await removeRecord(del.dataset.del); toast(t('deleted')); } catch (e) { toast(t('del_fail')); }
  }
});

/* ---------- backup ---------- */
const LAST_KEY = NS + '.lastBackup';
const exportJSON = () => JSON.stringify({ app: 'griffbuch', version: 3, exported: new Date().toISOString(), bw: S.bw, entries: sorted(), plan: P });
function showLastBackup() {
  let ts = null; try { ts = localStorage.getItem(LAST_KEY); } catch (e) { }
  $('#x-last').textContent = ts ? t('last_backup', { date: new Date(+ts).toLocaleDateString(locale()) }) : '';
}
/* Export: download as a file, or share (mail, messenger, cloud …) where the phone supports sharing files. */
const backupName = () => (IS_TEST ? 'edgework-dev-backup-' : 'edgework-backup-') + todayStr() + '.json';
const backupFile = () => new File([exportJSON()], backupName(), { type: 'application/json' });
const canShareFiles = () => {
  try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [new File(['{}'], 'x.json', { type: 'application/json' })] })); } catch (e) { return false; }
};
function backupDone() {
  try { localStorage.setItem(LAST_KEY, String(Date.now())); localStorage.removeItem(SNOOZE_KEY); } catch (e) { }
  showLastBackup(); renderBackupReminder();
}
function hasBackupData() { if (!state.entries.length && !P.blocks.length) { toast(t('b_none')); return false; } return true; }
function backupDownload() {
  if (!hasBackupData()) return;
  const f = backupFile(), a = document.createElement('a');
  a.href = URL.createObjectURL(f); a.download = f.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  backupDone(); toast(t('b_saved'));
}
async function backupShare() {
  if (!hasBackupData()) return;
  try {
    await navigator.share({ files: [backupFile()], title: t('bk_share_title'), text: t('bk_share_text', { date: new Date().toLocaleDateString(locale()) }) });
    backupDone(); toast(t('bk_shared'));
  } catch (e) { if (!e || e.name !== 'AbortError') toast(t('bk_share_fail')); }
}
$('#x-save').addEventListener('click', backupDownload);
$('#x-share').addEventListener('click', backupShare);

/* Reminder: a banner above "planned for today" once the last backup is older than the chosen interval
   (without any backup: once the oldest entry is). "Later" hides it for a day. */
const SNOOZE_KEY = NS + '.backupSnooze';
const BK_STEPS = [0, 3, 7, 14, 30];
function backupAge() {
  let last = null, snooze = null;
  try { last = +localStorage.getItem(LAST_KEY) || null; snooze = +localStorage.getItem(SNOOZE_KEY) || null; } catch (e) { }
  const since = last || (state.entries.length ? Math.min(...state.entries.map(e => e.ts)) : null);
  return { last, snooze, days: since ? Math.floor((Date.now() - since) / 864e5) : null };
}
function renderBackupReminder() {
  const box = $('#bremind'); if (!box) return;
  const a = backupAge(), due = S.bremind > 0 && (state.entries.length || P.blocks.length) && a.days != null && a.days >= S.bremind && !(a.snooze && a.snooze > Date.now());
  box.hidden = !due;
  if (!due) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="card bk-remind"><b>${esc(t(a.last ? 'bk_due' : 'bk_due_never', { n: a.days }))}</b>
    <span class="prefill">${esc(t('bk_due_hint'))}</span>
    <div class="row"><button type="button" class="btn small" data-bk="download">${esc(t('bk_download'))}</button>
      ${canShareFiles() ? `<button type="button" class="btn small" data-bk="share">${esc(t('bk_share'))}</button>` : ''}
      <button type="button" class="btn ghost small" data-bk="later">${esc(t('bk_later'))}</button></div></div>`;
}
$('#bremind').addEventListener('click', ev => {
  const b = ev.target.closest('[data-bk]'); if (!b) return;
  if (b.dataset.bk === 'download') backupDownload();
  else if (b.dataset.bk === 'share') backupShare();
  else { try { localStorage.setItem(SNOOZE_KEY, String(Date.now() + 864e5)); } catch (e) { } renderBackupReminder(); }
});
function renderBackupSettings() {
  $('#x-share').hidden = !canShareFiles();
  $('#s-bremind').innerHTML = BK_STEPS.map(n => `<button type="button" data-bkn="${n}" aria-pressed="${S.bremind === n}">${esc(t('bk_n' + n))}</button>`).join('');
}
$('#s-bremind').addEventListener('click', ev => {
  const b = ev.target.closest('[data-bkn]'); if (!b) return;
  S.bremind = Number(b.dataset.bkn); saveSettings(); renderBackupSettings(); renderBackupReminder();
});
/* Adds plan parts from a backup that are not here yet (matched by id). */
function mergePlan(p) {
  if (!p || typeof p !== 'object') return false;
  let changed = false;
  ['blocks', 'templates', 'types'].forEach(k => {
    (Array.isArray(p[k]) ? p[k] : []).forEach(x => { if (x && x.id && !P[k].some(y => y.id === x.id)) { P[k].push(x); changed = true; } });
  });
  (Array.isArray(p.done) ? p.done : []).forEach(d => {
    if (d && !P.done.some(x => x.date === d.date && x.sid === d.sid && x.iid === d.iid)) { P.done.push(d); changed = true; }
  });
  if (changed) savePlan();
  return changed;
}
async function importText(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { toast(t('b_bad')); return; }
  if (data && data.app === 'edgework-sync') { boardImport(data); return; }
  const list = Array.isArray(data) ? data : data && Array.isArray(data.entries) ? data.entries : null;
  if (!list) { toast(t('b_bad')); return; }
  const have = new Set(state.entries.map(e => e.id));
  const fresh = list.filter(e => e && e.id && ['hang', 'kraft', 'ascent', 'session'].includes(e.type) && Number.isFinite(e.ts) && !have.has(e.id)).map(migrate);
  state.entries = [...fresh, ...state.entries];
  if (data.bw && !S.bw) { S.bw = data.bw; saveSettings(); fillBw(); }
  if (!persist()) { state.entries = state.entries.filter(e => !fresh.includes(e)); toast(t('quota')); return; }
  const planChanged = mergePlan(data.plan);
  toast(fresh.length ? t('b_imported', { n: fresh.length }) : planChanged ? t('b_plan_imported') : t('b_dupes'));
  state.prefilled = false; fillSessTypes(); render();
}
$('#x-import').addEventListener('click', () => $('#x-file').click());
$('#x-file').addEventListener('change', async ev => {
  const f = ev.target.files && ev.target.files[0]; if (!f) return;
  await importText(await f.text()); ev.target.value = '';
});
$('#x-paste').addEventListener('click', async () => {
  const txt = $('#x-text').value.trim(); if (!txt) { toast(t('b_paste_first')); return; }
  await importText(txt); $('#x-text').value = '';
});

/* ---------- settings view ---------- */
function typeInUse(id) {
  const inSessions = list => (list || []).some(s => s.type === id);
  return P.blocks.some(b => inSessions(b.sessions) || inSessions(b.sessionsB) || Object.values(b.overrides || {}).some(inSessions)) ||
    P.templates.some(x => x.type === id) || state.entries.some(e => e.type === 'session' && e.stype === id);
}
function renderSettings() {
  $$('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === S.lang));
  $$('[data-scb]').forEach(b => b.setAttribute('aria-pressed', b.dataset.scb === S.scales.boulder));
  $$('[data-scr]').forEach(b => b.setAttribute('aria-pressed', b.dataset.scr === S.scales.route));
  if (document.activeElement !== $('#s-bw')) $('#s-bw').value = S.bw || '';
  [['b', 'boulder'], ['r', 'route']].forEach(([k, kind]) => {
    const g = S.gym[kind];
    $(`#s-g${k}-on`).checked = g.on;
    $(`#s-g${k}-range`).hidden = !g.on;
    if (document.activeElement !== $(`#s-g${k}-min`)) $(`#s-g${k}-min`).value = g.min;
    if (document.activeElement !== $(`#s-g${k}-max`)) $(`#s-g${k}-max`).value = g.max;
    if (document.activeElement !== $(`#s-g${k}-name`)) $(`#s-g${k}-name`).value = g.name || '';
  });
  $('#s-types').innerHTML = P.types.length
    ? P.types.map(x => `<div class="row"><span>${esc(x.name)}</span><button type="button" class="btn danger small" data-deltype="${esc(x.id)}">${esc(t('del'))}</button></div>`).join('')
    : hintP(t('s_types_none'));
  showLastBackup();
  renderBackupSettings();
  $('#s-fb').checked = S.fb;
  renderIconSettings();
}
$('#s-types').addEventListener('click', ev => {
  const b = ev.target.closest('[data-deltype]'); if (!b) return;
  if (typeInUse(b.dataset.deltype)) { toast(t('s_type_used')); return; }
  P.types = P.types.filter(x => x.id !== b.dataset.deltype); savePlan(); fillSessTypes(); renderSettings();
});
function settingsChanged() {
  saveSettings();
  applyI18n();
  refreshLabels();
  setAsc(asc.kind, asc.env);
  render();
}
$$('[data-lang]').forEach(b => b.addEventListener('click', () => { S.lang = b.dataset.lang; settingsChanged(); }));
$$('[data-scb]').forEach(b => b.addEventListener('click', () => { S.scales.boulder = b.dataset.scb; settingsChanged(); }));
$$('[data-scr]').forEach(b => b.addEventListener('click', () => { S.scales.route = b.dataset.scr; settingsChanged(); }));
$('#s-bw').addEventListener('change', () => {
  const v = parseFloat($('#s-bw').value);
  S.bw = Number.isFinite(v) && v > 0 ? v : null; saveSettings(); persist(); fillBw(true);
});
[['b', 'boulder'], ['r', 'route']].forEach(([k, kind]) => {
  $(`#s-g${k}-on`).addEventListener('change', ev => { S.gym[kind].on = ev.target.checked; settingsChanged(); });
  const range = () => {
    const lo = parseInt($(`#s-g${k}-min`).value, 10), hi = parseInt($(`#s-g${k}-max`).value, 10);
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo < 0 || hi <= lo || hi > 50) { toast(t('s_range_bad')); renderSettings(); return; }
    S.gym[kind].min = lo; S.gym[kind].max = hi; settingsChanged();
  };
  $(`#s-g${k}-min`).addEventListener('change', range);
  $(`#s-g${k}-max`).addEventListener('change', range);
  $(`#s-g${k}-name`).addEventListener('change', ev => { S.gym[kind].name = ev.target.value.trim(); saveSettings(); fillAreaList(); });
});

/* Texts built by script that must follow a language switch. */
function refreshLabels() {
  fillSelect('#h-proto', PROTOS);
  fillSelect('#h-grip', GRIPS);
  fillSessTypes();
  if (hangNoteEntry) hangPrefillNote(hangNoteEntry);
  if (kraftNoteEntry) kraftPrefillNote(kraftNoteEntry);
  if (ascNoteEntry && $('#a-prefill').textContent) $('#a-prefill').textContent = t('pf_asc', { date: shortDate(ascNoteEntry.ts) });
  renderPlanLink();
  if (!T.iv) idleDisplay(); else if (T.phases[T.idx]) startPhaseLabels();
  if (T.done) finishLabels();
  $('#tm-start').textContent = T.iv ? (T.paused ? t('tm_resume') : t('tm_pause')) : T.done ? t('tm_again') : t('tm_start');
  $('#testbadge').title = t('test_hint');
}

/* ---------- progress: shared chart ---------- */
const mval = (m, v) => m.tick ? m.tick(v) : fmt(v, m.d) + ' ' + m.unit;
const MAX_METRICS = 4;
const keyOf = e => e.type === 'hang' ? e.grip + '|' + armOf(e) : e.ex.trim();
const keyLabel = (type, k) => {
  if (type !== 'hang') return k;
  const [g, a] = k.split('|');
  return nameOf(GRIPS, g) + (a === '1' ? ' · ' + t('one').toLowerCase() : '');
};
function metricDefs(type) {
  if (type === 'hang') return {
    edge: { label: t('m_edge'), unit: 'mm', d: 1, lower: true },
    minedge: { label: t('m_minedge'), unit: 'mm', d: 1, lower: true },
    hangt: { label: t('m_hangt'), unit: 's', d: 0 },
    reps: { label: t('m_reps'), unit: t('u_reps'), d: 0 },
    sets: { label: t('m_sets'), unit: t('u_sets'), d: 0 },
    load: { label: t('m_load'), unit: 'kg', d: 1 },
    maxload: { label: t('m_maxload'), unit: 'kg', d: 1 },
    pct: { label: t('m_pct'), unit: '%', d: 0 },
    test: { label: t('m_test'), unit: '%', d: 0 },
    etest: { label: t('m_etest'), unit: t('u_reps'), d: 0 },
    time: { label: t('m_time'), unit: 's', d: 0 },
    rpe: { label: t('m_rpe'), unit: 'RPE', d: 0, noBest: true }
  };
  return {
    kg: { label: t('m_kg'), unit: 'kg', d: 1 },
    e1rm: { label: t('m_e1rm'), unit: 'kg', d: 1 },
    avgkg: { label: t('m_avgkg'), unit: 'kg', d: 1 },
    reps: { label: t('m_kreps'), unit: t('u_reps'), d: 0 },
    avgreps: { label: t('m_avgreps'), unit: t('u_reps'), d: 1 },
    total: { label: t('m_total'), unit: t('u_reps'), d: 0 },
    sets: { label: t('m_sets'), unit: t('u_sets'), d: 0 },
    vol: { label: t('m_vol'), unit: 'kg', d: 0 }
  };
}
function metricValue(e, m) {
  if (e.type === 'hang') {
    const ed = edgesOf(e), ls = loadsOf(e);
    if (m === 'edge') return avg(ed);
    if (m === 'minedge') return Math.min(...ed);
    if (m === 'hangt') return e.hang;
    if (m === 'reps') return e.reps;
    if (m === 'sets') return ed.length;
    if (m === 'load') return avg(ls);
    if (m === 'maxload') return Math.max(...ls);
    if (m === 'pct') return e.bw ? (bwPart(e) + avg(ls)) / e.bw * 100 : null;
    if (m === 'test') return isMaxTest(e) && e.bw ? hangTestTotal(e).total / e.bw * 100 : null;
    if (m === 'etest') return isETest(e) ? e.reps : null;
    if (m === 'rpe') return e.rpe || null;
    return e.hang * e.reps * ed.length;
  }
  const s = e.sets;
  if (m === 'kg') return Math.max(...s.map(x => x.kg || 0));
  if (m === 'e1rm') { const o = kraftOrm(e); return o ? o.total - (o.bwex ? o.bw : 0) : null; }
  if (m === 'avgkg') return avg(s.map(x => x.kg || 0));
  if (m === 'reps') return Math.max(...s.map(x => x.r));
  if (m === 'avgreps') return avg(s.map(x => x.r));
  if (m === 'sets') return s.length;
  if (m === 'vol') return s.reduce((a, x) => a + x.r * (x.kg || 0), 0);
  return s.reduce((a, x) => a + x.r, 0);
}

function niceStep(raw) { const p = Math.pow(10, Math.floor(Math.log10(raw))); const f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
/* Four equal intervals per axis, so the grid lines of all axes line up. */
function axisScale(vals, int) {
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (int) {
    // whole-number ticks (grades, counts), never below zero
    const step = Math.max(1, Math.ceil((hi - lo) / 4));
    const a = Math.max(0, lo - Math.floor((4 * step - (hi - lo)) / 2));
    return { lo: a, hi: a + 4 * step, step };
  }
  if (lo === hi) { const p = Math.max(1, Math.abs(lo) * 0.1); lo -= p; hi += p; }
  let step = niceStep((hi - lo) / 4), a = Math.floor(lo / step) * step;
  while (a + 4 * step < hi - 1e-9) { step = niceStep(step * 1.5); a = Math.floor(lo / step) * step; }
  return { lo: a, hi: a + 4 * step, step };
}

/* ---------- time axis ---------- */
const DAY = 864e5, MINSPAN = 28 * DAY;
/* Ticks adapt to the visible span: weeks, months, quarters or years. */
function xTicks(x0, x1, maxN) {
  const span = x1 - x0;
  const steps = [['w', 1], ['w', 2], ['m', 1], ['m', 2], ['m', 3], ['m', 6], ['y', 1], ['y', 2], ['y', 5], ['y', 10]];
  const len = { w: 7 * DAY, m: 30.44 * DAY, y: 365.25 * DAY };
  const [u, n] = steps.find(([u, n]) => span / (len[u] * n) <= maxN) || steps[steps.length - 1];
  const d = new Date(x0); d.setHours(0, 0, 0, 0);
  if (u === 'w') d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  else if (u === 'm') { d.setDate(1); d.setMonth(Math.floor(d.getMonth() / n) * n); }
  else { d.setDate(1); d.setMonth(0); d.setFullYear(Math.floor(d.getFullYear() / n) * n); }
  const out = [];
  for (let guard = 0; d.getTime() <= x1 && guard < 400; guard++) {
    if (d.getTime() >= x0) out.push(d.getTime());
    if (u === 'w') d.setDate(d.getDate() + 7 * n); else if (u === 'm') d.setMonth(d.getMonth() + n); else d.setFullYear(d.getFullYear() + n);
  }
  return { u, n, ticks: out };
}
/* Fine ticks (lines) plus a coarser subset that gets labels, aligned to calendar units. */
function xAxis(x0, x1, pw) {
  const tk = xTicks(x0, x1, Math.max(3, Math.floor(pw / 26)));
  const maxL = Math.max(2, Math.floor(pw / 58));
  let k = 1;
  while (Math.ceil(tk.ticks.length / k) > maxL) k++;
  if (tk.u === 'm') while (12 % (tk.n * k) && tk.n * k < 12) k++; // labels on Jan/Apr/Jul…
  const idx = (x, i) => tk.u === 'w' ? i : tk.u === 'm' ? new Date(x).getMonth() / tk.n : new Date(x).getFullYear() / tk.n;
  // labels only on January: write the year itself
  const u = tk.u === 'm' && tk.n * k === 12 ? 'y' : tk.u;
  return { u, ticks: tk.ticks.map((x, i) => ({ x, label: Math.round(idx(x, i)) % k === 0 })) };
}
function tickLabel(x, u) {
  const d = new Date(x);
  if (u === 'w') return shortDate(x);
  if (u === 'm') return d.toLocaleDateString(locale(), { month: 'short' });
  return String(d.getFullYear());
}

/* series: [{color, metric, points:[{x,y,brk?}]}], all non-empty. brk = no line from the previous point.
   Series with the same unit share one axis; axes alternate left/right.
   opt: x0/x1 visible time range, w/h size, geo (filled with the plot geometry). */
let clipSeq = 0;
function chartSVG(series, opt = {}) {
  const W = opt.w || 340, H = opt.h || 220, AX = 36, pt = 26, pb = 38;
  const multi = series.length > 1;
  const x0 = opt.x0, x1 = opt.x1;
  const vis = p => p.x >= x0 && p.x <= x1;
  const axes = [...new Set(series.map(s => s.metric.unit))].map(u => {
    const ss = series.filter(s => s.metric.unit === u);
    const ys = ss.flatMap(s => { const v = s.points.filter(vis); return (v.length ? v : s.points).map(p => p.y); });
    return { metric: ss[0].metric, color: ss.length === 1 ? ss[0].color : 'var(--ink)', sc: axisScale(ys, ss[0].metric.int) };
  });
  const axisOf = s => axes.find(a => a.metric.unit === s.metric.unit);
  const n = axes.length;
  const nl = Math.ceil(n / 2), nr = Math.floor(n / 2);
  const pl = 10 + AX * nl, pr = nr ? 10 + AX * nr : 16, pw = W - pl - pr;
  if (opt.geo) Object.assign(opt.geo, { pl, pw, W });
  const sx = x => x1 === x0 ? pl + pw / 2 : pl + (x - x0) / (x1 - x0) * pw;
  const yAt = (v, sc) => pt + (sc.hi - v) / (sc.hi - sc.lo) * (H - pt - pb);
  const base = H - pb;
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const y = (pt + i / 4 * (H - pt - pb)).toFixed(1);
    g += `<line class="grid-l" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/>`;
  }
  // time axis: vertical grid lines, tick marks, labels, year underneath
  const tk = xAxis(x0, x1, pw);
  let lastYear = null;
  tk.ticks.forEach(({ x, label }) => {
    const px = sx(x), yr = new Date(x).getFullYear(), X = px.toFixed(1);
    const anchor = px < pl + 14 ? 'start' : px > W - pr - 14 ? 'end' : 'middle';
    g += `<line class="grid-v${label ? '' : ' minor'}" x1="${X}" x2="${X}" y1="${pt}" y2="${base}"/><line class="tick" x1="${X}" x2="${X}" y1="${base}" y2="${base + (label ? 5 : 3)}"/>`;
    if (!label) return;
    g += `<text x="${X}" y="${base + 16}" text-anchor="${anchor}">${esc(tickLabel(x, tk.u))}</text>`;
    if (tk.u !== 'y' && yr !== lastYear) g += `<text class="yr" x="${X}" y="${base + 30}" text-anchor="${anchor}">${yr}</text>`;
    lastYear = yr;
  });
  if (!tk.ticks.some(x => x.label)) g += `<text x="${(pl + pw / 2).toFixed(1)}" y="${base + 16}" text-anchor="middle">${esc(shortDate((x0 + x1) / 2))}</text>`;
  g += `<line class="axis-l" x1="${pl}" x2="${W - pr}" y1="${base}" y2="${base}"/>`;
  let body = '';
  axes.forEach((a, ai) => {
    const sc = a.sc, m = a.metric;
    const leftSide = ai % 2 === 0, level = Math.floor(ai / 2);
    const ax = leftSide ? pl - level * AX : W - pr + level * AX;
    const tx = leftSide ? ax - 5 : ax + 5, anchor = leftSide ? 'end' : 'start';
    const tstyle = n > 1 ? ` style="fill:${a.color}"` : '';
    if (n > 1) body += `<line x1="${ax}" x2="${ax}" y1="${pt}" y2="${base}" style="stroke:${a.color};stroke-width:1.5"/>`;
    for (let i = 0; i <= 4; i++) {
      const v = sc.lo + i * sc.step;
      body += `<text x="${tx}" y="${(yAt(v, sc) + 4).toFixed(1)}" text-anchor="${anchor}"${tstyle}>${esc(m.tick ? m.tick(v) : fmt(v, sc.step < 1 ? 1 : 0))}</text>`;
    }
    body += `<text x="${tx}" y="${pt - 10}" text-anchor="${anchor}"${tstyle}>${esc(m.unit)}</text>`;
  });
  const cid = 'cp' + (++clipSeq);
  let plot = '';
  series.forEach(s => {
    const sc = axisOf(s).sc, P = s.points, N = P.length;
    // visible points plus one neighbour on each side, so lines run to the edge
    let lo = 0, hi = N - 1;
    while (lo < N - 1 && P[lo + 1].x < x0) lo++;
    while (hi > 0 && P[hi - 1].x > x1) hi--;
    const part = P.slice(lo, hi + 1);
    const pts = part.map(p => [sx(p.x), yAt(p.y, sc)]);
    const segs = [];
    pts.forEach((p, i) => { if (!i || part[i].brk) segs.push([]); segs[segs.length - 1].push(p); });
    const path = ps => ps.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    segs.forEach(ps => {
      if (!multi && ps.length > 1) plot += `<path class="ar" style="fill:${s.color}" d="${path(ps)} L${ps[ps.length - 1][0].toFixed(1)} ${base} L${ps[0][0].toFixed(1)} ${base} Z"/>`;
      if (ps.length > 1) plot += `<path class="ln" style="stroke:${s.color}" d="${path(ps)}"/>`;
    });
    plot += pts.map((p, i) => {
      const last = lo + i === N - 1;
      return `<circle class="pt" style="stroke:${s.color}${last ? ';fill:' + s.color : ''}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${last ? 4.5 : 3.5}"/>`;
    }).join('');
    if (!multi && vis(P[N - 1])) {
      const lp = [sx(P[N - 1].x), yAt(P[N - 1].y, sc)];
      const a2 = lp[0] > W - 60 ? 'end' : 'middle';
      body += `<text class="val" x="${(a2 === 'end' ? Math.min(lp[0] + 4, W - 2) : lp[0]).toFixed(1)}" y="${Math.max(12, lp[1] - 10).toFixed(1)}" text-anchor="${a2}">${esc(mval(s.metric, P[N - 1].y))}</text>`;
    }
  });
  const clip = `<defs><clipPath id="${cid}"><rect x="${pl - 6}" y="0" width="${pw + 12}" height="${base + 6}"/></clipPath></defs>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map(s => s.metric.label).join(', '))}">${clip}${g}<g clip-path="url(#${cid})">${plot}</g>${body}</svg>`;
}

/* ---------- zoomable chart boxes ---------- */
const CH = {}; let chSeq = 0, BIG = null, bigClosedAt = 0;
function chartsHTML(series, layout, o = {}) {
  const xs = series.flatMap(s => s.points.map(p => p.x));
  let a = Math.min(...xs), b = Math.max(...xs);
  if (b - a < MINSPAN) { const m = (a + b) / 2; a = m - MINSPAN / 2; b = m + MINSPAN / 2; }
  const id = 'ch' + (++chSeq);
  const c = CH[id] = { id, series, layout, key: o.key, title: o.title || '', full: [a, b], view: [a, b], geo: {} };
  const saved = o.key && state.views[o.key];
  if (saved) setView(c, saved[0], saved[1] - saved[0], true);
  return `<div class="chartbox" data-chart="${id}"><div class="chart-tools">${chartToolsHTML(c, false)}</div><div class="chart-area">${chartsInner(c)}</div></div>`;
}
function chartsInner(c, dim) {
  const [x0, x1] = c.view, w = dim && dim.w;
  if (c.layout === 'together' || c.series.length === 1) return chartSVG(c.series, { x0, x1, w, h: dim ? dim.h : 220, geo: c.geo });
  const h = dim ? Math.max(120, (dim.h - c.series.length * 24) / c.series.length) : 160;
  return c.series.map((s, i) => `<div class="lbl" style="color:${s.color}">${esc(s.metric.label)}</div>${chartSVG([s], { x0, x1, w, h, geo: i ? null : c.geo })}`).join('');
}
const fullSpan = c => c.full[1] - c.full[0];
const viewSpan = c => c.view[1] - c.view[0];
const zoomable = c => fullSpan(c) > MINSPAN * 1.02;
function chartToolsHTML(c, big) {
  const zoomed = viewSpan(c) < fullSpan(c) - DAY / 2;
  const z = zoomable(c) ? `<button type="button" class="ztool" data-z="out" aria-label="${esc(t('zoom_out'))}"${zoomed ? '' : ' disabled'}>−</button>
    <button type="button" class="ztool" data-z="in" aria-label="${esc(t('zoom_in'))}"${viewSpan(c) > MINSPAN + DAY / 2 ? '' : ' disabled'}>+</button>
    <button type="button" class="ztool wide" data-z="all"${zoomed ? '' : ' disabled'}>${esc(t('zoom_all'))}</button>` : '';
  const end = big
    ? `<button type="button" class="ztool" data-z="close" aria-label="${esc(t('close'))}">✕</button>`
    : `<button type="button" class="ztool" data-z="big" aria-label="${esc(t('big_view'))}" title="${esc(t('big_view'))}"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg></button>`;
  return z + end;
}
function setView(c, a, span, quiet) {
  span = Math.min(fullSpan(c), Math.max(MINSPAN, span));
  a = Math.min(c.full[1] - span, Math.max(c.full[0], a));
  c.view = [a, a + span];
  if (c.key) state.views[c.key] = c.view;
  if (!quiet) refreshChart(c);
}
const refreshQ = new Set(); let refreshRaf = 0;
function refreshChart(c) {
  refreshQ.add(c);
  if (refreshRaf) return;
  refreshRaf = requestAnimationFrame(() => {
    refreshRaf = 0;
    refreshQ.forEach(c => $$(`[data-chart="${c.id}"]`).forEach(box => {
      const big = box.classList.contains('big');
      const area = $('.chart-area', box);
      $('.chart-tools', box).innerHTML = chartToolsHTML(c, big);
      area.innerHTML = chartsInner(c, big ? { w: Math.max(340, Math.floor(area.clientWidth)), h: Math.max(220, Math.floor(area.clientHeight) - 6) } : null);
    }));
    refreshQ.clear();
  });
}
function zoomBy(c, f) { const m = (c.view[0] + c.view[1]) / 2, s = viewSpan(c) * f; setView(c, m - s / 2, s); }

/* big view: fixed overlay, fullscreen + landscape where the phone allows it */
function openBig(c) {
  let ov = $('#bigchart');
  if (!ov) { ov = document.createElement('div'); ov.id = 'bigchart'; ov.className = 'bigchart'; document.body.appendChild(ov); }
  BIG = c;
  ov.innerHTML = `<div class="chartbox big" data-chart="${c.id}"><div class="big-head"><b>${esc(c.title)}</b><div class="chart-tools"></div></div><div class="chart-area"></div></div>`;
  ov.hidden = false;
  document.body.classList.add('noscroll');
  refreshChart(c);
  try {
    if (ov.requestFullscreen) ov.requestFullscreen({ navigationUI: 'hide' }).then(() => {
      if (screen.orientation && screen.orientation.lock) return screen.orientation.lock('landscape');
    }).catch(() => { });
  } catch (e) { }
}
function closeBig() {
  const c = BIG; if (!c) return;
  BIG = null; bigClosedAt = Date.now();
  const ov = $('#bigchart'); ov.hidden = true; ov.innerHTML = '';
  document.body.classList.remove('noscroll');
  try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { }
  if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
  refreshChart(c);
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && BIG) closeBig(); });
window.addEventListener('resize', () => { if (BIG) refreshChart(BIG); });
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-z]'); if (!b) return;
  const c = CH[b.closest('[data-chart]').dataset.chart]; if (!c) return;
  const z = b.dataset.z;
  if (z === 'in') zoomBy(c, 0.5); else if (z === 'out') zoomBy(c, 2);
  else if (z === 'all') setView(c, c.full[0], fullSpan(c));
  else if (z === 'big') openBig(c); else if (z === 'close') closeBig();
});

/* gestures: one finger drags the zoomed view sideways, two fingers zoom */
const PTRS = new Map(); let GEST = null;
function gestureBase() {
  GEST.v0 = GEST.c.view.slice();
  GEST.p0 = [...PTRS.values()].map(p => ({ ...p }));
}
function plotFrac(g, clientX) {
  const r = g.area.getBoundingClientRect(), geo = g.c.geo;
  if (!geo.W || !r.width) return (clientX - r.left) / (r.width || 1);
  return ((clientX - r.left) / r.width * geo.W - geo.pl) / geo.pw;
}
document.addEventListener('pointerdown', e => {
  const area = e.target.closest && e.target.closest('.chart-area'); if (!area) return;
  const c = CH[area.closest('[data-chart]').dataset.chart];
  if (!c || !zoomable(c)) return;
  if (GEST && GEST.c !== c) PTRS.clear();
  GEST = { c, area };
  PTRS.set(e.pointerId, { x: e.clientX, y: e.clientY });
  gestureBase();
});
document.addEventListener('pointermove', e => {
  if (!GEST || !PTRS.has(e.pointerId)) return;
  PTRS.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const g = GEST, ps = [...PTRS.values()], span0 = g.v0[1] - g.v0[0];
  if (ps.length >= 2 && g.p0.length >= 2) {
    const d0 = Math.hypot(g.p0[0].x - g.p0[1].x, g.p0[0].y - g.p0[1].y) || 1;
    const d = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) || 1;
    const f0 = plotFrac(g, (g.p0[0].x + g.p0[1].x) / 2), f = plotFrac(g, (ps[0].x + ps[1].x) / 2);
    const tMid = g.v0[0] + f0 * span0;
    const span = Math.min(fullSpan(g.c), Math.max(MINSPAN, span0 * d0 / d));
    setView(g.c, tMid - f * span, span);
    e.preventDefault();
  } else if (ps.length === 1 && span0 < fullSpan(g.c) - DAY / 2) {
    const r = g.area.getBoundingClientRect(), geo = g.c.geo;
    const pxPlot = geo.W ? r.width * geo.pw / geo.W : r.width;
    const dx = ps[0].x - g.p0[0].x;
    if (Math.abs(dx) > 3) { setView(g.c, g.v0[0] - dx / pxPlot * span0, span0); e.preventDefault(); }
  }
}, { passive: false });
['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, e => {
  if (!PTRS.delete(e.pointerId)) return;
  if (PTRS.size) gestureBase(); else GEST = null;
}));

/* ---------- pauses ---------- */
/* With "ignore pauses" on, a gap of more than S.gap.weeks without entries splits the data:
   no line across the gap, and weekly values start fresh afterwards. */
const gapMs = () => S.gap.weeks * 7 * DAY;
function segStarts(times) {
  if (!S.gap.on) return [];
  return times.filter((x, i) => i && x - times[i - 1] > gapMs());
}
function withBreaks(points, starts) {
  if (!starts.length) return points;
  const seg = x => starts.filter(s => s <= x).length;
  return points.map((p, i) => (i && seg(p.x) !== seg(points[i - 1].x) ? { ...p, brk: true } : p));
}
function gapCfgHTML() {
  return `<div class="lbl">${esc(t('gap_cfg'))}</div>
    <div class="row" style="flex-wrap:nowrap"><button type="button" class="chk" data-gap aria-pressed="${S.gap.on}" aria-label="${esc(t('gap_on'))}">✓</button><span style="flex:1;min-width:0">${esc(t('gap_on'))}</span></div>
    ${S.gap.on ? `<div class="row" style="flex-wrap:nowrap"><div class="stepper"><button type="button" data-gapw="-1" aria-label="−">−</button><output>${S.gap.weeks}</output><button type="button" data-gapw="1" aria-label="+">+</button></div><span style="flex:1;min-width:0">${esc(t('gap_weeks'))}</span></div>
    ${hintP(t('gap_hint'))}` : ''}`;
}
function bindGap(card) {
  $$('[data-gap]', card).forEach(b => b.addEventListener('click', () => { S.gap.on = !S.gap.on; saveSettings(); renderProg(); }));
  $$('[data-gapw]', card).forEach(b => b.addEventListener('click', () => {
    S.gap.weeks = Math.min(26, Math.max(1, S.gap.weeks + Number(b.dataset.gapw))); saveSettings(); renderProg();
  }));
}
function metricChipsHTML(ms, sel, attr) {
  return Object.entries(ms).map(([k, v]) => {
    const i = sel.indexOf(k);
    const dot = i >= 0 ? `<span class="dot" style="background:${COLORS[i]};border-color:${COLORS[i]}"></span>` : '<span class="dot"></span>';
    return `<button type="button" class="chip" ${attr}="${k}" aria-pressed="${i >= 0}">${dot}${esc(v.label)}</button>`;
  }).join('');
}
function layoutSegHTML(n) {
  return n > 1 ? `<div class="seg" role="group">
      <button type="button" data-layout="together" aria-pressed="${state.progLayout === 'together'}">${esc(t('one_graph'))}</button>
      <button type="button" data-layout="stacked" aria-pressed="${state.progLayout === 'stacked'}">${esc(t('stacked'))}</button>
    </div>` : '';
}
function toggleMetric(type, k) {
  const cur = state.progMetrics[type];
  if (cur.includes(k)) state.progMetrics[type] = cur.filter(x => x !== k);
  else if (cur.length >= MAX_METRICS) { toast(t('max_metrics', { n: MAX_METRICS })); return; }
  else state.progMetrics[type] = [...cur, k];
  renderProg();
}

$$('[data-pt]').forEach(b => b.addEventListener('click', () => {
  state.progType = b.dataset.pt;
  $$('[data-pt]').forEach(x => x.setAttribute('aria-pressed', x === b));
  renderProg();
}));

/* ---------- progress: hangboard + strength ---------- */
function renderProg() {
  if (state.progType === 'ascent') return renderAscentProg();
  if (state.progType === 'plan') return renderPlanProg($('#prog-card'));
  const card = $('#prog-card');
  const type = state.progType;
  const ms = metricDefs(type);
  const typed = sorted().filter(e => e.type === type);
  if (!typed.length) {
    if (!state.entries.length) {
      const now = Date.now();
      const mk = arr => arr.map((y, i) => ({ x: now - (5 - i) * 7 * 864e5, y }));
      const hm = metricDefs('hang');
      const ex = [{ color: COLORS[0], metric: hm.edge, points: mk([22, 21, 20, 20, 18.5, 17]) }, { color: COLORS[1], metric: hm.hangt, points: mk([10, 10, 8, 10, 7, 8]) }];
      card.innerHTML = `<h2>${esc(t('prog'))}</h2><p style="margin:0;color:var(--muted)">${esc(t('empty_prog_intro'))}</p>
        <span class="example-badge">${esc(t('example_badge'))}</span><div class="example">${chartsHTML(ex, 'together')}</div>`;
    } else {
      card.innerHTML = `<h2>${esc(t('prog'))}</h2>${emptyBox(t('empty_type_t'), t('empty_type'))}`;
    }
    return;
  }
  const groups = {};
  typed.forEach(e => { const k = keyOf(e); (groups[k] = groups[k] || []).push(e); });
  const keys = Object.keys(groups);
  let cat = state.progCat[type];
  if (!cat || !groups[cat]) cat = keys[0];
  state.progCat[type] = cat;
  const sel = state.progMetrics[type].filter(k => ms[k]);
  state.progMetrics[type] = sel;
  const list = groups[cat].slice().sort((a, b) => a.ts - b.ts);

  const catChips = keys.map(k => `<button type="button" class="chip" data-cat="${esc(k)}" aria-pressed="${k === cat}">${esc(keyLabel(type, k))} <small>${groups[k].length}</small></button>`).join('');
  const starts = segStarts(list.map(e => e.ts));
  const series = sel.map((k, i) => ({
    key: k, metric: ms[k], color: COLORS[i],
    points: withBreaks(list.map(e => ({ x: e.ts, y: metricValue(e, k) })).filter(p => p.y != null && Number.isFinite(p.y)), starts)
  }));
  const drawn = series.filter(s => s.points.length);
  let body;
  if (!sel.length) body = emptyBox(t('no_metric_t'), t('no_metric'));
  else if (!drawn.length) body = emptyBox(t('no_data_t'), (sel.includes('pct') ? t('pct_need') : '') + t('pick_other'));
  else {
    const legend = series.map(s => {
      const m = s.metric;
      if (!s.points.length) return `<div class="lg"><i style="background:${s.color}"></i><div><b>${esc(m.label)}</b><span>${esc(t('novals') + (s.key === 'pct' ? t('bw_missing') : ''))}</span></div></div>`;
      const ys = s.points.map(p => p.y);
      const last = ys[ys.length - 1], diff = last - ys[0];
      const best = m.lower ? Math.min(...ys) : Math.max(...ys);
      const diffStr = (diff > 0 ? '+' : diff < 0 ? '−' : '±') + fmt(Math.abs(diff), m.d);
      return `<div class="lg"><i style="background:${s.color}"></i><div><b>${esc(m.label)}</b><span>${esc(t('last'))} ${esc(mval(m, last))}${m.noBest ? '' : ' · ' + esc(t('best')) + ' ' + esc(fmt(best, m.d))} · ${esc(diffStr)} ${esc(t('since', { date: shortDate(s.points[0].x) }))}</span></div></div>`;
    }).join('');
    const rows = list.slice().reverse().slice(0, 12).map(e => `<tr><td>${esc(shortDate(e.ts))}</td>${series.map(s => { const v = metricValue(e, s.key); return `<td>${v == null || !Number.isFinite(v) ? '–' : esc(fmt(v, s.metric.d))}</td>`; }).join('')}</tr>`).join('');
    const table = `<div class="tbl"><table><thead><tr><th>${esc(t('date_col'))}</th>${series.map(s => `<th><i style="background:${s.color}"></i>${esc(s.metric.label)} (${esc(s.metric.unit)})</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
    const single = drawn.every(s => s.points.length === 1);
    body = `${layoutSegHTML(drawn.length)}${chartsHTML(drawn, state.progLayout, { key: type + '|' + cat, title: keyLabel(type, cat) })}<div class="legend">${legend}</div>${gapCfgHTML()}
      ${sel.some(k => ms[k].lower) ? hintP(t('lower_hint')) : ''}${single ? hintP(t('second_point')) : ''}
      <div class="lbl">${esc(t('recent'))}</div>${table}`;
  }
  card.innerHTML = `<h2>${esc(t('prog'))}</h2>
    <div class="lbl">${esc(t(type === 'hang' ? 'p_grip' : 'p_ex'))}</div><div class="chips">${catChips}</div>
    <div class="lbl">${esc(t('p_values', { n: MAX_METRICS }))}</div><div class="chips">${metricChipsHTML(ms, sel, 'data-metric')}</div>${body}`;
  $$('[data-cat]', card).forEach(b => b.addEventListener('click', () => { state.progCat[type] = b.dataset.cat; renderProg(); }));
  $$('[data-metric]', card).forEach(b => b.addEventListener('click', () => toggleMetric(type, b.dataset.metric)));
  $$('[data-layout]', card).forEach(b => b.addEventListener('click', () => { state.progLayout = b.dataset.layout; renderProg(); }));
  bindGap(card);
}

/* ---------- progress: ascents ---------- */
function ascentMetrics(sc, board) {
  const wk = !board;
  return {
    level: { label: t('m_level'), unit: t('u_grade'), d: 1, int: true, weekly: wk, tick: sc.numeric ? (v => fmt(v, 1)) : sc.label },
    pts: { label: t(board ? 'm_pts_sess' : 'm_pts'), unit: t('u_pts'), d: 0, weekly: wk },
    grade: { label: t('m_grade'), unit: t('u_grade'), d: 0, int: true, tick: sc.label },
    flash: { label: t('m_flash'), unit: t('u_grade'), d: 0, int: true, tick: sc.label },
    att: { label: t('m_att'), unit: t('u_att'), d: 1, lower: true },
    count: { label: t('m_count'), unit: t('u_asc'), d: 0, int: true },
    total: { label: t('m_atotal'), unit: t('u_asc'), d: 0, int: true, noBest: true }
  };
}
/* Points grow by a fixed factor per grade step (rock 1.25, gym numbers 1.5).
   A flash adds half a step (√factor), so it always stays below the next grade. */
const ptsFactor = e => (e.gnum != null ? 1.5 : 1.25);
function ascPoints(e, kind) {
  const f = ptsFactor(e);
  const v = e.gnum != null ? e.gnum - (S.gym[kind].min || 0) : e.diff;
  return 10 * Math.pow(f, v) * (e.flash ? Math.sqrt(f) : 1);
}
/* One value per calendar week up to now: level = average of the top N grades in the
   window ending that week, pts = points per week, averaged over the last ptsWeeks weeks. */
function ascentWeekly(list, kind, sc) {
  if (!list.length) return [];
  const out = [], today = todayStr();
  const days = list.map(e => ({ d: dateKey(e.ts), e }));
  // With "ignore pauses": split at gaps, and only show a value once its window lies
  // completely after the start of the active period (no data from before the pause).
  const gw = 7 * S.gap.weeks, segs = [];
  if (S.gap.on) {
    let cur = { from: days[0].d, to: days[0].d };
    days.forEach(x => { if (x.d > addDays(cur.to, gw)) { segs.push(cur); cur = { from: x.d, to: x.d }; } else cur.to = x.d; });
    if (today <= addDays(cur.to, gw)) cur.to = today; // pause not reached yet: run up to now
    segs.push(cur);
  } else segs.push({ from: days[0].d, to: today });
  segs.forEach((sg, si) => {
    const startMon = mondayOf(sg.from);
    const sd = S.gap.on ? days.filter(x => x.d >= sg.from && x.d <= sg.to) : days;
    const ready = (w, end) => !S.gap.on || addDays(startMon, 7 * w) <= end;
    for (let m = startMon; m <= mondayOf(sg.to); m = addDays(m, 7)) {
      const end = addDays(m, 7), from = addDays(end, -7 * S.lvl.weeks);
      const top = sd.filter(x => x.d >= from && x.d < end).map(x => sc.value(x.e)).sort((a, b) => b - a).slice(0, S.lvl.top);
      const pFrom = addDays(end, -7 * S.lvl.ptsWeeks);
      const pts = sd.filter(x => x.d >= pFrom && x.d < end).reduce((a, x) => a + ascPoints(x.e, kind), 0) / S.lvl.ptsWeeks;
      out.push({ x: parseDay(m).getTime(), seg: si, level: top.length && ready(S.lvl.weeks, end) ? avg(top) : null, pts: ready(S.lvl.ptsWeeks, end) ? pts : null });
    }
  });
  return out;
}
/* No line between points from different active periods. */
const brkBySeg = pts => pts.map((p, i) => (i && p.seg !== pts[i - 1].seg ? { ...p, brk: true } : p));

/* Vertical bars per grade; flashes are the lower, highlighted part of each bar. */
function pyramidSVG(sc, list) {
  const c = {};
  list.forEach(e => {
    const i = sc.value(e); if (i == null || i < 0) return;
    c[i] = c[i] || { all: 0, flash: 0 }; c[i].all++; if (e.flash) c[i].flash++;
  });
  const idx = Object.keys(c).map(Number);
  if (!idx.length) return '';
  const lo = Math.min(...idx), hi = Math.max(...idx);
  const bins = [];
  for (let i = lo; i <= hi; i++) if (sc.numeric || sc.label(i)) bins.push(i);
  const n = bins.length;
  const bw = 24, pl = 34, pr = 10, pt = 20, pb = 30, H = 230;
  const W = Math.max(340, pl + pr + n * 36);
  const slot = (W - pl - pr) / n;
  const step = Math.max(1, Math.ceil(Math.max(...idx.map(i => c[i].all)) / 4)), top = step * 4;
  const yAt = v => pt + (top - v) / top * (H - pt - pb);
  let s = '';
  for (let i = 0; i <= 4; i++) {
    const y = yAt(i * step).toFixed(1);
    s += `<line class="grid-l" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text x="${pl - 6}" y="${(+y + 4).toFixed(1)}" text-anchor="end">${i * step}</text>`;
  }
  bins.forEach((gi, k) => {
    const d = c[gi] || { all: 0, flash: 0 };
    const cx = pl + slot * k + slot / 2, x = (cx - bw / 2).toFixed(1);
    if (d.all) {
      const yAll = yAt(d.all), yFl = yAt(d.flash), base = yAt(0);
      if (d.all > d.flash) s += `<rect x="${x}" y="${yAll.toFixed(1)}" width="${bw}" height="${(yFl - yAll).toFixed(1)}" style="fill:var(--c1)"/>`;
      if (d.flash) s += `<rect x="${x}" y="${yFl.toFixed(1)}" width="${bw}" height="${(base - yFl).toFixed(1)}" style="fill:var(--c2)"/>`;
      s += `<text class="val" x="${cx.toFixed(1)}" y="${(yAll - 5).toFixed(1)}" text-anchor="middle">${d.all}</text>`;
    }
    s += `<text x="${cx.toFixed(1)}" y="${H - 10}" text-anchor="middle">${esc(sc.label(gi))}</text>`;
  });
  const minW = W > 340 ? ` style="min-width:${W}px"` : '';
  return `<div class="tbl"><svg class="chart" viewBox="0 0 ${W} ${H}"${minW} role="img" aria-label="${esc(t('pyramid'))}">${s}</svg></div>`;
}
/* Board angle: own field, or "40°" in the note (older imports). */
const ascAngle = e => (e.angle != null ? Number(e.angle) : (m => (m ? Number(m[1]) : null))(/(\d{1,2})°/.exec(e.note || '')));
const ASC_CATS = [['boulder', 'rock'], ['boulder', 'gym'], ['board', 'gym'], ['route', 'rock'], ['route', 'gym']];
function renderAscentProg() {
  const card = $('#prog-card');
  const all = sorted().filter(e => e.type === 'ascent');
  if (!all.length) { card.innerHTML = `<h2>${esc(t('prog'))}</h2>${emptyBox(t('empty_asc_t'), t('empty_asc'))}`; return; }
  const counts = {};
  all.forEach(e => { const k = e.kind + '|' + e.env; counts[k] = (counts[k] || 0) + 1; });
  let cat = state.progCat.ascent;
  if (!cat || !counts[cat]) cat = all[0].kind + '|' + all[0].env;
  state.progCat.ascent = cat;
  const [kind, env] = cat.split('|');
  const sc = catScale(kind, env);
  const board = kind === 'board';
  const ms = ascentMetrics(sc, board);
  const sel = state.progMetrics.ascent.filter(k => ms[k]);
  let listAll = all.filter(e => e.kind === kind && e.env === env).sort((a, b) => a.ts - b.ts);
  /* Boards: one board and one angle at a time, as grades are not comparable across them. */
  let boardChips = '';
  if (board) {
    const bc = {};
    listAll.forEach(e => { const n = e.area || '–'; bc[n] = (bc[n] || 0) + 1; });
    const names = Object.keys(bc).sort((a, z) => bc[z] - bc[a]);
    if (!names.includes(state.progBoard)) state.progBoard = names[0];
    listAll = listAll.filter(e => (e.area || '–') === state.progBoard);
    const ac = {};
    listAll.forEach(e => { const a = ascAngle(e); if (a != null) ac[a] = (ac[a] || 0) + 1; });
    const angles = Object.keys(ac).map(Number).sort((a, z) => a - z);
    if (state.progAngle !== 'all' && !angles.includes(state.progAngle)) state.progAngle = 'all';
    if (state.progAngle !== 'all') listAll = listAll.filter(e => ascAngle(e) === state.progAngle);
    boardChips = (names.length > 1 ? `<div class="chips">${names.map(n => `<button type="button" class="chip" data-aboard="${esc(n)}" aria-pressed="${n === state.progBoard}">${esc(n)} <small>${bc[n]}</small></button>`).join('')}</div>` : '')
      + (angles.length > 1 ? `<div class="chips"><button type="button" class="chip" data-aang="all" aria-pressed="${state.progAngle === 'all'}">${esc(t('ang_all'))}</button>${angles.map(a => `<button type="button" class="chip" data-aang="${a}" aria-pressed="${a === state.progAngle}">${a}° <small>${ac[a]}</small></button>`).join('')}</div>` : '');
  }
  const list = listAll.filter(e => sc.value(e) != null);
  const hidden = listAll.length - list.length;

  // one point per climbing day
  const days = [];
  list.forEach(e => { const k = dateKey(e.ts), d = days[days.length - 1]; if (d && d.k === k) d.items.push(e); else days.push({ k, x: new Date(k + 'T12:00:00').getTime(), items: [e] }); });
  let run = 0;
  days.forEach(d => {
    const gi = d.items.map(sc.value);
    const fi = d.items.filter(e => e.flash).map(sc.value);
    const at = d.items.filter(e => e.attempts).map(e => e.attempts);
    run += d.items.length;
    d.v = { grade: Math.max(...gi), flash: fi.length ? Math.max(...fi) : null, att: at.length ? avg(at) : null, count: d.items.length, total: run };
    if (board) { d.v.level = avg(gi.slice().sort((a, z) => z - a).slice(0, S.lvl.top)); d.v.pts = d.items.reduce((a, e) => a + ascPoints(e, kind), 0); }
  });
  const weekly = sel.some(k => ms[k] && ms[k].weekly) ? ascentWeekly(list, kind, sc) : [];
  const dayStarts = segStarts(days.map(d => d.x));
  const series = sel.map((k, i) => ({
    key: k, metric: ms[k], color: COLORS[i],
    points: ms[k].weekly
      ? brkBySeg(weekly.filter(w => w[k] != null).map(w => ({ x: w.x, y: w[k], seg: w.seg })))
      : withBreaks(days.filter(d => d.v[k] != null).map(d => ({ x: d.x, y: d.v[k] })), dayStarts)
  }));
  const drawn = series.filter(s => s.points.length);
  const stepper = (k, v) => `<div class="stepper"><button type="button" data-lvl="${k}" data-d="-1" aria-label="−">−</button><output>${v}</output><button type="button" data-lvl="${k}" data-d="1" aria-label="+">+</button></div>`;
  const lvlCfg = sel.includes('level')
    ? `<div class="lbl">${esc(t('lvl_cfg'))}</div>
       <div class="row" style="flex-wrap:nowrap">${stepper('top', S.lvl.top)}<span style="flex:1;min-width:0">${esc(t('lvl_top'))}</span></div>
       ${board ? hintP(t('lvl_hint_board', { n: S.lvl.top })) : `<div class="row" style="flex-wrap:nowrap">${stepper('weeks', S.lvl.weeks)}<span style="flex:1;min-width:0">${esc(t('lvl_weeks'))}</span></div>
       ${hintP(t('lvl_hint', { n: S.lvl.top, w: S.lvl.weeks }))}`}` : '';
  /* Boards: points per session, no averaging over weeks. */
  const ptsHint = sel.includes('pts')
    ? (board ? hintP(t('pts_hint_board', { f: fmt(1.25, 2) })) : `<div class="lbl">${esc(t('pts_cfg'))}</div>
       <div class="row" style="flex-wrap:nowrap">${stepper('ptsWeeks', S.lvl.ptsWeeks)}<span style="flex:1;min-width:0">${esc(t('lvl_weeks'))}</span></div>
       ${hintP(t('pts_hint', { f: fmt(sc.numeric ? 1.5 : 1.25, 2) }))}`) : '';

  const catChips = ASC_CATS.filter(([k, e]) => counts[k + '|' + e]).map(([k, e]) => `<button type="button" class="chip" data-acat="${k}|${e}" aria-pressed="${k + '|' + e === cat}">${esc(t(k))}${k === 'board' ? '' : ' · ' + esc(t(e))} <small>${counts[k + '|' + e]}</small></button>`).join('');
  let chart;
  if (!sel.length) chart = emptyBox(t('no_metric_t'), t('no_metric'));
  else if (!drawn.length) chart = emptyBox(t('no_data_t'), t('no_flash_yet'));
  else {
    const legend = series.map(s => {
      const m = s.metric;
      if (!s.points.length) return `<div class="lg"><i style="background:${s.color}"></i><div><b>${esc(m.label)}</b><span>${esc(t('novals'))}</span></div></div>`;
      const ys = s.points.map(p => p.y), last = ys[ys.length - 1];
      const best = m.lower ? Math.min(...ys) : Math.max(...ys);
      return `<div class="lg"><i style="background:${s.color}"></i><div><b>${esc(m.label)}</b><span>${esc(t('last'))} ${esc(mval(m, last))}${m.noBest ? '' : ' · ' + esc(t('best')) + ' ' + esc(mval(m, best))} · ${esc(t('since', { date: shortDate(s.points[0].x) }))}</span></div></div>`;
    }).join('');
    chart = `${layoutSegHTML(drawn.length)}${chartsHTML(drawn, state.progLayout, { key: 'asc|' + cat, title: t(kind) + ' · ' + t(env) })}<div class="legend">${legend}</div>${sel.includes('att') ? hintP(t('att_lower_hint')) : ''}`;
  }
  chart += lvlCfg + ptsHint + gapCfgHTML();

  // pyramid period: all, last 12 months, or one calendar year that has entries
  const years = [...new Set(list.map(e => new Date(e.ts).getFullYear()))].sort((a, b) => b - a);
  let per = state.pyrPeriod;
  if (per === 'year') per = String(new Date().getFullYear());
  if (per !== 'all' && per !== '12m' && !years.includes(Number(per))) per = 'all';
  state.pyrPeriod = per;
  const inPer = per === 'all' ? list
    : per === '12m' ? list.filter(e => e.ts >= Date.now() - 365 * DAY)
    : list.filter(e => new Date(e.ts).getFullYear() === Number(per));
  const nFlash = inPer.filter(e => e.flash).length;
  const perChips = [['all', t('per_all')], ['12m', t('per_12')], ...years.map(y => [String(y), String(y)])].map(([k, l]) => `<button type="button" class="chip" data-per="${k}" aria-pressed="${k === per}">${esc(l)}</button>`).join('');
  const pyr = inPer.length
    ? `${hintP(t('pyr_count', { n: inPer.length, f: nFlash }))}${pyramidSVG(sc, inPer)}
       <div class="swatches"><span><i style="background:var(--c2)"></i>${esc(t('flash'))}</span><span><i style="background:var(--c1)"></i>${esc(t('not_flashed'))}</span></div>`
    : emptyBox(t('no_asc_period'));

  card.innerHTML = `<h2>${esc(t('prog'))}</h2>
    <div class="lbl">${esc(t('p_type'))}</div><div class="chips">${catChips}</div>${boardChips}
    ${hintP(sc.title)}${hidden ? hintP(t('other_scale', { n: hidden })) : ''}
    <div class="lbl">${esc(t('p_values_asc'))}</div><div class="chips">${metricChipsHTML(ms, sel, 'data-ametric')}</div>${chart}
    <h2 style="margin-top:10px">${esc(t('pyramid'))}</h2><div class="chips">${perChips}</div>${pyr}`;
  $$('[data-acat]', card).forEach(b => b.addEventListener('click', () => { state.progCat.ascent = b.dataset.acat; renderProg(); }));
  $$('[data-aboard]', card).forEach(b => b.addEventListener('click', () => { state.progBoard = b.dataset.aboard; state.progAngle = 'all'; renderProg(); }));
  $$('[data-aang]', card).forEach(b => b.addEventListener('click', () => { state.progAngle = b.dataset.aang === 'all' ? 'all' : Number(b.dataset.aang); renderProg(); }));
  $$('[data-ametric]', card).forEach(b => b.addEventListener('click', () => toggleMetric('ascent', b.dataset.ametric)));
  $$('[data-layout]', card).forEach(b => b.addEventListener('click', () => { state.progLayout = b.dataset.layout; renderProg(); }));
  $$('[data-per]', card).forEach(b => b.addEventListener('click', () => { state.pyrPeriod = b.dataset.per; renderProg(); }));
  bindGap(card);
  $$('[data-lvl]', card).forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.lvl, max = k === 'top' ? 30 : k === 'ptsWeeks' ? 26 : 52;
    S.lvl[k] = Math.min(max, Math.max(1, S.lvl[k] + Number(b.dataset.d)));
    saveSettings(); renderProg();
  }));
}

function render() {
  fillExList();
  fillAreaList();
  initialPrefill();
  if (state.tab === 'log') { renderBackupReminder(); renderToday(); }
  if (state.tab === 'hist') renderHist();
  if (state.tab === 'prog') renderProg();
  if (state.tab === 'settings') renderSettings();
  if (state.tab === 'plan') renderPlan();
}

/* ---------- timer ---------- */
const PRESETS = { rep: { hang: 7, rest: 3, reps: 6, sets: 3, setrest: 180 }, max: { hang: 10, rest: 0, reps: 1, sets: 5, setrest: 180 }, long: { hang: 30, rest: 0, reps: 1, sets: 3, setrest: 120 } };
$$('#tm-presets .chip').forEach(b => b.addEventListener('click', () => {
  const p = PRESETS[b.dataset.p];
  $('#t-hang').value = p.hang; $('#t-rest').value = p.rest; $('#t-reps').value = p.reps; $('#t-sets').value = p.sets; $('#t-setrest').value = p.setrest;
  $$('#tm-presets .chip').forEach(x => x.setAttribute('aria-pressed', x === b));
  idleDisplay(); saveTimer();
}));
['#t-hang', '#t-rest', '#t-reps', '#t-sets', '#t-setrest', '#t-prep'].forEach(id => $(id).addEventListener('input', () => {
  $$('#tm-presets .chip').forEach(x => x.setAttribute('aria-pressed', 'false')); idleDisplay(); saveTimer();
}));
/* The timer settings survive closing the app: saved on every change, restored at start. */
const TM_KEY = NS + '.timer';
const TM_FIELDS = ['hang', 'rest', 'reps', 'sets', 'setrest', 'prep'];
function saveTimer() {
  const c = tcfg(), p = $('#tm-presets .chip[aria-pressed="true"]');
  try { localStorage.setItem(TM_KEY, JSON.stringify({ ...c, preset: p ? p.dataset.p : null })); } catch (e) { }
}
function loadTimer() {
  let s = null; try { s = JSON.parse(localStorage.getItem(TM_KEY) || 'null'); } catch (e) { }
  if (!s) return;
  TM_FIELDS.forEach(k => { if (Number.isFinite(s[k])) $('#t-' + k).value = s[k]; });
  $$('#tm-presets .chip').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.p === s.preset)));
}
/* Set and rep counters while it runs: big enough to read from the hangboard. */
const tmCounts = (s, S, r, R) => `<span class="tm-cnt"><span class="n"><b>${s}</b>/${S}</span><small>${esc(t('m_sets'))}</small></span>`
  + `<span class="tm-cnt"><span class="n"><b>${r}</b>/${R}</span><small>${esc(t('reps_short'))}</small></span>`;

const T = { phases: [], idx: 0, end: 0, left: 0, iv: null, paused: false, lastBeep: null, cfg: null, done: false };
let actx = null, wake = null;
const PHASE_KEY = { prep: 'tm_prep', hang: 'tm_hang', rest: 'tm_rest', setrest: 'tm_setrest' };

function tcfg() {
  const g = (id, d, min) => { const v = parseFloat($(id).value); return Number.isFinite(v) && v >= min ? Math.round(v) : d; };
  return { hang: g('#t-hang', 7, 1), rest: g('#t-rest', 3, 0), reps: g('#t-reps', 6, 1), sets: g('#t-sets', 3, 1), setrest: g('#t-setrest', 180, 0), prep: g('#t-prep', 5, 0) };
}
function buildPhases(c) {
  const ph = [];
  if (c.prep) ph.push({ k: 'prep', d: c.prep, s: 1, r: 1 });
  for (let s = 1; s <= c.sets; s++) {
    for (let r = 1; r <= c.reps; r++) {
      ph.push({ k: 'hang', d: c.hang, s, r });
      if (r < c.reps && c.rest) ph.push({ k: 'rest', d: c.rest, s, r });
    }
    if (s < c.sets && c.setrest) ph.push({ k: 'setrest', d: c.setrest, s: s + 1, r: 1 });
  }
  return ph;
}
function idleDisplay() {
  if (T.iv || T.done) return;
  const c = tcfg();
  $('#tm').classList.remove('running'); $('#tm').dataset.phase = 'idle'; $('#tm-phase').textContent = t('tm_ready');
  $('#tm-big').textContent = c.hang;
  $('#tm-sub').textContent = t('tm_sub_idle', { s: c.sets, r: c.reps });
  $('#tm-bar').style.width = '0';
}
function beep(freq, dur) {
  if (!actx) return;
  try {
    const o = actx.createOscillator(), g = actx.createGain(), now = actx.currentTime;
    o.frequency.value = freq; o.connect(g); g.connect(actx.destination);
    g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.35, now + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.start(now); o.stop(now + dur + 0.03);
  } catch (e) { }
}
const totalDur = () => T.phases.reduce((a, p) => a + p.d, 0);
function startPhaseLabels() {
  const p = T.phases[T.idx];
  $('#tm').dataset.phase = p.k; $('#tm-phase').textContent = t(PHASE_KEY[p.k]);
  $('#tm').classList.add('running'); $('#tm-sub').innerHTML = tmCounts(p.s, T.cfg.sets, p.r, T.cfg.reps);
}
function startPhase() {
  T.end = performance.now() + T.phases[T.idx].d * 1000; T.lastBeep = null;
  startPhaseLabels();
}
function tick() {
  if (T.paused) return;
  const p = T.phases[T.idx];
  const left = T.end - performance.now();
  const sec = Math.max(0, Math.ceil(left / 1000));
  $('#tm-big').textContent = sec;
  if (sec <= 3 && sec > 0 && T.lastBeep !== sec) { T.lastBeep = sec; beep(660, 0.1); }
  const elapsed = T.phases.slice(0, T.idx).reduce((a, q) => a + q.d, 0) + (p.d - Math.max(0, left / 1000));
  $('#tm-bar').style.width = Math.min(100, elapsed / totalDur() * 100) + '%';
  if (left <= 0) {
    T.idx++;
    const next = T.phases[T.idx];
    beep(next && next.k === 'hang' ? 1046 : 520, 0.35);
    try { navigator.vibrate && navigator.vibrate(200); } catch (e) { }
    if (!next) return finish();
    startPhase();
  }
}
async function requestWake() { try { if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch (e) { wake = null; } }
function releaseWake() { try { wake && wake.release(); } catch (e) { } wake = null; }
function finishLabels() {
  $('#tm').classList.remove('running'); $('#tm').dataset.phase = 'done'; $('#tm-phase').textContent = t('tm_done'); $('#tm-big').textContent = '✓';
  $('#tm-sub').textContent = t('tm_donesub', { s: T.cfg.sets, r: T.cfg.reps }); $('#tm-bar').style.width = '100%';
}
function finish() {
  clearInterval(T.iv); T.iv = null; T.done = true; releaseWake();
  finishLabels();
  $('#tm-start').textContent = t('tm_again'); $('#tm-stop').hidden = true; $('#tm-log').hidden = false;
}
$('#tm-start').addEventListener('click', () => {
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume && actx.resume(); } catch (e) { actx = null; }
  if (T.iv && !T.paused) { T.paused = true; T.left = T.end - performance.now(); $('#tm-start').textContent = t('tm_resume'); releaseWake(); return; }
  if (T.iv && T.paused) { T.paused = false; T.end = performance.now() + T.left; $('#tm-start').textContent = t('tm_pause'); requestWake(); return; }
  saveTimer(); T.cfg = tcfg(); T.phases = buildPhases(T.cfg); T.idx = 0; T.paused = false; T.done = false;
  $('#tm-log').hidden = true; $('#tm-stop').hidden = false; $('#tm-start').textContent = t('tm_pause');
  startPhase(); requestWake();
  T.iv = setInterval(tick, 100); tick();
});
$('#tm-stop').addEventListener('click', () => {
  clearInterval(T.iv); T.iv = null; T.paused = false; T.done = false; releaseWake();
  $('#tm-start').textContent = t('tm_start'); $('#tm-stop').hidden = true; idleDisplay();
});
$('#tm-log').addEventListener('click', () => {
  const c = T.cfg;
  $('#h-proto').value = c.reps > 1 ? 'rep' : c.hang >= 20 ? 'long' : 'max';
  onHangCategoryChange();
  $('#h-hang').value = c.hang; $('#h-rest').value = c.rest; $('#h-reps').value = c.reps;
  const rows = currentRows();
  const first = rows[0] || { e: 20, l: 0 };
  const pick = (i, k, d) => (rows[i] && Number.isFinite(rows[i][k]) ? rows[i][k] : (Number.isFinite(first[k]) ? first[k] : d));
  setHangRows(Array.from({ length: c.sets }, (_, i) => pick(i, 'e', 20)), Array.from({ length: c.sets }, (_, i) => pick(i, 'l', 0)));
  T.done = false;
  resetDates(); setLogType('hang'); showTab('log');
  toast(t('tm_logged'));
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && T.iv && !T.paused) requestWake(); });

Object.assign(I18N.de, {
  bk_download: 'Herunterladen', bk_share: 'Teilen', bk_share_title: 'Edgework-Sicherung', bk_share_text: 'Sicherung vom {date}',
  bk_shared: 'Sicherung geteilt', bk_share_fail: 'Teilen hat nicht geklappt. Lade die Sicherung stattdessen herunter.',
  bk_remind: 'Erinnerung', bk_remind_hint: 'Erinnert dich beim Öffnen der App an eine neue Sicherung, wenn die letzte älter ist.',
  bk_n0: 'Aus', bk_n3: '3 Tage', bk_n7: 'Wöchentlich', bk_n14: '2 Wochen', bk_n30: 'Monatlich',
  bk_due: 'Deine letzte Sicherung ist {n} Tage alt.', bk_due_never: 'Du hast noch keine Sicherung gespeichert.',
  bk_due_hint: 'Deine Daten liegen nur auf diesem Handy. Speichere oder teile eine Sicherung, z. B. per Mail an dich selbst.',
  bk_later: 'Später'
});
Object.assign(I18N.en, {
  bk_download: 'Download', bk_share: 'Share', bk_share_title: 'Edgework backup', bk_share_text: 'Backup from {date}',
  bk_shared: 'Backup shared', bk_share_fail: 'Sharing did not work. Download the backup instead.',
  bk_remind: 'Reminder', bk_remind_hint: 'Reminds you to make a new backup when you open the app and the last one is older.',
  bk_n0: 'Off', bk_n3: '3 days', bk_n7: 'Weekly', bk_n14: '2 weeks', bk_n30: 'Monthly',
  bk_due: 'Your last backup is {n} days old.', bk_due_never: 'You have not saved a backup yet.',
  bk_due_hint: 'Your data lives only on this phone. Save or share a backup, e.g. by email to yourself.',
  bk_later: 'Later'
});

Object.assign(I18N.de, {
  edit: 'Bearbeiten', edit_save: 'Änderung speichern', edit_saved: 'Änderung gespeichert', edit_cancelled: 'Bearbeiten abgebrochen',
  edit_bar: 'Du bearbeitest den Eintrag vom {date}', edit_cancel: 'Bearbeiten abbrechen'
});
Object.assign(I18N.en, {
  edit: 'Edit', edit_save: 'Save changes', edit_saved: 'Changes saved', edit_cancelled: 'Editing cancelled',
  edit_bar: 'You are editing the entry from {date}', edit_cancel: 'Cancel editing'
});
