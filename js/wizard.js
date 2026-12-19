'use strict';
/* Plan assistant ("Plan mit Edgework").
   Six steps build one block: 1 block type and dates, 2 sessions per week, 3 what each session is,
   4 details (experience, time, grip, tests, days), 5 the proposal, 6 placing the sessions on weekdays.
   Rest rules (the week repeats, so Sunday and Monday are neighbours): two finger-intensive sessions
   need 48 h between them, two heavy pulling sessions too; projecting and tests want a day without
   finger load before them; more than three training days in a row and weeks without a rest day are flagged.
   The result is an ordinary block: template week A, plus adjusted weeks for the tests. */

const WZ_BLOCKS = ['base', 'endu', 'max', 'pe', 'power', 'perf', 'recov'];
const WZ_WEEKS = { base: 6, endu: 6, max: 5, pe: 4, power: 4, perf: 3, recov: 1 };
const WZ_NEXT = { base: 'max', endu: 'max', max: 'power', power: 'pe', pe: 'perf', perf: 'recov', recov: 'base' };
const WZ_CATS = ['boulder', 'board', 'campus', 'hang', 'rope', 'kraft', 'anta'];
const WZ_OPTS = {
  boulder: ['blimit', 'proj', 'bpower', 'bcomp', 'bvol', 'b4x4', 'btech'],
  board: ['board', 'boardpe'],
  campus: ['cbfeet', 'cbladder', 'cbmax', 'cbdouble', 'cbpe'],
  hang: ['hmax', 'hmin', 'hrep', 'hlong'],
  rope: ['rvol', 'rpe', 'rons', 'rproj'],
  kraft: ['kpull', 'kfull', 'kpower', 'kcore'],
  anta: ['anta']
};
/* Per focus: session type, finger load fl (2 high, 1 medium), pulling load pl (2 heavy), fresh = wants a rested day before. */
const WZ_F = {
  blimit: { type: 'blimit', fl: 2, fresh: true }, proj: { type: 'proj', fl: 2, fresh: true }, bpower: { type: 'bpower', fl: 2 },
  bvol: { type: 'bvol', fl: 1 }, b4x4: { type: 'b4x4', fl: 1 }, btech: { type: 'btech', fl: 0 },
  board: { type: 'board', fl: 2 }, boardpe: { type: 'board', fl: 1 }, bcomp: { type: 'bcomp', fl: 1 }, rons: { type: 'rons', fl: 1 }, kcore: { type: 'kraft', pl: 0 },
  cbfeet: { type: 'campus', fl: 1 }, cbladder: { type: 'campus', fl: 2 }, cbmax: { type: 'campus', fl: 2, fresh: true },
  cbdouble: { type: 'campus', fl: 2, fresh: true }, cbpe: { type: 'campus', fl: 2 },
  hmax: { type: 'hang', fl: 2 }, hmin: { type: 'hang', fl: 2 }, hrep: { type: 'hang', fl: 2 }, hlong: { type: 'hang', fl: 1 },
  rvol: { type: 'rvol', fl: 0 }, rpe: { type: 'rpe', fl: 1 }, rproj: { type: 'rproj', fl: 2, fresh: true },
  kpull: { type: 'kraft', pl: 2 }, kfull: { type: 'kraft', pl: 1 }, kpower: { type: 'kraft', pl: 2 },
  anta: { type: 'anta' }
};
/* Default week per block type; adding a session in a category takes the next default, else the first recommended. */
const WZ_DEF = {
  base: { boulder: ['bvol', 'btech'], board: [], campus: [], hang: ['hlong'], rope: ['rvol'], kraft: ['kfull', 'kfull'], anta: ['anta'] },
  endu: { boulder: ['b4x4'], board: [], campus: [], hang: ['hrep'], rope: ['rvol', 'rpe'], kraft: ['kfull'], anta: ['anta'] },
  max: { boulder: ['blimit', 'bvol'], board: ['board'], campus: [], hang: ['hmax'], rope: [], kraft: ['kpull'], anta: ['anta'] },
  pe: { boulder: ['b4x4', 'proj'], board: [], campus: [], hang: ['hrep'], rope: ['rpe'], kraft: ['kfull'], anta: ['anta'] },
  power: { boulder: ['bpower', 'bvol'], board: ['board'], campus: [], hang: ['hmax'], rope: [], kraft: ['kpower'], anta: ['anta'] },
  perf: { boulder: ['proj', 'blimit'], board: [], campus: [], hang: ['hmax'], rope: [], kraft: ['kpull'], anta: ['anta'] },
  recov: { boulder: ['btech'], board: [], campus: [], hang: [], rope: ['rvol'], kraft: ['kfull'], anta: ['anta'] }
};
/* Variants for rope climbers (used by the season planner): more routes, bouldering where it builds strength. */
const WZ_DEF_ROPE = {
  base: { boulder: ['bvol'], board: [], campus: [], hang: ['hlong'], rope: ['rvol', 'rvol'], kraft: ['kfull'], anta: ['anta'] },
  endu: { boulder: ['b4x4'], board: [], campus: [], hang: ['hrep'], rope: ['rvol', 'rpe'], kraft: ['kfull'], anta: ['anta'] },
  max: { boulder: ['blimit', 'bvol'], board: [], campus: [], hang: ['hmax'], rope: ['rvol'], kraft: ['kpull'], anta: ['anta'] },
  pe: { boulder: ['b4x4'], board: [], campus: [], hang: ['hrep'], rope: ['rpe', 'rpe'], kraft: ['kfull'], anta: ['anta'] },
  power: { boulder: ['bpower', 'blimit'], board: [], campus: [], hang: ['hmax'], rope: ['rvol'], kraft: ['kpower'], anta: ['anta'] },
  perf: { boulder: ['blimit'], board: [], campus: [], hang: ['hmax'], rope: ['rproj', 'rpe'], kraft: ['kpull'], anta: ['anta'] },
  recov: { boulder: ['btech'], board: [], campus: [], hang: [], rope: ['rvol'], kraft: ['kfull'], anta: ['anta'] }
};
/* Performance phase before a competition: hard, short, powerful bouldering. */
const WZ_DEF_COMP = { boulder: ['blimit', 'bcomp'], board: ['board'], campus: [], hang: ['hmax'], rope: [], kraft: ['kpower'], anta: ['anta'] };
const WZ_REC = {
  base: ['bvol', 'btech', 'b4x4', 'cbfeet', 'kcore', 'rons', 'hlong', 'hrep', 'rvol', 'kfull', 'anta'],
  endu: ['b4x4', 'bvol', 'boardpe', 'rons', 'hrep', 'hlong', 'rvol', 'rpe', 'kfull', 'anta'],
  max: ['blimit', 'proj', 'board', 'kcore', 'cbmax', 'cbfeet', 'hmax', 'hmin', 'rproj', 'kpull', 'anta'],
  pe: ['b4x4', 'proj', 'board', 'boardpe', 'rons', 'cbpe', 'hrep', 'rpe', 'kfull', 'anta'],
  power: ['bpower', 'bcomp', 'blimit', 'board', 'kcore', 'cbladder', 'cbmax', 'cbdouble', 'hmax', 'rproj', 'kpower', 'anta'],
  perf: ['proj', 'blimit', 'bpower', 'bcomp', 'rons', 'board', 'cbladder', 'hmax', 'rproj', 'rpe', 'kpull', 'anta'],
  recov: ['btech', 'bvol', 'rvol', 'hlong', 'kfull', 'anta']
};
const WZ_SETS = { beg: -1, mid: 0, adv: 1 };
/* Bouldering sessions apart weigh most, so a crowded week keeps them apart and warns about the hangboard instead. */
const WZ_WEIGHT = { bb: 15, bbsame: 16, ff: 10, ffsame: 9, pp: 6, fresh: 5, streak: 3, norest: 4, avail: 20 };
const isBoulder = e => e.cat === 'boulder' || e.cat === 'board';
const isFlexWz = o => o && o.sched === 'flex';

const wzRec = (blk, f) => WZ_REC[blk].includes(f);
const wzFirstRec = (blk, cat) => WZ_OPTS[cat].find(f => wzRec(blk, f)) || WZ_OPTS[cat][0];
const wzNextFocus = (blk, cat, i) => WZ_DEF[blk][cat][i] || wzFirstRec(blk, cat);
/* Own sessions saved from a plan (P.own) count as foci of their category: id 'own…'. */
const wzOwn = f => (String(f).startsWith('own') ? P.own.find(o => o.id === f) : null);
const wzOpts = cat => [...WZ_OPTS[cat], ...P.own.filter(o => o.cat === cat).map(o => o.id)];
function wzF(f) {
  if (WZ_F[f]) return WZ_F[f];
  const o = wzOwn(f);
  return o ? { type: o.type, fl: o.cat === 'kraft' ? 0 : o.fl, pl: o.cat === 'kraft' ? o.fl : 0, fresh: !!o.fresh, own: true } : { type: 'cfree', fl: 0 };
}
const wzFName = f => { const o = wzOwn(f); return o ? o.name : WZ_F[f] ? t('wf_' + f) : t('own_gone'); };
/* Maintenance sessions chosen in step 4 (keys 'block:session'), or the key sessions of the last blocks by default. */
function wzMaintSel(wz, exceptId) {
  const cands = maintCands(wz.start, exceptId);
  if (!wz.opt.maintSel) { const ob = exceptId && findBlock(exceptId); return ob && ob.maint ? ob.maint.opts.slice() : maintOpts(wz.start, exceptId); }
  return cands.filter(c => wz.opt.maintSel.includes(maintKey(c))).map(c => ({ b: c.b, sid: c.sid, type: c.type }));
}
function wzMaintHTML(wz) {
  const o = wz.opt, cands = wz.start ? maintCands(wz.start, wz.replace) : [];
  if (wz.blk === 'recov' || (wz.start && !cands.length)) return '';
  const sel = new Set(wzMaintSel(wz, wz.replace).map(maintKey));
  const list = o.maint !== false && cands.length ? `<div class="f" style="padding-left:28px">${cands.map(c => `<label class="check"><input type="checkbox" data-chg="wzmt" data-k="${esc(maintKey(c))}"${sel.has(maintKey(c)) ? ' checked' : ''}><span><b>${esc(c.name)}</b><span class="hint">${esc(t('mt_from', { b: c.from }))}</span></span></label>`).join('')}</div>` : '';
  return `<label class="check"><input type="checkbox" data-chg="wzo" data-k="maint"${o.maint !== false ? ' checked' : ''}><span><b>${esc(t('wz_maint'))}</b><span class="hint">${esc(t('wz_maint_hint'))}</span></span></label>${list}`;
}
const wzFDesc = f => { const o = wzOwn(f); return o ? (o.desc || t('own_tag')) : WZ_F[f] ? t('wfd_' + f) : ''; };
const wzDayName = (d, o, long) => (isFlexWz(o) ? t('fx_day', { n: d + 1 }) : t((long ? 'dl' : 'd') + d));
const wzElName = (e, o) => `${wzFName(e.f)}${e.day != null ? ` (${wzDayName(e.day, o)})` : ''}`;
const wzBoulders = foci => foci.boulder.length + foci.board.length;
const wzC = o => (isFlexWz(o) ? o.cycle || 7 : 7);
const cdist = (a, b, C = 7) => { const d = Math.abs(a - b) % C; return Math.min(d, C - d); };
/* Block length: in weeks for fixed weekdays, in cycles (rounded from the weeks of step 1) for fixed gaps. */
const wzCycles = wz => (isFlexWz(wz.opt) ? Math.max(1, Math.round(wz.weeks * 7 / wzC(wz.opt))) : wz.weeks);
const wzHigh = foci => WZ_CATS.reduce((n, c) => n + foci[c].filter(f => wzF(f).fl === 2).length, 0);
const wzTotal = foci => WZ_CATS.reduce((n, c) => n + foci[c].length, 0);

function wzFociFor(blk, counts) {
  const foci = {};
  WZ_CATS.forEach(c => { foci[c] = Array.from({ length: counts[c] || 0 }, (_, i) => wzNextFocus(blk, c, i)); });
  return foci;
}
function wzFreeStart(start, weeks) {
  let s = start, guard = 0;
  while (overlapping(s, weeks, null) && guard++ < 520) s = addDays(s, 7);
  return s;
}
function wzNew(opts = {}) {
  const blk = WZ_BLOCKS.includes(opts.blk) ? opts.blk : 'max';
  const today = todayStr(), mon = dayIdx(today) === 0 ? today : addDays(mondayOf(today), 7);
  const weeks = opts.weeks || WZ_WEEKS[blk];
  const g = opts.from;
  const opt = { ...wzDefaultOpt(), ...(g ? clone(g.opt) : {}) };
  if (!opts.replace) { delete opt.maintSel; delete opt.adjStart; delete opt.adjInc; }
  /* Re-planning an existing block keeps its exact sessions; "next block" keeps only how many of each kind. */
  const foci = g && opts.replace ? clone(g.foci) : g ? wzFociFor(blk, Object.fromEntries(WZ_CATS.map(c => [c, (g.foci[c] || []).length]))) : clone(WZ_DEF[blk]);
  WZ_CATS.forEach(c => { foci[c] = foci[c] || []; });
  const start = opts.replace ? opts.start : wzFreeStart(opts.start || mon, weeks);
  return { blk, start, weeks, deload: blk !== 'recov', name: opts.name || '', foci, opt, els: [], sel: null, pending: null, prevDays: g ? g.days : null, replace: opts.replace || null };
}
/* Defaults for details; grip, edge and pull exercise are taken from the latest assistant block if there is one. */
function wzDefaultOpt() {
  const last = P.blocks.filter(b => b.gen).sort((a, b) => (a.start < b.start ? 1 : -1))[0];
  const o = { exp: 'mid', dur: 90, grip: 'half', edge: 20, pull: BASE_EX[S.lang][0], tests: true, retest: true, etest: true, maint: true, auto: true, sched: 'fix', cycle: 7, avail: [1, 1, 1, 1, 1, 1, 1] };
  if (last) ['exp', 'dur', 'grip', 'edge', 'pull', 'avail'].forEach(k => { if (last.gen.opt[k] != null) o[k] = clone(last.gen.opt[k]); });
  return o;
}

/* ---------- proposal: elements and their exercises ---------- */
function wzBuildEls(wz) {
  const old = wz.els || [];
  const els = [];
  WZ_CATS.forEach(cat => wz.foci[cat].forEach((f, i) => {
    const key = cat + i, prev = old.find(e => e.key === key && e.f === f);
    let day = prev ? prev.day : null;
    if (day == null && !old.length && wz.prevDays && wz.prevDays[key] != null && wz.prevDays[key] < wzC(wz.opt)) day = wz.prevDays[key];
    const edited = !!(prev && prev.edited);
    els.push({ id: key, key, cat, f, day, edited, items: edited ? prev.items : null });
  }));
  /* Exercises nobody has edited follow the current choices (experience, time, grip …). */
  els.forEach(e => { if (!e.items) e.items = wzItems(e, wz); });
  wz.els = els; wz.sel = null; wz.pending = null;
}
const wzEx = i => BASE_EX[S.lang][i];
const kItem = (ex, n, r, note = '') => ({ id: newId('i'), kind: 'kraft', ex, sets: Array.from({ length: n }, () => ({ r, kg: 0 })), note });
/* Changes from a block review (start lower, faster progression) carried in the options. */
const wzAutoAdj = (a, o) => ({ ...a, start: a.start + (o.adjStart || 0), inc: a.inc + (o.adjInc || 0) });
function wzHang(f, wz) {
  const o = wz.opt, d = WZ_SETS[o.exp];
  const x = {
    hmax: { proto: 'max', hang: wz.blk === 'power' ? 7 : 10, rest: 0, reps: 1, n: 5 + d, note: 'wn_hmax' },
    hmin: { proto: 'minedge', hang: 10, rest: 0, reps: 1, n: 5 + d, note: 'wn_hmin' },
    hrep: { proto: 'rep', hang: 7, rest: 3, reps: 6, n: 4 + d, note: 'wn_hrep' },
    hlong: { proto: 'long', hang: 20, rest: 10, reps: 3, n: 4 + d, note: 'wn_hlong' }
  }[f];
  const n = Math.max(2, x.n);
  const it = { id: newId('i'), kind: 'hang', proto: x.proto, grip: o.grip, arm: '2', hang: x.hang, rest: x.rest, reps: x.reps, edges: Array(n).fill(o.edge), loads: Array(n).fill(0), sets: n, note: t(x.note) };
  if (o.auto && f !== 'hmin') it.auto = wzAutoAdj({ ...autoDefaults(it, { goal: wz.blk }), on: true }, o);
  return it;
}
function wzKraft(f, wz) {
  const o = wz.opt, d = WZ_SETS[o.exp];
  if (f === 'kcore') return [kItem(wzEx(5), 3, 8, t('wn_core_hlr')), kItem(wzEx(3), 4, 5, t('wn_core_fl')), kItem(t('wx_plank'), 3, 1, t('wn_core_plank'))].slice(0, o.dur >= 90 ? 3 : 2);
  const reps = f === 'kpower' ? 3 : PROG[wz.blk].reps;
  const main = kItem(o.pull || wzEx(0), Math.max(2, (f === 'kfull' ? 3 : 4) + d), reps, t(f === 'kpower' ? 'wn_kpower' : 'wn_kmain'));
  if (o.auto) main.auto = wzAutoAdj({ ...autoDefaults(main, { goal: f === 'kpower' ? 'power' : wz.blk }), on: true }, o);
  const extra = {
    kpull: [kItem(wzEx(2), 3, 3, t('wn_lockoff')), kItem(wzEx(5), 3, 8), kItem(wzEx(6), 3, 12)],
    kpower: [kItem(wzEx(5), 3, 8), kItem(wzEx(6), 3, 10), kItem(wzEx(7), 3, 8)],
    kfull: [kItem(wzEx(6), 3, 12), kItem(wzEx(12), 3, 10), kItem(wzEx(5), 3, 10)]
  }[f];
  return [main, ...extra.slice(0, { 60: 1, 90: 2, 120: 3 }[o.dur] || 2)];
}
function wzAnta(wz) {
  const list = [kItem(wzEx(6), 3, 15), kItem(wzEx(13), 3, 15)];
  if (wz.opt.dur >= 90) list.push(kItem(wzEx(8), 3, 10));
  list.push({ id: newId('i'), kind: 'climb', text: t('wt_mob') });
  return list;
}
const wzTestHang = wz => ({ id: newId('i'), kind: 'hang', proto: 'max', grip: wz.opt.grip, arm: '2', hang: 10, rest: 0, reps: 1, edges: [wz.opt.edge, wz.opt.edge, wz.opt.edge], loads: [0, 0, 0], sets: 3, note: t('wn_thang') });
const wzTestEndu = wz => ({ id: newId('i'), kind: 'hang', proto: 'rep', grip: wz.opt.grip, arm: '2', hang: 7, rest: 3, reps: 0, edges: [wz.opt.edge], loads: [0], sets: 1, etest: true, note: t('wn_etest') });
const wzTestKraft = wz => ({ id: newId('i'), kind: 'kraft', ex: wz.opt.pull || wzEx(0), sets: [{ r: 3, kg: 0 }, { r: 2, kg: 0 }, { r: 1, kg: 0 }], note: t('wn_tkraft') });
function wzItems(e, wz) {
  const own = wzOwn(e.f);
  if (own) return own.items.map(i => ({ ...clone(i), id: newId('i') }));
  if (String(e.f).startsWith('own')) return [];
  if (e.cat === 'hang') return [wzHang(e.f, wz)];
  if (e.cat === 'kraft') return wzKraft(e.f, wz);
  if (e.cat === 'anta') return wzAnta(wz);
  return [{ id: newId('i'), kind: 'climb', text: t('wt_' + e.f, { min: wz.opt.dur }) }];
}
const wzRank = e => ({ hang: 0, board: 1, campus: 1, boulder: 1, rope: 1, kraft: 2, anta: 3 }[e.cat]);
function wzOrderNote(e, els) {
  const climbSameDay = els.some(x => x.day === e.day && ['boulder', 'board', 'rope'].includes(x.cat));
  if (!climbSameDay) return '';
  if (e.cat === 'hang') return t('wn_hang_first');
  if (e.cat === 'kraft') return t('wn_kraft_after');
  if (e.cat === 'campus') return t('wn_campus_first');
  return '';
}
function wzSession(e, wz, test) {
  if (test) return { id: newId('s'), day: e.day, type: 'test', name: t(e.cat === 'hang' ? 'wz_test_hang' : 'wz_test_kraft'), note: '', items: e.cat === 'hang' ? [wzTestHang(wz), ...(wz.opt.etest !== false ? [wzTestEndu(wz)] : [])] : [wzTestKraft(wz)] };
  const named = e.cat === 'hang' || e.cat === 'kraft' || !!wzOwn(e.f);
  const items = clone(e.items || wzItems(e, wz)).filter(i => i.kind !== 'kraft' || (i.ex || '').trim()).map(i => ({ ...i, id: newId('i') }));
  return { id: newId('s'), day: e.day, type: wzF(e.f).type, name: named ? wzFName(e.f) : '', note: wzOrderNote(e, wz.els), items };
}

/* ---------- rest rules ---------- */
function wzIssues(els, o) {
  const pl = els.filter(e => e.day != null), out = [], C = wzC(o);
  const L = e => wzF(e.f);
  for (let i = 0; i < pl.length; i++) for (let j = i + 1; j < pl.length; j++) {
    const a = pl[i], b = pl[j], d = cdist(a.day, b.day, C);
    if (isBoulder(a) && isBoulder(b) && d < 2) out.push({ k: d === 0 ? 'bbsame' : 'bb', ids: [a.id, b.id] });
    else if (L(a).fl === 2 && L(b).fl === 2 && d < 2) out.push({ k: d === 0 ? 'ffsame' : 'ff', ids: [a.id, b.id] });
    if (L(a).pl === 2 && L(b).pl === 2 && d < 2) out.push({ k: 'pp', ids: [a.id, b.id] });
  }
  pl.filter(e => L(e).fresh).forEach(e => {
    const prev = (e.day + C - 1) % C, x = pl.find(y => y.day === prev && (L(y).fl || 0) >= 1);
    if (x) out.push({ k: 'fresh', ids: [e.id, x.id] });
  });
  if (pl.length) {
    const train = Array.from({ length: C }, (_, d) => pl.some(e => e.day === d && e.cat !== 'anta'));
    if (train.every(Boolean)) out.push({ k: 'norest', ids: [] });
    else {
      let run = 0, best = 0;
      for (let i = 0; i < 2 * C; i++) { run = train[i % C] ? run + 1 : 0; best = Math.max(best, run); }
      if (best > 3) out.push({ k: 'streak', ids: [], n: best });
    }
  }
  if (!isFlexWz(o)) pl.filter(e => o.avail && !o.avail[e.day]).forEach(e => out.push({ k: 'avail', ids: [e.id] }));
  return out;
}
const sameIssue = (a, b) => a.k === b.k && a.n === b.n && a.ids.slice().sort().join() === b.ids.slice().sort().join();
function wzIssueText(is, els, o) {
  const n = i => { const e = els.find(x => x.id === is.ids[i]); return e ? wzElName(e, o) : ''; };
  return t('wi_' + is.k, { a: n(0), b: n(1), n: is.n });
}
function wzScore(els, o) {
  let s = wzIssues(els, o).reduce((a, x) => a + WZ_WEIGHT[x.k], 0);
  for (let d = 0; d < wzC(o); d++) { const c = els.filter(e => e.day === d && e.cat !== 'anta').length; s += c * c * 0.3; }
  return s;
}
/* Many randomised greedy passes (hardest sessions first), keeping the arrangement with the fewest warnings. */
function wzAuto(wz) {
  const o = wz.opt;
  const prio = e => (wzF(e.f).fl || 0) * 3 + (wzF(e.f).pl || 0) * 2 + (wzF(e.f).fresh ? 1 : 0);
  let best = null, bestScore = Infinity;
  for (let tr = 0; tr < 300; tr++) {
    const els = wz.els.map(e => ({ ...e, day: null }));
    const order = els.map(e => ({ e, k: prio(e) + Math.random() * 1.5 })).sort((a, b) => b.k - a.k).map(x => x.e);
    order.forEach(e => {
      let bd = 0, bs = Infinity;
      for (let d = 0; d < wzC(o); d++) { e.day = d; const s = wzScore(els, o) + Math.random() * 0.5; if (s < bs) { bs = s; bd = d; } }
      e.day = bd;
    });
    const sc = wzScore(els, o);
    if (sc < bestScore) { bestScore = sc; best = els; }
  }
  wz.els = best; wz.sel = null; wz.pending = null;
}

/* ---------- create the block ---------- */
function wzCreate(pg, el) {
  const wz = pg.wz, err = $('#wz-err');
  if (wz.els.some(e => e.day == null)) { err.textContent = t('wz_unplaced'); return; }
  const clash = overlapping(wz.start, wzCycles(wz), wz.replace, wzC(wz.opt));
  if (clash) { err.textContent = t('e_overlap', { name: clash.name }) + ' ' + t('wz_overlap_fix'); return; }
  if (wzIssues(wz.els, wz.opt).length && !armed(el, t('wz_create_sure'))) return;
  const b = wzMakeBlock(wz);
  savePlan();
  const first = b.overrides[0] || isFlex(b);
  state.planNav = [{ p: 'season' }, { p: 'block', id: b.id, w: first ? 0 : 'tpl' }];
  renderPlan(); window.scrollTo(0, 0);
  toast(t(wz.replace ? 'wz_redone' : 'wz_done'));
}
/* Builds the block from placed sessions and adds it to the plan (or replaces wz.replace); no checks, no saving.
   x.tests / x.retest override the options (the season planner tests only in its first block), x.color and x.season are copied. */
function wzMakeBlock(wz, x = {}) {
  const els = wz.els.filter(e => e.day != null).sort((a, b) => a.day - b.day || wzRank(a) - wzRank(b));
  const sessions = els.map(e => wzSession(e, wz, false));
  const testWeek = () => {
    const list = clone(sessions);
    ['hang', 'kraft'].forEach(cat => { const i = els.findIndex(e => e.cat === cat); if (i >= 0) list[i] = wzSession(els[i], wz, true); });
    return list;
  };
  const tests = x.tests ?? wz.opt.tests, retest = x.retest ?? wz.opt.retest;
  const hasTests = els.some(e => e.cat === 'hang' || e.cat === 'kraft');
  const overrides = {};
  const nw = wzCycles(wz);
  if (hasTests && tests) overrides[0] = testWeek();
  if (hasTests && retest && wz.deload && nw > 1) overrides[nw - 1] = testWeek();
  const old = wz.replace ? findBlock(wz.replace) : null;
  const b = {
    id: old ? old.id : newId('b'), name: wz.name.trim() || `${t('g_' + wz.blk)} · ${t('kw', { n: isoWeek(wz.start) })}`,
    goal: wz.blk, goalText: '', start: wz.start, weeks: nw, cycle: wzC(wz.opt), deload: wz.deload,
    color: x.color ?? (old ? old.color : P.blocks.length % COLORS.length),
    sessions, sessionsB: [], overrides, weekMode: {},
    gen: { foci: clone(wz.foci), opt: { ...clone(wz.opt), tests, retest }, days: Object.fromEntries(wz.els.map(e => [e.key, e.day])) }
  };
  if (x.season || (old && old.season)) b.season = x.season || old.season;
  if (wz.opt.maint !== false && wz.blk !== 'recov') {
    /* Re-planning keeps what was chosen in the block view, unless step 4 changed it. */
    const keep = old && old.maint && !wz.opt.maintSel;
    const mo = keep ? old.maint.opts : wzMaintSel(wz, old ? old.id : null);
    if (mo.length || keep) b.maint = { opts: mo, log: old && old.maint ? old.maint.log || [] : [], ...(keep && old.maint.on === false ? { on: false } : {}) };
  }
  if (isFlexWz(wz.opt)) flexInit(b);
  if (old) P.blocks[P.blocks.indexOf(old)] = b; else P.blocks.push(b);
  return b;
}

/* ---------- pages ---------- */
const WZ_STEPS = ['wz_s1', 'wz_s2', 'wz_s3', 'wz_s4', 'wz_s5', 'wz_s6'];
function wizardHTML(pg) {
  const wz = pg.wz, st = pg.step;
  const prog = `<div class="wz-prog" aria-hidden="true">${WZ_STEPS.map((_, i) => `<i class="${i < st ? 'on' : ''}"></i>`).join('')}</div>`;
  const head = `<div class="card"><h2>${esc(t(wz.replace ? 'wz_title_redo' : 'wz_title'))}</h2>${prog}<p class="lbl" style="margin:0">${esc(t('wz_step', { n: st, name: t(WZ_STEPS[st - 1]) }))}</p>${st === 1 ? hintP(t('wz_intro')) : ''}</div>`;
  const body = [wzStep1, wzStep2, wzStep3, wzStep4, wzStep5, wzStep6][st - 1](wz);
  const nav = `<div class="card"><p class="err" id="wz-err"></p><div class="row" style="justify-content:space-between">
      ${st > 1 ? `<button type="button" class="btn ghost" data-act="wzprev">${esc(t('wz_prev'))}</button>` : '<span></span>'}
      ${st < 6 ? `<button type="button" class="btn" data-act="wznext">${esc(t('wz_next'))}</button>`
      : `<button type="button" class="btn" data-act="wzcreate"${wz.els.some(e => e.day == null) ? ' disabled' : ''}>${esc(t('wz_create'))}</button>`}</div></div>`;
  return head + body + nav;
}
function wzStep1(wz) {
  const blks = WZ_BLOCKS.map(b => `<label class="check"><input type="radio" name="wz-blk" value="${b}" data-chg="wz" data-k="blk"${wz.blk === b ? ' checked' : ''}><span><b>${esc(t('g_' + b))}</b><span class="hint">${esc(t('wbd_' + b))}</span></span></label>`).join('');
  return `<div class="card"><div class="lbl">${esc(t('wz_blk'))}</div><div class="items">${blks}</div></div>
    <div class="card"><div class="grid">
      <label class="f"><span>${esc(t('b_start'))}</span><span class="hint">${esc(t('b_start_hint'))}</span><input type="date" data-chg="wz" data-k="start" value="${wz.start}"></label>
      <label class="f"><span>${esc(t('b_weeks'))}</span><span class="hint">${esc(t('wz_weeks_hint', { n: WZ_WEEKS[wz.blk] }))}</span><input type="number" data-chg="wz" data-k="weeks" inputmode="numeric" min="1" max="52" value="${wz.weeks}"></label>
      <label class="check full"><input type="checkbox" data-chg="wz" data-k="deload"${wz.deload ? ' checked' : ''}><span><b>${esc(t('b_deload'))}</b><span class="hint">${esc(t('b_deload_hint'))}</span></span></label>
      <label class="f full"><span>${esc(t('wz_name'))}</span><input data-chg="wz" data-k="name" value="${esc(wz.name)}" placeholder="${esc(`${t('g_' + wz.blk)} · ${t('kw', { n: isoWeek(wz.start) })}`)}" autocomplete="off"></label>
    </div></div>`;
}
function wzStep2(wz) {
  const rows = WZ_CATS.map(c => `<div class="stepper-row"><span><b>${esc(t('wcat_' + c))}</b><span class="hint">${esc(t('wcath_' + c))}</span></span>
      <div class="stepper"><button type="button" data-act="wzdec" data-c="${c}" aria-label="−">−</button><output>${wz.foci[c].length}</output><button type="button" data-act="wzinc" data-c="${c}" aria-label="+">+</button></div></div>`).join('');
  const hi = wzHigh(wz.foci), tot = wzTotal(wz.foci), bo = wzBoulders(wz.foci), warn = hi > 3 || bo > 3;
  return `<div class="card"><div class="lbl">${esc(t('wz_per_week'))}</div>${hintP(t('wz_per_week_hint', { blk: t('g_' + wz.blk) }))}<div class="items">${rows}</div>
    <div class="banner${warn ? ' warn' : ''}"><b>${esc(t('wz_sum', { n: tot, f: hi }))}</b>${bo > 3 ? `<span>${esc(t('wi_manyb', { n: bo }))}</span>` : ''}${hi > 3 ? `<span>${esc(t('wi_many'))}</span>` : ''}</div></div>`;
}
function wzStep3(wz) {
  const cards = WZ_CATS.filter(c => wz.foci[c].length).map(c => {
    const rows = wz.foci[c].map((f, i) => {
      const fi = wzF(f).fl === 2 ? ` · ${t('wz_fi')}` : '';
      const pick = wzOpts(c).length > 1
        ? `<select data-chg="wzf" data-c="${c}" data-i="${i}">${wzOpts(c).map(x => `<option value="${x}"${x === f ? ' selected' : ''}>${esc(wzFName(x))}${wzOwn(x) ? ' · ' + esc(t('own_tag')) : wzRec(wz.blk, x) ? ' · ' + esc(t('wz_rec')) : ''}</option>`).join('')}</select>`
        : `<b>${esc(wzFName(f))}</b>`;
      return `<div class="f"><span class="lbl">${esc(t('wz_sess_n', { n: i + 1 }))}${esc(fi)}</span>${pick}${hintP(wzFDesc(f))}</div>`;
    }).join('');
    return `<div class="card"><h2>${esc(t('wcat_' + c))}</h2>${rows}</div>`;
  }).join('');
  const hi = wzHigh(wz.foci);
  return cards + (hi > 3 ? `<div class="banner warn">${esc(t('wz_sum', { n: wzTotal(wz.foci), f: hi }))} · ${esc(t('wi_many'))}</div>` : '');
}
function wzStep4(wz) {
  const o = wz.opt;
  const seg = (k, vals, label) => `<div class="seg" role="group">${vals.map(v => `<button type="button" data-act="wzopt" data-k="${k}" data-v="${v}" aria-pressed="${String(o[k]) === String(v)}">${esc(label(v))}</button>`).join('')}</div>`;
  const hasHang = wz.foci.hang.length > 0, hasKraft = wz.foci.kraft.length > 0;
  const heavy = wz.foci.hang.some(f => f === 'hmax' || f === 'hmin') || wz.foci.board.length > 0;
  const campusHard = wz.foci.campus.some(f => f !== 'cbfeet');
  const opts = (list, cur) => list.map(x => `<option value="${x.id}"${x.id === cur ? ' selected' : ''}>${esc(x[S.lang])}</option>`).join('');
  return `<div class="card">
      <div class="f"><span class="lbl">${esc(t('wz_exp'))}</span>${seg('exp', ['beg', 'mid', 'adv'], v => t('wz_' + v))}${hintP(t('wz_exp_hint'))}</div>
      ${o.exp === 'beg' && heavy ? `<div class="banner warn">${esc(t('wi_beg_hang'))}</div>` : ''}
      ${o.exp === 'beg' && campusHard ? `<div class="banner warn">${esc(t('wi_beg_campus'))}</div>` : ''}
      <div class="f"><span class="lbl">${esc(t('wz_dur'))}</span>${seg('dur', [60, 90, 120], v => v + ' min')}${hintP(t('wz_dur_hint'))}</div>
    </div>
    ${hasHang ? `<div class="card"><h2>${esc(t('wcat_hang'))}</h2><div class="grid">
      <label class="f"><span>${esc(t('wz_grip'))}</span><select data-chg="wzo" data-k="grip">${opts(GRIPS, o.grip)}</select></label>
      <label class="f"><span>${esc(t('wz_edge'))}</span><input type="number" data-chg="wzo" data-k="edge" inputmode="decimal" min="4" max="60" value="${esc(o.edge)}"></label></div></div>` : ''}
    ${hasKraft ? `<div class="card"><h2>${esc(t('wcat_kraft'))}</h2>
      <label class="f"><span>${esc(t('wz_pull'))}</span><input list="exlist" data-chg="wzo" data-k="pull" value="${esc(o.pull)}" autocomplete="off"></label></div>` : ''}
    <div class="card">
      ${hasHang || hasKraft ? `<label class="check"><input type="checkbox" data-chg="wzo" data-k="tests"${o.tests ? ' checked' : ''}><span><b>${esc(t('wz_tests'))}</b><span class="hint">${esc(t('wz_tests_hint'))}</span></span></label>
      ${wz.deload ? `<label class="check"><input type="checkbox" data-chg="wzo" data-k="retest"${o.retest ? ' checked' : ''}><span><b>${esc(t('wz_retest'))}</b><span class="hint">${esc(t('wz_retest_hint'))}</span></span></label>` : ''}
      ${hasHang && (o.tests || o.retest) ? `<label class="check"><input type="checkbox" data-chg="wzo" data-k="etest"${o.etest !== false ? ' checked' : ''}><span><b>${esc(t('wz_etest'))}</b><span class="hint">${esc(t('wz_etest_hint'))}</span></span></label>` : ''}
      <label class="check"><input type="checkbox" data-chg="wzo" data-k="auto"${o.auto ? ' checked' : ''}><span><b>${esc(t('wz_auto'))}</b><span class="hint">${esc(t('wz_auto_hint'))}</span></span></label>` : ''}
      ${wzMaintHTML(wz)}
      <div class="f"><span class="lbl">${esc(t('wz_sched'))}</span>${seg('sched', ['fix', 'flex'], v => t('wz_sched_' + v))}${hintP(t('wz_sched_' + (o.sched || 'fix') + '_hint'))}</div>
      ${isFlexWz(o) ? '' : `<div class="f"><span class="lbl">${esc(t('wz_avail'))}</span><div class="chips">${[0, 1, 2, 3, 4, 5, 6].map(d => `<button type="button" class="chip" data-act="wzavail" data-d="${d}" aria-pressed="${!!o.avail[d]}">${esc(t('d' + d))}</button>`).join('')}</div>${hintP(t('wz_avail_hint'))}</div>`}
    </div>`;
}
function wzStep5(wz) {
  const hasHang = wz.els.some(e => e.cat === 'hang'), hasKraft = wz.els.some(e => e.cat === 'kraft');
  const info = [
    t('wz_prop_hint'),
    (hasHang || hasKraft) && wz.opt.tests ? t('wz_tests_info') : '',
    (hasHang || hasKraft) && wz.opt.retest && wz.deload && wz.weeks > 1 ? t('wz_retest_info') : '',
    (hasHang || hasKraft) && wz.opt.auto ? t('wz_prog_info', { start: fmt(PROG[wz.blk].hang[0], 1), inc: fmt(PROG[wz.blk].hang[1], 1) }) : '',
    wz.deload ? t('wz_deload_info') : ''
  ].filter(Boolean).map(s => `<span>${esc(s)}</span>`).join('');
  const cards = wz.els.map(e => {
    const items = e.items.map((it, j) => wzItemEditor(e, it, j)).join('');
    const fam = typeFam(wzF(e.f).type);
    const add = k => `<button type="button" class="btn ghost small" data-act="wzitadd" data-id="${e.id}" data-k="${k}">${esc(t('wz_add_' + k))}</button>`;
    return `<div class="card" style="border-left:6px solid ${TYPE_COLOR[fam]}"><div class="row" style="justify-content:space-between"><h2>${esc(wzFName(e.f))}</h2>
      <button type="button" class="btn danger small" data-act="wzrm" data-id="${e.id}">${esc(t('wz_rm'))}</button></div>
      ${hintP(t('wcat_' + e.cat) + (wzF(e.f).fl === 2 ? ' · ' + t('wz_fi') : ''))}
      <div class="items">${items || hintP(t('se_empty'))}</div>
      <div class="row">${add('kraft')}${add('hang')}${add('climb')}${e.edited ? `<button type="button" class="btn ghost small" data-act="wzitreset" data-id="${e.id}">${esc(t('wz_it_reset'))}</button>` : ''}</div></div>`;
  }).join('');
  return `<div class="banner">${info}<span>${esc(t('wz_edit_hint'))}</span></div>${cards || emptyBox(t('wz_none'))}`;
}
/* Editable exercise inside the proposal. Changes are kept even if steps 1–4 change afterwards. */
function wzItemEditor(e, it, j) {
  const a = `data-id="${e.id}" data-j="${j}"`;
  const x = `<button type="button" class="wz-x" data-act="wzitrm" ${a} aria-label="${esc(t('wz_rm'))}">×</button>`;
  const top = label => `<div class="row" style="justify-content:space-between"><span class="lbl">${esc(label)}</span>${x}</div>`;
  const num = (k, label, v, step = 1) => `<label class="f"><span>${esc(label)}</span><input type="number" inputmode="decimal" min="0" step="${step}" data-chg="wzit" ${a} data-k="${k}" value="${esc(v)}"></label>`;
  const note = `<input data-chg="wzit" ${a} data-k="note" value="${esc(it.note || '')}" placeholder="${esc(t('note'))}" autocomplete="off">`;
  if (it.kind === 'climb') return `<div class="wz-it">${top(t('it_climb'))}<textarea rows="5" data-chg="wzit" ${a} data-k="text">${esc(it.text || '')}</textarea></div>`;
  if (it.kind === 'kraft') {
    return `<div class="wz-it">${top(t('it_kraft') + (isAuto(it) ? ' · ' + t('wz_auto_short') : ''))}
      <input list="exlist" data-chg="wzit" ${a} data-k="ex" value="${esc(it.ex || '')}" placeholder="${esc(t('ph_ex'))}" autocomplete="off">
      <div class="grid">${num('n', t('wz_sets'), it.sets.length)}${num('r', t('reps'), it.sets.length ? it.sets[0].r : 8)}</div>${note}</div>`;
  }
  const opts = (list, cur) => list.map(o => `<option value="${o.id}"${o.id === cur ? ' selected' : ''}>${esc(o[S.lang])}</option>`).join('');
  return `<div class="wz-it">${top(t('it_hang') + (isAuto(it) ? ' · ' + t('wz_auto_short') : ''))}
    <div class="grid">
      <label class="f"><span>${esc(t('proto'))}</span><select data-chg="wzit" ${a} data-k="proto">${opts(PROTOS, it.proto)}</select></label>
      <label class="f"><span>${esc(t('grip'))}</span><select data-chg="wzit" ${a} data-k="grip">${opts(GRIPS, it.grip)}</select></label>
      ${num('n', t('wz_sets'), edgesOf(it).length)}${num('edge', t('edge_mm'), edgesOf(it)[0], 0.5)}
      ${num('hang', t('hangtime') + ' (s)', it.hang)}${num('reps', t('reps'), it.reps)}${num('rest', t('rest') + ' (s)', it.rest)}
    </div>${note}</div>`;
}
function wzStep6(wz) {
  const o = wz.opt, issues = wzIssues(wz.els, o);
  const fam = e => TYPE_COLOR[typeFam(wzF(e.f).type)];
  const pool = wz.els.filter(e => e.day == null);
  const poolHTML = pool.length
    ? `<div class="chips">${pool.map(e => `<button type="button" class="chip" data-act="wzsel" data-id="${e.id}" aria-pressed="${wz.sel === e.id}"><span class="dot" style="background:${fam(e)};border-color:${fam(e)}"></span>${esc(wzFName(e.f))}</button>`).join('')}</div>${hintP(t('wz_pool_hint'))}`
    : hintP(t('wz_pool_done'));
  let pend = '';
  if (wz.pending) {
    const trial = wz.els.map(e => (e.id === wz.pending.id ? { ...e, day: wz.pending.day } : e));
    pend = `<div class="banner warn" id="wz-pending"><b>${esc(t('wz_warn_title', { day: wzDayName(wz.pending.day, o, true) }))}</b>
      <ul class="wz-issues">${wz.pending.issues.map(is => `<li>${esc(wzIssueText(is, trial, o))}</li>`).join('')}</ul>
      <div class="row"><button type="button" class="btn small" data-act="wzok">${esc(t('wz_ok'))}</button><button type="button" class="btn ghost small" data-act="wzno">${esc(t('wz_cancel'))}</button></div></div>`;
  }
  let days = '';
  for (let d = 0; d < wzC(o); d++) {
    const list = wz.els.filter(e => e.day === d).sort((a, b) => wzRank(a) - wzRank(b));
    const un = !isFlexWz(o) && !o.avail[d];
    days += `<div class="dayrow${un ? ' unavail' : ''}"><div class="dayhead"><span>${esc(wzDayName(d, o, true))}${un ? ` <small>· ${esc(t('wz_unavail'))}</small>` : ''}</span>
      ${wz.sel ? `<button type="button" class="add" data-act="wzplace" data-d="${d}">${esc(t('wz_here'))}</button>` : ''}</div>
      ${list.map(e => `<div class="sess${wz.sel === e.id ? ' sel' : ''}"><span class="bar8" style="background:${fam(e)}"></span>
        <button type="button" class="open" data-act="wzsel" data-id="${e.id}"><span class="st">${esc(wzFName(e.f))}</span><span class="sd">${esc(t('wcat_' + e.cat))}${wzF(e.f).fl === 2 ? ' · ' + esc(t('wz_fi')) : ''} · ${esc(t(wz.sel === e.id ? 'wz_moving' : 'wz_move'))}</span></button>
        <button type="button" class="wz-x" data-act="wzun" data-id="${e.id}" aria-label="${esc(t('wz_rm'))}">×</button></div>`).join('')}
      ${!list.length && !un ? `<span class="prefill">${esc(t('ty_rest'))}</span>` : ''}</div>`;
  }
  const issuesHTML = issues.length
    ? `<div class="banner warn"><b>${esc(t('wz_issues'))}</b><ul class="wz-issues">${issues.map(is => `<li>${esc(wzIssueText(is, wz.els, o))}</li>`).join('')}</ul></div>`
    : (pool.length ? '' : `<div class="banner">${esc(t('wz_fine'))}</div>`);
  const rules = `<details class="wz-rules"><summary>${esc(t('wz_rules'))}</summary><ul class="wz-issues">${t('wz_rules_txt').split('|').map(r => `<li>${esc(r)}</li>`).join('')}</ul></details>`;
  return `<div class="card"><div class="row" style="justify-content:space-between"><h2>${esc(t('wz_pool'))}</h2>
      <div class="row"><button type="button" class="btn ghost small" data-act="wzreset">${esc(t('wz_reset'))}</button><button type="button" class="btn small" data-act="wzauto">${esc(t('wz_auto_dist'))}</button></div></div>
      ${poolHTML}${pend}</div>
    ${isFlexWz(o) ? `<div class="card"><div class="stepper-row"><span><b>${esc(t('wz_cycle', { n: wzC(o) }))}</b><span class="hint">${esc(t('wz_cycle_hint', { n: wzCycles(wz), w: wz.weeks }))}</span></span>
      <div class="stepper"><button type="button" data-act="wzcyc" data-v="-1" aria-label="${esc(t('wz_cyc_minus'))}">−</button><output>${wzC(o)}</output><button type="button" data-act="wzcyc" data-v="1" aria-label="${esc(t('wz_cyc_plus'))}">+</button></div></div>${hintP(t('wz_flex_hint'))}</div>` : ''}
    <div class="card">${days}</div>
    <div class="card">${issuesHTML}${rules}</div>`;
}

/* ---------- actions ---------- */
const wzPg = () => navTop();
function wzTrimDays(wz) { const C = wzC(wz.opt); (wz.els || []).forEach(e => { if (e.day != null && e.day >= C) e.day = null; }); wz.pending = null; }
const wzEl = el => { const pg = wzPg(); return pg.wz && pg.wz.els.find(x => x.id === el.dataset.id); };
function wzRender() { renderPlan(); }
function wzGo(step) { const pg = wzPg(); pg.step = step; renderPlan(); window.scrollTo(0, 0); }
function wzBack() { const pg = wzPg(); if ((pg.p !== 'wizard' && pg.p !== 'szplan') || pg.step <= 1) return false; wzGo(pg.step - 1); return true; }
function openWizard(opts) { go({ p: 'wizard', step: 1, wz: wzNew(opts) }); }

Object.assign(ACTS, {
  wizard: () => openWizard({}),
  wznextblock() {
    const b = findBlock(navTop().id); if (!b) return;
    openWizard({ blk: WZ_NEXT[b.goal] || 'base', start: blockEnd(b), from: b.gen });
  },
  /* Re-plan a block made by the assistant: everything prefilled, creating replaces the block. */
  wzredo() {
    const b = findBlock(navTop().id); if (!b || !b.gen) return;
    const weeks = isFlex(b) ? Math.max(1, Math.round(b.weeks * cyc(b) / 7)) : b.weeks;
    const wz = wzNew({ blk: WZ_BLOCKS.includes(b.goal) ? b.goal : 'base', start: b.start, weeks, from: b.gen, replace: b.id, name: b.name });
    wz.deload = b.deload;
    go({ p: 'wizard', step: 1, wz });
  },
  wzprev: () => wzBack(),
  wznext() {
    const pg = wzPg(), wz = pg.wz, err = $('#wz-err');
    if (pg.step === 1) {
      if (!wz.start) { err.textContent = t('e_bstart'); return; }
      if (!(wz.weeks >= 1 && wz.weeks <= 52)) { err.textContent = t('e_bweeks'); return; }
      const clash = overlapping(wz.start, wzCycles(wz), wz.replace, wzC(wz.opt));
      if (clash) { err.textContent = t('e_overlap', { name: clash.name }); return; }
    }
    if (pg.step === 2 && !wzTotal(wz.foci)) { err.textContent = t('wz_none'); return; }
    if (pg.step === 4) wzBuildEls(wz);
    if (pg.step === 5 && !wz.els.length) { err.textContent = t('wz_none'); return; }
    wzGo(pg.step + 1);
  },
  wzinc(el) { const wz = wzPg().wz, c = el.dataset.c, l = wz.foci[c]; if (l.length < 7) l.push(wzNextFocus(wz.blk, c, l.length)); wzRender(); },
  wzdec(el) { const wz = wzPg().wz; wz.foci[el.dataset.c].pop(); wzRender(); },
  wzopt(el) {
    const wz = wzPg().wz, o = wz.opt, k = el.dataset.k;
    o[k] = k === 'dur' ? Number(el.dataset.v) : el.dataset.v;
    if (k === 'sched') wzTrimDays(wz);
    wzRender();
  },
  /* Fixed gaps: the cycle may be 3–14 days long; sessions on a removed day go back to the pool. */
  wzcyc(el) { const wz = wzPg().wz, o = wz.opt; o.cycle = Math.max(3, Math.min(14, wzC(o) + Number(el.dataset.v))); wzTrimDays(wz); wzRender(); },
  wzavail(el) { const o = wzPg().wz.opt, d = Number(el.dataset.d); o.avail[d] = o.avail[d] ? 0 : 1; wzRender(); },
  /* Removing a session keeps everything else (days, edited exercises); keys are renumbered per category. */
  wzrm(el) {
    const wz = wzPg().wz, e = wz.els.find(x => x.id === el.dataset.id); if (!e) return;
    wz.foci[e.cat].splice(Number(e.key.slice(e.cat.length)), 1);
    const cnt = {};
    wz.els = wz.els.filter(x => x !== e);
    wz.els.forEach(x => { cnt[x.cat] = (cnt[x.cat] ?? -1) + 1; x.key = x.id = x.cat + cnt[x.cat]; });
    wzRender();
  },
  wzitrm(el) { const e = wzEl(el); if (!e) return; e.items.splice(Number(el.dataset.j), 1); e.edited = true; wzRender(); },
  wzitadd(el) {
    const wz = wzPg().wz, e = wzEl(el); if (!e) return;
    const k = el.dataset.k;
    const it = k === 'kraft' ? kItem('', 3, 8) : k === 'hang' ? wzHang(e.cat === 'hang' ? e.f : 'hrep', wz) : { id: newId('i'), kind: 'climb', text: '' };
    if (k === 'hang') delete it.auto;
    e.items.push(it); e.edited = true; wzRender();
  },
  wzitreset(el) { const wz = wzPg().wz, e = wzEl(el); if (!e) return; e.items = wzItems(e, wz); e.edited = false; wzRender(); },
  wzsel(el) { const wz = wzPg().wz; wz.sel = wz.sel === el.dataset.id ? null : el.dataset.id; wz.pending = null; wzRender(); },
  wzplace(el) {
    const wz = wzPg().wz, d = Number(el.dataset.d), e = wz.els.find(x => x.id === wz.sel);
    if (!e) return;
    const before = wzIssues(wz.els, wz.opt);
    const trial = wz.els.map(x => (x.id === e.id ? { ...x, day: d } : x));
    const fresh = wzIssues(trial, wz.opt).filter(is => !before.some(b => sameIssue(b, is)));
    if (fresh.length) wz.pending = { id: e.id, day: d, issues: fresh };
    else { e.day = d; wz.sel = null; wz.pending = null; }
    wzRender();
    if (wz.pending && $('#wz-pending')) $('#wz-pending').scrollIntoView({ block: 'center', behavior: 'smooth' });
  },
  wzok() { const wz = wzPg().wz, p = wz.pending, e = p && wz.els.find(x => x.id === p.id); if (e) e.day = p.day; wz.pending = null; wz.sel = null; wzRender(); },
  wzno() { const wz = wzPg().wz; wz.pending = null; wzRender(); },
  wzun(el) { const wz = wzPg().wz, e = wz.els.find(x => x.id === el.dataset.id); if (e) e.day = null; wz.sel = null; wz.pending = null; wzRender(); },
  wzauto() { wzAuto(wzPg().wz); wzRender(); },
  wzreset() { const wz = wzPg().wz; wz.els.forEach(e => { e.day = null; }); wz.sel = null; wz.pending = null; wzRender(); },
  wzcreate: el => wzCreate(wzPg(), el)
});
Object.assign(CHG, {
  wz(el) {
    const wz = wzPg().wz, k = el.dataset.k;
    if (k === 'blk') {
      wz.blk = el.value; wz.foci = clone(WZ_DEF[wz.blk]); wz.weeks = WZ_WEEKS[wz.blk]; wz.els = []; wz.prevDays = null;
    } else if (k === 'start') { if (el.value) wz.start = mondayOf(el.value); }
    else if (k === 'weeks') wz.weeks = parseInt(el.value, 10);
    else if (k === 'deload') wz.deload = el.checked;
    else if (k === 'name') { wz.name = el.value; return; }
    wzRender();
  },
  wzf(el) { const wz = wzPg().wz; wz.foci[el.dataset.c][Number(el.dataset.i)] = el.value; wzRender(); },
  wzit(el) {
    const e = wzEl(el), it = e && e.items[Number(el.dataset.j)];
    if (!it) return;
    const k = el.dataset.k, v = el.value, n = parseFloat(v), first = !e.edited;
    e.edited = true;
    if (k === 'text') it.text = v;
    else if (k === 'ex' || k === 'note') it[k] = v.trim();
    else if (k === 'proto' || k === 'grip') it[k] = v;
    else if (!(n >= 0)) return;
    else if (k === 'n') {
      const c = Math.max(1, Math.min(20, Math.round(n)));
      if (it.kind === 'kraft') { const r = it.sets.length ? it.sets[0].r : 8; it.sets = Array.from({ length: c }, () => ({ r, kg: 0 })); }
      else { const ed = edgesOf(it)[0]; it.edges = Array(c).fill(ed); it.loads = Array(c).fill(0); it.sets = c; }
    } else if (k === 'r') it.sets.forEach(s => { s.r = Math.max(1, Math.round(n)); });
    else if (k === 'edge') { if (n > 0) it.edges = edgesOf(it).map(() => n); }
    else if (k === 'reps') it.reps = Math.max(1, Math.round(n));
    else it[k] = n;
    /* First change: redraw once (keeping the scroll position) so "back to proposal" appears. */
    if (first) { const y = window.scrollY; wzRender(); window.scrollTo(0, y); }
  },
  wzmt(el) {
    const wz = wzPg().wz, k = el.dataset.k;
    const cur = wzMaintSel(wz, wz.replace).map(maintKey).filter(x => x !== k);
    if (el.checked) cur.push(k);
    wz.opt.maintSel = cur;
  },
  wzo(el) {
    const o = wzPg().wz.opt, k = el.dataset.k;
    if (el.type === 'checkbox') o[k] = el.checked;
    else if (k === 'edge') { const v = parseFloat(el.value); if (v > 0) o.edge = v; }
    else o[k] = el.value.trim();
    if (el.type === 'checkbox') wzRender();
  }
});

/* ---------- texts ---------- */
Object.assign(I18N.de, {
  wz_title: 'Plan mit Edgework', wz_btn: 'Plan mit Edgework erstellen',
  wz_sched: 'Wochenplanung', wz_sched_fix: 'Feste Wochentage', wz_sched_flex: 'Feste Abstände',
  wz_sched_fix_hint: 'Jede Einheit hat ihren Wochentag, z. B. Board immer am Montag.',
  wz_sched_flex_hint: 'Nur Reihenfolge und Abstände sind fest. Verschiebst du eine Einheit oder verpasst eine, rücken alle folgenden mit, und du entscheidest, ob du nachholst oder weitermachst.',
  wz_flex_hint: 'Die Tage legen nur Reihenfolge und Abstände fest. Der Zyklus wiederholt sich: Nach dem letzten Tag folgt wieder Tag 1. Mit + und − verlängerst oder verkürzt du ihn, z. B. 8 Tage für 3 Boulder-Sessions mit je einem Ruhetag.',
  wz_cycle: 'Zyklus: {n} Tage', wz_cycle_hint: 'Bei {w} Wochen sind das etwa {n} Durchgänge.', wz_cyc_minus: 'Tag entfernen', wz_cyc_plus: 'Tag hinzufügen',
  wi_manyb: '{n} Boulder-Sessions (inkl. Board): Mit einem ganzen Ruhetag dazwischen passen höchstens 3 in eine Woche. Mit festen Abständen (Schritt 4) kannst du den Zyklus verlängern.',
  wi_bb: '{a} und {b}: zwischen zwei Boulder-Sessions sollte ein ganzer Ruhetag liegen, damit Finger und Haut sich erholen.',
  wi_bbsame: '{a} und {b} am selben Tag: zwei Boulder-Sessions an einem Tag.',
  wz_add_kraft: '+ Kraftübung', wz_add_hang: '+ Hangboard', wz_add_climb: '+ Beschreibung', wz_it_reset: 'Vorschlag wiederherstellen',
  wz_edit_hint: 'Alles hier ist anpassbar: Beschreibungen, Übungen, Sätze und Wiederholungen. Genau das kommt in den Plan.',
  wz_sets: 'Sätze', wz_auto_short: 'Gewicht automatisch',
  wz_intro: 'Beantworte ein paar Fragen. Edgework schlägt dir daraus einen Block mit Einheiten, Übungen und Tests vor. Danach kannst du alles im Plan anpassen.',
  wz_step: 'Schritt {n} von 6 · {name}', wz_s1: 'Block', wz_s2: 'Umfang pro Woche', wz_s3: 'Einheiten', wz_s4: 'Umsetzung', wz_s5: 'Vorschlag', wz_s6: 'Woche verteilen',
  wz_next: 'Weiter', wz_prev: 'Zurück', wz_blk: 'Art des Blocks', wz_weeks_hint: 'empfohlen: {n}', wz_name: 'Name (optional)',
  wbd_base: 'Viel Volumen auf moderatem Niveau, Technik, Ganzkörperkraft. Guter Start in die Saison oder nach einer Pause.',
  wbd_endu: 'Lange Belastungen mit Routen, Circuits und ARC. Verbessert Ausdauer und Erholung zwischen den Zügen.',
  wbd_max: 'Maximale Finger- und Zugkraft durch kurze, sehr harte Belastungen mit langen Pausen.',
  wbd_pe: 'Harte Züge über längere Sequenzen, 4×4 und Intervalle. Typisch vor einer Leistungsphase.',
  wbd_power: 'Dynamische Züge mit maximalem Krafteinsatz, wenig Volumen, volle Pausen.',
  wbd_perf: 'Projekte und Bestleistung: wenig Volumen, volle Erholung, Kraft nur noch erhalten. Die Entlastungswoche am Ende ist das Tapering.',
  wbd_recov: 'Lockeres Klettern, Technik und Ausgleich ohne harte Fingerbelastung. Nach einer Leistungsphase oder zwischen zwei Zyklen.',
  wz_redo: 'Mit Assistent neu planen', wz_redone: 'Block neu geplant.', wz_title_redo: 'Block neu planen',
  wz_per_week: 'Einheiten pro Woche', wz_per_week_hint: 'Vorbelegt mit einer typischen Woche für {blk}. Im nächsten Schritt legst du fest, was jede Einheit genau ist.',
  wcat_boulder: 'Bouldern', wcat_board: 'Board', wcat_hang: 'Hangboard', wcat_rope: 'Seilklettern', wcat_kraft: 'Krafttraining', wcat_anta: 'Antagonisten / Mobility',
  wcath_boulder: 'In der Halle oder am Fels', wcath_board: 'Moonboard, Kilter, Tension …', wcath_hang: 'Fingerkraft gezielt', wcath_rope: 'Routen in Halle oder Fels',
  wcath_kraft: 'Klimmzüge, Rumpf, Ganzkörper', wcath_anta: 'Drückende Muskeln, Schultern, Beweglichkeit',
  wz_sum: '{n} Einheiten pro Woche, davon {f} fingerintensiv',
  wi_many: 'Mehr als 3 fingerintensive Einheiten pro Woche lassen sich kaum mit 48 h Abstand verteilen. Du kannst sie am selben Tag kombinieren (z. B. Hangboard vor dem Klettern), wirst dann aber gewarnt.',
  wz_none: 'Wähle mindestens eine Einheit.', wz_rec: 'empfohlen', wz_fi: 'fingerintensiv', wz_sess_n: 'Einheit {n}',
  wf_blimit: 'Limit-Bouldern', wf_proj: 'Projektieren', wf_bpower: 'Power / Dynamik', wf_bvol: 'Freies Bouldern (Volumen)', wf_b4x4: 'Ausdauer-Bouldern (4×4, Circuits)',
  wf_btech: 'Technik-Bouldern', wf_board: 'Board-Session', wf_hmax: 'Max Hangs', wf_hmin: 'Min Edge', wf_hrep: 'Repeater 7/3', wf_hlong: 'Dauerhänge (Basis)',
  wf_rvol: 'Ausdauer / Volumen (ARC)', wf_rpe: 'Kraftausdauer-Intervalle', wf_rproj: 'Projektieren am Seil', wf_kpull: 'Kraft: Zug-Fokus', wf_kfull: 'Kraft: Ganzkörper',
  wf_kpower: 'Kraft: explosiv', wf_anta: 'Antagonisten & Mobility',
  wfd_blimit: 'Kurze Boulder an deiner Grenze, wenige Versuche, lange Pausen. Baut Maximalkraft beim Klettern auf.',
  wfd_proj: 'Ein bis zwei harte Projekte ausbouldern und durchsteigen. Braucht ausgeruhte Finger.',
  wfd_bpower: 'Dynamische Züge, Sprünge, Weitzüge mit maximalem Krafteinsatz.',
  wfd_bvol: 'Viele Boulder unter deinem Limit, Bewegungsqualität und Volumen.',
  wfd_b4x4: '4×4 oder Circuits: mehrere Boulder am Stück, kurze Pausen, Pump.',
  wfd_btech: 'Leichte Boulder mit gezielten Technik-Drills, schont die Finger.',
  wfd_board: 'Harte, standardisierte Probleme am Systemboard. Sehr fingerintensiv.',
  wfd_hmax: 'Kurze Hänge (7–10 s) mit hoher Zusatzlast. Der Klassiker für Maximalkraft.',
  wfd_hmin: 'Kleinste Leiste, an der du 10 s hältst, ohne Zusatzgewicht.',
  wfd_hrep: '7 s hängen, 3 s Pause, 6 Wiederholungen pro Satz. Kraftausdauer der Finger.',
  wfd_hlong: 'Längere Hänge mit wenig Last. Sanfter Einstieg und Sehnenaufbau.',
  wfd_rvol: 'Viele leichte Routen oder 20–30 min am Stück (ARC). Grundlagenausdauer.',
  wfd_rpe: 'Routen nahe der Onsight-Grenze mit kurzen Pausen oder Doppelte.',
  wfd_rproj: 'Eine Route am Limit ausbouldern und durchsteigen. Braucht ausgeruhte Finger.',
  wfd_kpull: 'Schwere Klimmzüge mit wenigen Wiederholungen, dazu Lock-offs und Rumpf.',
  wfd_kfull: 'Zug, Druck, Beine und Rumpf mit mittleren Wiederholungen.',
  wfd_kpower: 'Explosive Klimmzüge mit wenigen Wiederholungen und vollen Pausen.',
  wfd_anta: 'Drückende Übungen, Unterarmstrecker, Schultern und Beweglichkeit. Beugt Verletzungen vor.',
  wz_exp: 'Trainingserfahrung', wz_beg: 'Einsteiger', wz_mid: 'Fortgeschritten', wz_adv: 'Erfahren', wz_exp_hint: 'Bestimmt die Anzahl der Sätze.',
  wz_dur: 'Zeit pro Einheit', wz_dur_hint: 'Bestimmt die Anzahl der Übungen und die Länge der Klettereinheiten.',
  wz_grip: 'Griff', wz_edge: 'Leiste (mm)', wz_pull: 'Haupt-Zugübung',
  wz_tests: 'Tests in Woche 1', wz_tests_hint: 'Hangboard-Maximum und Kraft-Maximum testen. Daraus berechnet Edgework die Gewichte für die restlichen Wochen.',
  wz_retest: 'Re-Test in der Deload-Woche', wz_retest_hint: 'Zeigt deinen Fortschritt und liefert die Werte für den nächsten Block.',
  wz_auto: 'Gewichte automatisch steigern', wz_auto_hint: 'Pro Woche etwas mehr Last passend zum Blockziel, weniger in der Deload-Woche.',
  wz_avail: 'An welchen Tagen kannst du trainieren?', wz_avail_hint: 'Wird beim automatischen Verteilen beachtet.',
  wi_beg_hang: 'Für Einsteiger (unter etwa 2 Jahren Klettern) sind Max Hangs, Min Edge und Board sehr belastend. Empfohlen sind Repeater oder Dauerhänge mit wenig Last.',
  wcat_campus: 'Campusboard', wcath_campus: 'Explosive Kraft, für Fortgeschrittene',
  wf_cbfeet: 'Campus mit Füßen', wf_cbladder: 'Leitern (1-2-3, 1-3-5)', wf_cbmax: 'Max Reach (1-4, 1-5)', wf_cbdouble: 'Doubles (beidhändig)', wf_cbpe: 'Campus-Kraftausdauer',
  wfd_cbfeet: 'Füße auf dem Kickboard: Weitzüge und Leitern mit weniger Last. Einstieg ins Campusen, Koordination und Zugkraft.',
  wfd_cbladder: 'Ohne Füße Sprosse für Sprosse oder mit Auslassen nach oben. Kontaktkraft und Explosivität.',
  wfd_cbmax: 'Von der untersten Sprosse so weit wie möglich nach oben greifen. Maximale Schnellkraft, wenige Versuche.',
  wfd_cbdouble: 'Beide Hände springen gleichzeitig. Sehr reaktiv und belastend, nur für Erfahrene.',
  wfd_cbpe: 'Leitern auf und ab ohne Absetzen, 20–40 s pro Satz. Kraftausdauer mit Explosivität.',
  wt_cbfeet: 'Aufwärmen 20–30 min, auch ein paar Boulder.\nFüße auf dem Kickboard: einarmige Weitzüge von der untersten Sprosse, je Arm 3 Sätze × 3.\nDann Leitern mit Füßen (1-2-3-4), 4–6 Durchgänge.\n2–3 min Pause. Etwa 20–30 min am Campusboard.',
  wt_cbladder: 'Gründlich aufwärmen, bis nahe ans Limit bouldern.\nLeitern ohne Füße auf großen Sprossen: 1-2-3-4-5, dann mit Auslassen 1-3-5.\n5–8 Sätze, 3 min Pause, abwechselnd mit links und rechts beginnen.\nAufhören, sobald die Züge langsamer werden.',
  wt_cbmax: 'Gründlich aufwärmen, 1–2 lockere Leitern.\nMax Reach: von Sprosse 1 so hoch wie möglich greifen (1-4, 1-5 …), kurz halten, matchen.\n3–5 Versuche pro Hand, 3–5 min Pause.\nNicht nach unten springen, kontrolliert abspringen.',
  wt_cbdouble: 'Gründlich aufwärmen, 2 lockere Leitern.\nDoubles: beide Hände gleichzeitig eine Sprosse höher (1-2-3 …), erst nur aufwärts.\n4–6 Sätze, 3–5 min Pause.\nNur mit gesunden Fingern und Schultern, bei Schmerzen sofort aufhören.',
  wt_cbpe: 'Aufwärmen 20 min, 1–2 lockere Leitern.\nLeitern auf und ab ohne Absetzen, 20–40 s pro Satz (z. B. 1-2-3-4-3-2-1 …).\n4–6 Sätze, 2–3 min Pause.\nSauber greifen: aufhören, wenn du Sprossen verfehlst.',
  wn_campus_first: 'Am selben Tag wie Klettern: Campus direkt nach dem Aufwärmen, solange du frisch bist.',
  wi_beg_campus: 'Campusen ohne Füße ist für Einsteiger zu belastend. Empfohlen erst nach etwa 2 Jahren regelmäßigem Training und ohne Finger- oder Schulterprobleme. Starte mit „Campus mit Füßen“.',
  wz_prop_hint: 'So sieht eine normale Woche aus. Nach dem Erstellen kannst du alles im Plan ändern.',
  wz_tests_info: 'Woche 1: Die erste Hangboard- und die erste Kraft-Einheit werden zum Test.',
  wz_retest_info: 'Letzte Woche (Deload): Re-Test statt Training.',
  wz_prog_info: 'Hangboard-Lasten starten bei {start} % deines Tests und steigen um {inc} Punkte pro Woche.',
  wz_deload_info: 'Deload in der letzten Woche: etwa ein Drittel weniger Sätze und weniger Last.',
  wz_rm: 'Entfernen', wz_pool: 'Noch zu verteilen', wz_pool_hint: 'Tippe eine Einheit an und dann bei einem Tag auf „Hierhin“.',
  wz_pool_done: 'Alle Einheiten sind verteilt. Tippe eine Einheit an, um sie zu verschieben.',
  wz_here: 'Hierhin', wz_auto_dist: 'Automatisch verteilen', wz_reset: 'Zurücksetzen', wz_unavail: 'kein Training',
  wz_move: 'antippen zum Verschieben', wz_moving: 'wähle einen Tag',
  wz_warn_title: 'Achtung, {day}:', wz_ok: 'Trotzdem hierhin', wz_cancel: 'Abbrechen',
  wz_issues: 'Hinweise zur Woche', wz_fine: 'Alle Pausen-Regeln sind eingehalten.',
  wz_create: 'Plan erstellen', wz_create_sure: 'Trotz Hinweisen erstellen?', wz_unplaced: 'Verteile zuerst alle Einheiten.',
  wz_overlap_fix: 'Ändere den Start in Schritt 1.', wz_done: 'Plan erstellt',
  wz_rules: 'Welche Regeln gelten?',
  wz_rules_txt: 'Zwischen zwei Boulder-Sessions (Bouldern jeder Art und Board) liegt mindestens ein ganzer Ruhetag, damit Finger und Haut sich erholen.|Zwei fingerintensive Einheiten (Hangboard, Board, Limit, Projektieren, Power) liegen mindestens 48 h auseinander.|Schweres Zugtraining (Kraft mit Zug-Fokus oder explosiv) ebenfalls mindestens 48 h.|Projektieren und Limit-Bouldern brauchen ausgeruhte Finger: am Tag davor keine Einheit, die die Finger belastet.|Höchstens 3 Trainingstage am Stück und mindestens ein Ruhetag pro Woche. Antagonisten zählen nicht als Training.|Die Woche wiederholt sich: Sonntag und der folgende Montag liegen nebeneinander.|Das sind bewährte Faustregeln aus der Trainingspraxis, keine festen Gesetze. Hör auf deine Finger.',
  wi_ff: '{a} und {b} sind beide fingerintensiv und liegen weniger als 48 h auseinander.',
  wi_ffsame: '{a} und {b} am selben Tag: zwei fingerintensive Einheiten. Wenn du das willst, Hangboard nach dem Aufwärmen zuerst und insgesamt kürzer.',
  wi_pp: '{a} und {b}: schweres Zugtraining braucht etwa 48 h Pause.',
  wi_fresh: '{a} braucht ausgeruhte Finger, am Tag davor liegt {b}.',
  wi_streak: '{n} Trainingstage am Stück. Empfohlen sind höchstens 3.',
  wi_norest: 'Kein Ruhetag in der Woche. Plane mindestens einen, besser zwei ein.',
  wi_avail: '{a} liegt an einem Tag, an dem du laut Schritt 4 nicht trainieren kannst.',
  wz_nextblock: 'Nächsten Block vorschlagen', wz_test_hang: 'Test Hangboard', wz_test_kraft: 'Test Kraft',
  wn_hmax: 'Nach dem Aufwärmen. Hängezeit halten, 3 min Pause zwischen den Sätzen. Last so wählen, dass 2–3 s Reserve bleiben.',
  wn_hmin: 'Kleinste Leiste, an der du 10 s sauber hältst. 3 min Pause zwischen den Sätzen.',
  wn_hrep: '7 s hängen, 3 s Pause, 6 Wiederholungen. 3 min Pause bis zum nächsten Satz.',
  wn_hlong: 'Niedrige Intensität, nie bis zum Versagen. 2 min Pause zwischen den Sätzen.',
  wn_kmain: '2–3 min Pause zwischen den Sätzen, saubere Ausführung.',
  wn_kpower: 'Explosiv nach oben ziehen, langsam ablassen. 3 min Pause.',
  wn_lockoff: '3–5 s pro Position halten (90° und 120°).',
  wn_thang: 'Test: steigere die Zusatzlast in 3 Versuchen bis zu dem Gewicht, das du gerade noch 10 s hältst. Als Test eintragen.',
  wn_tkraft: 'Test: steigere das Gewicht über 3, 2 und 1 Wiederholung bis zum Maximum. Als Test eintragen, daraus wird dein 1RM geschätzt.',
  wn_hang_first: 'Am selben Tag wie Klettern: nach dem Aufwärmen zuerst Hangboard, dann klettern.',
  wn_kraft_after: 'Am selben Tag wie Klettern: Krafttraining danach.',
  wt_blimit: 'Aufwärmen 20–30 min, steigernd bis nahe ans Limit.\n3–5 Boulder an deinem Limit (kurz, 4–8 Züge), je 3–5 Versuche.\n3–4 min Pause zwischen Versuchen. Aufhören, sobald die Qualität sinkt.\nGesamt etwa {min} min.',
  wt_proj: 'Ausgeruht starten. Aufwärmen 20–30 min.\n1–2 Projekte: Züge einzeln auschecken, dann Teilstücke verbinden.\n3–5 min Pause zwischen Versuchen.\nGesamt etwa {min} min.',
  wt_bpower: 'Aufwärmen 20–30 min.\nDynamische Boulder, Weitzüge, Sprünge: 6–10 Probleme mit vollem Krafteinsatz, je 3–5 Versuche.\n3–5 min Pause. Schnelligkeit vor Volumen.\nGesamt etwa {min} min.',
  wt_bvol: 'Lockeres Aufwärmen.\n20–40 Boulder 2–4 Grade unter deinem Limit, Fokus auf saubere Bewegung und Fußarbeit.\nKurze Pausen, kein Ausbouldern.\nGesamt etwa {min} min.',
  wt_b4x4: 'Aufwärmen 20 min.\n4×4: 4 Boulder 3–4 Grade unter Limit direkt hintereinander, dann 3–4 min Pause, 4 Runden.\nAlternativ Circuits mit 20–40 Zügen.\nGesamt etwa {min} min.',
  wt_btech: 'Leichte Boulder mit Drills: leise Füße, Hüfte an die Wand, Fersen- und Zehenhaken, Gegendruck.\nJedes Problem 2–3× wiederholen und flüssiger werden.\nGesamt etwa {min} min.',
  wt_board: 'Aufwärmen 20–30 min, am Board leicht beginnen.\n4–6 Probleme nahe deinem Board-Limit, je höchstens 3–5 Versuche, 3 min Pause.\nSehr fingerintensiv: lieber früh aufhören.\nGesamt etwa {min} min.',
  wt_rvol: 'Viele Routen deutlich unter deinem Limit, ruhig und flüssig.\nOder ARC: 20–30 min am Stück leicht klettern (leichter Pump, nie ausbrennen), 2–3 Runden.\nGesamt etwa {min} min.',
  wt_rpe: 'Aufwärmen mit 2–3 leichten Routen.\n4–6 Routen nahe deiner Onsight-Grenze, Pause etwa so lang wie die Kletterzeit.\nOder Doppelte: 2–3 Routen direkt hintereinander, 3–4 Runden.\nGesamt etwa {min} min.',
  wt_rproj: 'Ausgeruht starten. Aufwärmen mit 2–3 Routen.\nProjekt ausbouldern, Schlüsselstellen üben, dann 2–3 Durchstiegsversuche mit 20–30 min Pause.\nGesamt etwa {min} min.',
  wt_mob: 'Mobility 10–15 min: Hüfte (Frosch, tiefer Ausfallschritt), Schultern, Unterarme dehnen.'
});
Object.assign(I18N.en, {
  wz_title: 'Plan with Edgework', wz_btn: 'Create a plan with Edgework',
  wz_sched: 'Weekly planning', wz_sched_fix: 'Fixed weekdays', wz_sched_flex: 'Fixed gaps',
  wz_sched_fix_hint: 'Each session has its weekday, e.g. board always on Monday.',
  wz_sched_flex_hint: 'Only order and gaps are fixed. If you move or miss a session, all following ones move along and you decide whether to catch up or go on.',
  wz_flex_hint: 'The days only set order and gaps. The cycle repeats: day 1 follows the last day. Use + and − to make it longer or shorter, e.g. 8 days for 3 bouldering sessions with a rest day after each.',
  wz_cycle: 'Cycle: {n} days', wz_cycle_hint: 'With {w} weeks that is about {n} rounds.', wz_cyc_minus: 'Remove a day', wz_cyc_plus: 'Add a day',
  wi_manyb: '{n} bouldering sessions (incl. board): with a full rest day between them at most 3 fit into a week. With fixed gaps (step 4) you can make the cycle longer.',
  wi_bb: '{a} and {b}: leave a full rest day between two bouldering sessions so fingers and skin can recover.',
  wi_bbsame: '{a} and {b} on the same day: two bouldering sessions in one day.',
  wz_add_kraft: '+ Strength exercise', wz_add_hang: '+ Hangboard', wz_add_climb: '+ Description', wz_it_reset: 'Restore proposal',
  wz_edit_hint: 'Everything here can be changed: descriptions, exercises, sets and reps. Exactly this goes into the plan.',
  wz_sets: 'Sets', wz_auto_short: 'automatic weight',
  wz_intro: 'Answer a few questions. Edgework then suggests a block with sessions, exercises and tests. You can change everything in the plan afterwards.',
  wz_step: 'Step {n} of 6 · {name}', wz_s1: 'Block', wz_s2: 'Weekly volume', wz_s3: 'Sessions', wz_s4: 'Details', wz_s5: 'Proposal', wz_s6: 'Arrange the week',
  wz_next: 'Next', wz_prev: 'Back', wz_blk: 'Type of block', wz_weeks_hint: 'recommended: {n}', wz_name: 'Name (optional)',
  wbd_base: 'Lots of volume at moderate level, technique, full-body strength. A good start to the season or after a break.',
  wbd_endu: 'Long efforts with routes, circuits and ARC. Improves endurance and recovery between moves.',
  wbd_max: 'Maximum finger and pulling strength through short, very hard efforts with long rests.',
  wbd_pe: 'Hard moves over longer sequences, 4×4 and intervals. Typical before a performance phase.',
  wbd_power: 'Dynamic moves with maximum effort, little volume, full rests.',
  wbd_perf: 'Projects and peak performance: little volume, full recovery, strength only maintained. The deload week at the end is the taper.',
  wbd_recov: 'Easy climbing, technique and balance without hard finger load. After a performance phase or between two cycles.',
  wz_redo: 'Re-plan with assistant', wz_redone: 'Block re-planned.', wz_title_redo: 'Re-plan block',
  wz_per_week: 'Sessions per week', wz_per_week_hint: 'Prefilled with a typical week for {blk}. In the next step you decide what each session is.',
  wcat_boulder: 'Bouldering', wcat_board: 'Board', wcat_hang: 'Hangboard', wcat_rope: 'Rope climbing', wcat_kraft: 'Strength training', wcat_anta: 'Antagonists / mobility',
  wcath_boulder: 'Indoors or on rock', wcath_board: 'Moonboard, Kilter, Tension …', wcath_hang: 'Targeted finger strength', wcath_rope: 'Routes indoors or on rock',
  wcath_kraft: 'Pull-ups, core, full body', wcath_anta: 'Pushing muscles, shoulders, mobility',
  wz_sum: '{n} sessions per week, {f} of them finger-intensive',
  wi_many: 'More than 3 finger-intensive sessions a week can hardly be spaced 48 h apart. You can combine them on one day (e.g. hangboard before climbing) but will be warned.',
  wz_none: 'Choose at least one session.', wz_rec: 'recommended', wz_fi: 'finger-intensive', wz_sess_n: 'Session {n}',
  wf_blimit: 'Limit bouldering', wf_proj: 'Projecting', wf_bpower: 'Power / dynamic', wf_bvol: 'Free bouldering (volume)', wf_b4x4: 'Endurance bouldering (4×4, circuits)',
  wf_btech: 'Technique bouldering', wf_board: 'Board session', wf_hmax: 'Max hangs', wf_hmin: 'Min edge', wf_hrep: 'Repeaters 7/3', wf_hlong: 'Long hangs (base)',
  wf_rvol: 'Endurance / volume (ARC)', wf_rpe: 'Power endurance intervals', wf_rproj: 'Rope projecting', wf_kpull: 'Strength: pulling', wf_kfull: 'Strength: full body',
  wf_kpower: 'Strength: explosive', wf_anta: 'Antagonists & mobility',
  wfd_blimit: 'Short boulders at your limit, few attempts, long rests. Builds max strength on the wall.',
  wfd_proj: 'Work and send one or two hard projects. Needs rested fingers.',
  wfd_bpower: 'Dynamic moves, jumps and long reaches with maximum effort.',
  wfd_bvol: 'Lots of boulders below your limit: movement quality and volume.',
  wfd_b4x4: '4×4 or circuits: several boulders in a row, short rests, pump.',
  wfd_btech: 'Easy boulders with targeted technique drills, easy on the fingers.',
  wfd_board: 'Hard, standardised problems on a system board. Very finger-intensive.',
  wfd_hmax: 'Short hangs (7–10 s) with heavy added weight. The classic for max strength.',
  wfd_hmin: 'Smallest edge you can hold for 10 s, no added weight.',
  wfd_hrep: 'Hang 7 s, rest 3 s, 6 reps per set. Finger power endurance.',
  wfd_hlong: 'Longer hangs with little load. A gentle start that builds tendons.',
  wfd_rvol: 'Lots of easy routes or 20–30 min non-stop (ARC). Aerobic base.',
  wfd_rpe: 'Routes near your onsight limit with short rests, or doubles.',
  wfd_rproj: 'Work and send a route at your limit. Needs rested fingers.',
  wfd_kpull: 'Heavy pull-ups with few reps, plus lock-offs and core.',
  wfd_kfull: 'Pull, push, legs and core with moderate reps.',
  wfd_kpower: 'Explosive pull-ups with few reps and full rests.',
  wfd_anta: 'Pushing exercises, wrist extensors, shoulders and mobility. Helps prevent injuries.',
  wz_exp: 'Training experience', wz_beg: 'Beginner', wz_mid: 'Intermediate', wz_adv: 'Advanced', wz_exp_hint: 'Sets the number of sets.',
  wz_dur: 'Time per session', wz_dur_hint: 'Sets the number of exercises and the length of climbing sessions.',
  wz_grip: 'Grip', wz_edge: 'Edge (mm)', wz_pull: 'Main pulling exercise',
  wz_tests: 'Tests in week 1', wz_tests_hint: 'Test your hangboard max and strength max. Edgework uses them to work out the weights for the other weeks.',
  wz_retest: 'Re-test in the deload week', wz_retest_hint: 'Shows your progress and gives the values for the next block.',
  wz_auto: 'Increase weights automatically', wz_auto_hint: 'A little more load each week to suit the block goal, less in the deload week.',
  wz_avail: 'On which days can you train?', wz_avail_hint: 'Used when arranging the week automatically.',
  wi_beg_hang: 'For beginners (less than about 2 years of climbing) max hangs, min edge and board sessions are very demanding. Repeaters or long hangs with little load are recommended.',
  wcat_campus: 'Campus board', wcath_campus: 'Explosive strength, for advanced climbers',
  wf_cbfeet: 'Feet-on campus', wf_cbladder: 'Ladders (1-2-3, 1-3-5)', wf_cbmax: 'Max reach (1-4, 1-5)', wf_cbdouble: 'Doubles (both hands)', wf_cbpe: 'Campus power endurance',
  wfd_cbfeet: 'Feet on the kickboard: long moves and ladders with less load. The way into campusing, coordination and pulling power.',
  wfd_cbladder: 'Feet off, rung by rung or skipping rungs on the way up. Contact strength and explosiveness.',
  wfd_cbmax: 'From the lowest rung reach as high as you can. Maximum power, few attempts.',
  wfd_cbdouble: 'Both hands jump at once. Very reactive and demanding, for experienced climbers only.',
  wfd_cbpe: 'Ladders up and down without stopping, 20–40 s per set. Power endurance with explosiveness.',
  wt_cbfeet: 'Warm up 20–30 min, including a few boulders.\nFeet on the kickboard: one-arm long moves from the lowest rung, 3 sets × 3 per arm.\nThen feet-on ladders (1-2-3-4), 4–6 rounds.\n2–3 min rest. About 20–30 min on the campus board.',
  wt_cbladder: 'Warm up thoroughly, bouldering close to your limit.\nFeet-off ladders on large rungs: 1-2-3-4-5, then skipping 1-3-5.\n5–8 sets, 3 min rest, alternate the starting hand.\nStop as soon as the moves slow down.',
  wt_cbmax: 'Warm up thoroughly, 1–2 easy ladders.\nMax reach: from rung 1 reach as high as you can (1-4, 1-5 …), hold briefly, match.\n3–5 attempts per hand, 3–5 min rest.\nDo not jump down, drop off under control.',
  wt_cbdouble: 'Warm up thoroughly, 2 easy ladders.\nDoubles: both hands one rung higher at once (1-2-3 …), upwards only at first.\n4–6 sets, 3–5 min rest.\nOnly with healthy fingers and shoulders, stop at once if anything hurts.',
  wt_cbpe: 'Warm up 20 min, 1–2 easy ladders.\nLadders up and down without stopping, 20–40 s per set (e.g. 1-2-3-4-3-2-1 …).\n4–6 sets, 2–3 min rest.\nGrip cleanly: stop when you start missing rungs.',
  wn_campus_first: 'On the same day as climbing: campus right after the warm-up, while you are fresh.',
  wi_beg_campus: 'Feet-off campusing is too demanding for beginners. It is recommended only after about 2 years of regular training and without finger or shoulder problems. Start with feet-on campus.',
  wz_prop_hint: 'This is what a normal week looks like. After creating it you can change everything in the plan.',
  wz_tests_info: 'Week 1: the first hangboard and the first strength session become tests.',
  wz_retest_info: 'Last week (deload): re-test instead of training.',
  wz_prog_info: 'Hangboard loads start at {start} % of your test and rise by {inc} points per week.',
  wz_deload_info: 'Deload in the last week: about a third fewer sets and less load.',
  wz_rm: 'Remove', wz_pool: 'Still to place', wz_pool_hint: 'Tap a session, then “Here” on a day.',
  wz_pool_done: 'All sessions are placed. Tap a session to move it.',
  wz_here: 'Here', wz_auto_dist: 'Arrange automatically', wz_reset: 'Reset', wz_unavail: 'no training',
  wz_move: 'tap to move', wz_moving: 'pick a day',
  wz_warn_title: 'Careful, {day}:', wz_ok: 'Place it anyway', wz_cancel: 'Cancel',
  wz_issues: 'Notes on this week', wz_fine: 'All rest rules are met.',
  wz_create: 'Create plan', wz_create_sure: 'Create despite the notes?', wz_unplaced: 'Place all sessions first.',
  wz_overlap_fix: 'Change the start in step 1.', wz_done: 'Plan created',
  wz_rules: 'Which rules apply?',
  wz_rules_txt: 'At least one full rest day between two bouldering sessions (any bouldering and board) so fingers and skin can recover.|Two finger-intensive sessions (hangboard, board, limit, projecting, power) are at least 48 h apart.|Heavy pulling (strength with pulling focus or explosive) also at least 48 h apart.|Projecting and limit bouldering need rested fingers: no finger-loading session the day before.|At most 3 training days in a row and at least one rest day per week. Antagonists do not count as training.|The week repeats: Sunday and the following Monday are neighbours.|These are proven rules of thumb from training practice, not fixed laws. Listen to your fingers.',
  wi_ff: '{a} and {b} are both finger-intensive and less than 48 h apart.',
  wi_ffsame: '{a} and {b} on the same day: two finger-intensive sessions. If you want that, do the hangboard first after warming up and keep it shorter.',
  wi_pp: '{a} and {b}: heavy pulling needs about 48 h of rest.',
  wi_fresh: '{a} needs rested fingers, but {b} is the day before.',
  wi_streak: '{n} training days in a row. At most 3 are recommended.',
  wi_norest: 'No rest day in the week. Plan at least one, better two.',
  wi_avail: '{a} is on a day you said in step 4 you cannot train.',
  wz_nextblock: 'Suggest next block', wz_test_hang: 'Hangboard test', wz_test_kraft: 'Strength test',
  wn_hmax: 'After warming up. Hold for the hang time, 3 min rest between sets. Choose a load that leaves 2–3 s in reserve.',
  wn_hmin: 'Smallest edge you can hold cleanly for 10 s. 3 min rest between sets.',
  wn_hrep: 'Hang 7 s, rest 3 s, 6 reps. 3 min rest before the next set.',
  wn_hlong: 'Low intensity, never to failure. 2 min rest between sets.',
  wn_kmain: '2–3 min rest between sets, clean form.',
  wn_kpower: 'Pull up explosively, lower slowly. 3 min rest.',
  wn_lockoff: 'Hold 3–5 s per position (90° and 120°).',
  wn_thang: 'Test: raise the added weight over 3 attempts to the load you can just hold for 10 s. Log it as a test.',
  wn_tkraft: 'Test: raise the weight over 3, 2 and 1 reps to your maximum. Log it as a test; your 1RM is estimated from it.',
  wn_hang_first: 'Same day as climbing: hangboard first after warming up, then climb.',
  wn_kraft_after: 'Same day as climbing: strength training afterwards.',
  wt_blimit: 'Warm up 20–30 min, building up close to your limit.\n3–5 boulders at your limit (short, 4–8 moves), 3–5 attempts each.\n3–4 min rest between attempts. Stop when quality drops.\nAbout {min} min in total.',
  wt_proj: 'Start rested. Warm up 20–30 min.\n1–2 projects: work single moves, then link sections.\n3–5 min rest between attempts.\nAbout {min} min in total.',
  wt_bpower: 'Warm up 20–30 min.\nDynamic boulders, long moves, jumps: 6–10 problems with full effort, 3–5 attempts each.\n3–5 min rest. Speed over volume.\nAbout {min} min in total.',
  wt_bvol: 'Easy warm-up.\n20–40 boulders 2–4 grades below your limit, focus on clean movement and footwork.\nShort rests, no projecting.\nAbout {min} min in total.',
  wt_b4x4: 'Warm up 20 min.\n4×4: 4 boulders 3–4 grades below your limit back to back, then 3–4 min rest, 4 rounds.\nOr circuits of 20–40 moves.\nAbout {min} min in total.',
  wt_btech: 'Easy boulders with drills: quiet feet, hips to the wall, heel and toe hooks, opposition.\nRepeat each problem 2–3 times and get smoother.\nAbout {min} min in total.',
  wt_board: 'Warm up 20–30 min, start easy on the board.\n4–6 problems near your board limit, at most 3–5 attempts each, 3 min rest.\nVery finger-intensive: better stop early.\nAbout {min} min in total.',
  wt_rvol: 'Lots of routes well below your limit, calm and smooth.\nOr ARC: 20–30 min of easy non-stop climbing (light pump, never burn out), 2–3 rounds.\nAbout {min} min in total.',
  wt_rpe: 'Warm up with 2–3 easy routes.\n4–6 routes near your onsight limit, rest about as long as the climb.\nOr doubles: 2–3 routes back to back, 3–4 rounds.\nAbout {min} min in total.',
  wt_rproj: 'Start rested. Warm up with 2–3 routes.\nWork the project and its cruxes, then 2–3 redpoint attempts with 20–30 min rest.\nAbout {min} min in total.',
  wt_mob: 'Mobility 10–15 min: hips (frog, deep lunge), shoulders, forearm stretches.'
});

/* More default sessions: coordination/flash bouldering, board power endurance, onsight on routes, core. */
Object.assign(I18N.de, {
  wf_bcomp: 'Koordination & Flash', wf_boardpe: 'Board-Kraftausdauer (4×4)', wf_rons: 'Onsight-Training', wf_kcore: 'Rumpf (Core)',
  wfd_bcomp: 'Dynamische und koordinative Boulder, Flash-Versuche mit Zeitlimit wie im Wettkampf. Fordert Körperspannung mehr als die Finger.',
  wfd_boardpe: '4×4 oder Circuits am Systemboard, 3–4 Grade unter deinem Board-Limit. Kraftausdauer auf steilem Gelände.',
  wfd_rons: 'Neue Routen nahe deiner Onsight-Grenze, Routenlesen und Taktik: Ruhepositionen, Clippen, ruhig weiterklettern.',
  wfd_kcore: 'Hanging Leg Raises, Front-Lever-Progressionen und Stütz. Rumpftraining verbessert kletterspezifische Tests.',
  wt_bcomp: 'Aufwärmen 20–30 min inklusive dynamischer Züge.\n6–8 Boulder mit Koordination, Sprüngen oder Parkour-Zügen: je 4 min Zeit, erster Versuch zählt als Flash.\nDanach jeden Boulder bis zu 3 Versuche, 3 min Pause.\nGesamt etwa {min} min.',
  wt_boardpe: 'Aufwärmen 20 min, am Board leicht einsteigen.\n4×4: 4 Probleme 3–4 Grade unter deinem Board-Limit direkt hintereinander, 4 min Pause, 4 Runden.\nAlternativ: jede Minute ein Problem (EMOM), 10–15 min.\nGesamt etwa {min} min.',
  wt_rons: 'Aufwärmen mit 2–3 leichten Routen.\n3–5 neue Routen nahe deiner Onsight-Grenze: vom Boden lesen, Ruhepunkte planen, durchsteigen ohne abzulassen.\nPause etwa 10 min zwischen den Routen.\nGesamt etwa {min} min.',
  wn_core_hlr: 'Kontrolliert, Beine bis an die Stange oder über die Hüfte.', wn_core_fl: 'Halten 5–10 s, als Tuck- oder Ein-Bein-Variante, wenn der volle Front Lever nicht geht.',
  wn_core_plank: '30–60 s halten, auch seitlich.', wx_plank: 'Unterarmstütz', own_gone: 'Gelöschte eigene Einheit'
});
Object.assign(I18N.en, {
  wf_bcomp: 'Coordination & flash', wf_boardpe: 'Board power endurance (4×4)', wf_rons: 'Onsight training', wf_kcore: 'Core',
  wfd_bcomp: 'Dynamic and coordination boulders, flash attempts with a time limit as in competitions. Demands body tension more than fingers.',
  wfd_boardpe: '4×4 or circuits on a system board, 3–4 grades below your board limit. Power endurance on steep terrain.',
  wfd_rons: 'New routes close to your onsight limit, route reading and tactics: rests, clipping, climbing on calmly.',
  wfd_kcore: 'Hanging leg raises, front lever progressions and planks. Core training improves climbing-specific tests.',
  wt_bcomp: 'Warm up 20–30 min including dynamic moves.\n6–8 boulders with coordination, jumps or parkour moves: 4 min each, the first try counts as flash.\nThen up to 3 attempts per boulder, 3 min rest.\nAbout {min} min in total.',
  wt_boardpe: 'Warm up 20 min, start easy on the board.\n4×4: 4 problems 3–4 grades below your board limit back to back, 4 min rest, 4 rounds.\nOr: one problem every minute (EMOM), 10–15 min.\nAbout {min} min in total.',
  wt_rons: 'Warm up with 2–3 easy routes.\n3–5 new routes close to your onsight limit: read from the ground, plan rests, climb without lowering.\nAbout 10 min rest between routes.\nAbout {min} min in total.',
  wn_core_hlr: 'Controlled, legs to the bar or above the hips.', wn_core_fl: 'Hold 5–10 s, tuck or one-leg variant if the full front lever does not work yet.',
  wn_core_plank: 'Hold 30–60 s, also on the side.', wx_plank: 'Plank', own_gone: 'Deleted own session'
});
