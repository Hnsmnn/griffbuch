'use strict';
/* Coaching around the plan:
   - feedback after a planned session (effort in four steps, finger pain) → the automatic progression moves by whole
     steps, warnings for "too hard" on a progressing session or hard + finger pain, and a weekly finger load;
   - maintenance: the key session of the last one or two blocks as an optional session once a week, on no fixed day;
   - block review at the end: adherence, feedback, tests, grades, and proposed changes for the next block that can be
     applied, changed again or undone.
   Everything here can be switched off (feedback in the settings, maintenance in the assistant or per block). */

/* ---------- feedback ---------- */
/* rpe 1 easy (RPE ≤ 6), 2 fitting (7–8), 3 hard (9), 4 too hard (10 or not managed). */
const rpeToFb = r => (r ? (r <= 6 ? 1 : r <= 8 ? 2 : r <= 9 ? 3 : 4) : null);
/* Finger load weight per session type (2 high, 1 medium, 0 low). */
const FB_FL = { hang: 2, board: 2, campus: 2, blimit: 2, proj: 2, bpower: 2, rproj: 2, cmax: 2, bcomp: 1, bvol: 1, b4x4: 1, rpe: 1, rons: 1, cfree: 1, cend: 1, test: 2 };
const fbFl = type => FB_FL[type] ?? (P.own.find(o => o.type === type) || {}).fl ?? 0;
const fbDelta = f => (f.pain ? -2 : f.rpe === 1 ? 1 : f.rpe === 4 ? -1 : 0);

/* Steps the automatic progression of item `it` moves in week w: from feedback on the sessions that hold the item in
   earlier weeks, and −1 per earlier week in which such a session was not ticked (fixed weekdays only, and only once
   this block is being ticked at all, so people who never tick keep the plain progression). */
function fbAdj(it, b, w) {
  if (!S.fb || isTplW(w) || !b) return { steps: 0 };
  let steps = 0;
  P.fb.forEach(f => { if (f.b === b.id && f.w < w && (f.iids || []).includes(it.id)) steps += fbDelta(f); });
  if (!isFlex(b)) {
    const sids = new Set([b.sessions, b.sessionsB || [], ...Object.values(b.overrides || {})].flat().map(s => s.id));
    if (P.done.some(d => sids.has(d.sid))) {
      const today = todayStr();
      for (let v = 0; v < w; v++) {
        if (isDeload(b, v) || addDays(b.start, (v + 1) * 7) > today) continue;
        const s = weekSessions(b, v).find(x => x.items.some(i => i.id === it.id));
        if (s && !isDone(sessDate(b, v, s), s.id)) steps -= 1;
      }
    }
  }
  return { steps: Math.max(-4, Math.min(3, steps)) };
}
const fbProg = s => s.items.some(isAuto) || ['campus', 'hang'].includes(s.type);
function fbWarnKey(f) {
  if (f.pain && f.rpe >= 3) return typeFam(f.type) === 'climb' ? 'fb_w_climb' : 'fb_w_pain';
  if (f.rpe === 4 && f.prog) return 'fb_w_prog';
  return null;
}
/* Asks after a planned session was ticked or logged. rpe (1–10) from the logbook prefills the answer. */
function fbAsk(b, w, s, date, rpe) {
  if (!S.fb || !b || !s || !countable(s) || typeFam(s.type) === 'test') return;
  if (P.fb.some(f => f.b === b.id && f.sid === s.id && f.date === date)) return;
  let val = rpeToFb(rpe), pain = false;
  const dlg = document.createElement('div');
  dlg.className = 'modal'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'fb-t');
  const body = () => `<h2 id="fb-t">${esc(t('fb_t', { s: sessLabel(s) }))}</h2>
    <div class="fb-rpe">${[1, 2, 3, 4].map(v => `<button type="button" class="btn ghost fx-opt" data-fbr="${v}" aria-pressed="${val === v}"><b>${esc(t('fb_r' + v))}</b><span>${esc(t('fb_rh' + v))}</span></button>`).join('')}</div>
    <label class="check"><input type="checkbox" class="fb-pain"${pain ? ' checked' : ''}><span><b>${esc(t('fb_pain'))}</b><span class="hint">${esc(t('fb_pain_h'))}</span></span></label>
    <div class="row"><button type="button" class="btn" data-fb="save"${val ? '' : ' disabled'}>${esc(t('fb_save'))}</button><button type="button" class="btn ghost" data-fb="skip">${esc(t('fb_skip'))}</button></div>
    ${hintP(t('fb_off_hint'))}`;
  dlg.innerHTML = `<div class="modal-box">${body()}</div>`;
  const close = save => {
    dlg.remove(); document.removeEventListener('keydown', key);
    if (!save) return;
    const f = { id: newId('f'), date, b: b.id, w: isTplW(w) ? 0 : w, sid: s.id, iids: s.items.map(i => i.id), type: s.type, name: sessLabel(s), rpe: val, pain, prog: fbProg(s) };
    P.fb.push(f); savePlan();
    const k = fbWarnKey(f);
    toast(k ? t(k, { s: f.name, date: dayDate(date) }) : t('fb_saved'));
    render();
  };
  const key = e => { if (e.key === 'Escape') close(false); };
  dlg.addEventListener('click', e => {
    const r = e.target.closest('[data-fbr]'), x = e.target.closest('[data-fb]');
    if (r) { val = Number(r.dataset.fbr); pain = dlg.querySelector('.fb-pain').checked; dlg.querySelector('.modal-box').innerHTML = body(); }
    else if (x) close(x.dataset.fb === 'save' && !!val);
    else if (e.target === dlg) close(false);
  });
  dlg.addEventListener('change', e => { if (e.target.classList.contains('fb-pain')) pain = e.target.checked; });
  document.addEventListener('keydown', key);
  document.body.appendChild(dlg);
}
/* A hint for sessions without numbers to adjust (campus board, hangboard without automatic progression). */
function fbHint(b, s) {
  if (!S.fb || !b || !s) return '';
  const plain = s.type === 'campus' || s.items.some(i => i.kind === 'hang' && !isAuto(i) && !i.etest);
  if (!plain) return '';
  const f = P.fb.filter(x => x.b === b.id && (x.sid === s.id || (s.type === 'campus' && x.type === 'campus'))).sort((a, c) => (a.date < c.date ? 1 : -1))[0];
  if (!f) return '';
  const k = f.pain ? 'fb_h_pain' : f.rpe === 4 ? 'fb_h_max' : f.rpe === 3 ? 'fb_h_hard' : f.rpe === 1 ? 'fb_h_easy' : '';
  return k ? `<div class="banner${f.pain || f.rpe === 4 ? ' warn' : ''}">${esc(t(k, { date: dayDate(f.date) }))}</div>` : '';
}
/* Finger load: per session weight × effort (1–4), summed over 7 days. */
const fbLoad = (from, to) => P.fb.filter(f => f.date >= from && f.date < to).reduce((a, f) => a + fbFl(f.type) * f.rpe, 0);
function fbLoadNow() {
  const end = addDays(todayStr(), 1), cur = fbLoad(addDays(end, -7), end);
  const prev = [1, 2, 3, 4].map(i => fbLoad(addDays(end, -7 * (i + 1)), addDays(end, -7 * i)));
  const avgP = prev.reduce((a, x) => a + x, 0) / 4;
  return { cur, avg: avgP, spike: prev.filter(x => x > 0).length >= 3 && avgP > 0 && cur > avgP * 1.3 };
}
function fbWarnings() {
  if (!S.fb) return [];
  const from = addDays(todayStr(), -7), out = [];
  P.fb.filter(f => f.date >= from && !f.ack).forEach(f => { const k = fbWarnKey(f); if (k) out.push({ id: f.id, text: t(k, { s: f.name || typeName(f.type), date: dayDate(f.date) }) }); });
  const L = fbLoadNow();
  if (L.spike && P.fbLoadAck !== mondayOf(todayStr())) out.push({ id: 'load', text: t('fb_w_load', { p: fmt((L.cur / L.avg - 1) * 100, 0) }) });
  return out;
}
const fbWarnHTML = () => fbWarnings().map(x => `<div class="banner warn"><span>${esc(x.text)}</span><div class="row"><button type="button" class="btn ghost small" data-act="fback" data-id="${x.id}">${esc(t('fb_ack'))}</button></div></div>`).join('');
function fbLoadLineHTML() {
  if (!S.fb || !P.fb.length) return '';
  const L = fbLoadNow();
  return `<div class="banner${L.spike ? ' warn' : ''}"><span class="lbl">${esc(t('fb_load'))}</span><span>${esc(t('fb_load_v', { cur: fmt(L.cur, 0), avg: fmt(L.avg, 0) }))}</span>${hintP(t('fb_load_h'))}</div>`;
}

/* ---------- maintenance ---------- */
/* Key sessions per block type, most important first (by assistant focus; matched through the session type). */
const KEY_F = {
  base: ['bvol', 'rvol', 'b4x4', 'hlong'], endu: ['rvol', 'b4x4', 'rpe', 'hrep'],
  max: ['hmax', 'blimit', 'board', 'cbmax', 'kpull'], power: ['bpower', 'board', 'cbladder', 'cbmax', 'bcomp', 'kpower'],
  pe: ['b4x4', 'rpe', 'boardpe', 'hrep', 'cbpe'], perf: ['blimit', 'hmax', 'rproj'], recov: []
};
function keySess(b) {
  if (!b) return null;
  for (const f of KEY_F[b.goal] || []) {
    const F = WZ_F[f]; if (!F) continue;
    const s = b.sessions.find(x => x.type === F.type && (F.type !== 'hang' || !b.gen || x.name === wzFName(f)))
      || (F.type === 'hang' ? b.sessions.find(x => x.type === 'hang') : null);
    if (s) return s;
  }
  return null;
}
/* The blocks right before `start` (each ended at most 3 weeks before the next one), newest first, at most two. */
function maintPrevBlocks(start, exceptId) {
  const out = []; let cur = start;
  for (let i = 0; i < 2; i++) {
    const prev = P.blocks.filter(p => p.id !== exceptId && p.start < cur && blockEnd(p) <= addDays(cur, 7) && blockEnd(p) >= addDays(cur, -21))
      .sort((a, c) => (a.start < c.start ? 1 : -1))[0];
    if (!prev) break;
    out.push(prev); cur = prev.start;
  }
  return out;
}
const maintKey = o => o.b + ':' + o.sid;
/* Proposed by default: the key session of each of the last two blocks. */
function maintOpts(start, exceptId) {
  const out = [];
  maintPrevBlocks(start, exceptId).forEach(prev => { const s = keySess(prev); if (s && !out.some(o => o.type === s.type)) out.push({ b: prev.id, sid: s.id, type: s.type }); });
  return out;
}
/* Everything that can be chosen: every training session of those blocks. */
function maintCands(start, exceptId) {
  const out = [];
  maintPrevBlocks(start, exceptId).forEach(prev => prev.sessions.forEach(s => {
    if (!countable(s) || ['test', 'rest'].includes(typeFam(s.type))) return;
    if (out.some(o => o.b === prev.id && o.name === sessLabel(s))) return;
    out.push({ b: prev.id, sid: s.id, type: s.type, name: sessLabel(s), from: prev.name });
  }));
  return out;
}
/* The session to do, as planned in the last regular week of its block, without automatic progression. */
function maintSess(o) {
  const prev = findBlock(o.b), s = prev && prev.sessions.find(x => x.id === o.sid);
  if (!s) return null;
  const lastW = Math.max(0, prev.weeks - 1 - (prev.deload && prev.weeks > 1 ? 1 : 0));
  const items = s.items.map(it => { const x = clone(plannedItem(it, prev, lastW).it); delete x.auto; return x; });
  return { id: 'm_' + o.b + '_' + o.sid, type: s.type, name: sessLabel(s), note: s.note || '', items, from: prev.name };
}
const maintLog = b => (b.maint.log = b.maint.log || []);
const maintOn = b => !!(b && b.maint && b.maint.on !== false);
/* Today lies inside the block, so the session can be ticked. */
const maintNow = b => { const d = todayStr(); return d >= b.start && d < blockStop(b); };
/* Always visible while the block is planned: a reminder, how often and when is up to you. */
function maintCardHTML(b, compact) {
  if (!maintOn(b)) return '';
  const today = todayStr(), now = maintNow(b), edit = !compact && state.mtEdit === b.id;
  if (compact && (!now || !b.maint.opts.length)) return '';
  const rows = b.maint.opts.map((o, i) => {
    const m = maintSess(o); if (!m) return '';
    const L = maintLog(b).filter(x => x.o === maintKey(o)), last = L[L.length - 1], doneToday = !!last && last.date === today;
    const open = state.mtOpen === b.id + ':' + i;
    const detail = open ? `<div class="items">${m.items.map(it => { const x = itemSummary(it); return `<div class="item"><span><span class="st">${esc(x.t)}</span><span class="sd">${esc(x.d)}</span></span><span></span></div>`; }).join('')}</div>${m.note ? hintP(m.note) : ''}` : '';
    const stat = L.length ? t('mt_stat', { n: L.length, date: dayDate(last.date) }) + (doneToday ? ' · ' + t('mt_done_' + last.how) : '') : t('mt_never');
    return `<div class="sess${doneToday ? ' isdone' : ''}"><span class="bar8" style="background:${TYPE_COLOR[typeFam(m.type)]}"></span>
      <button type="button" class="open" data-act="mtview" data-b="${b.id}" data-o="${i}"><span class="st">${esc(m.name)}</span><span class="sd">${esc(t('mt_from', { b: m.from }))} · ${esc(stat)}</span></button>
      ${now ? `<button type="button" class="chk" data-act="mtdo" data-b="${b.id}" data-o="${i}" aria-pressed="${doneToday}" aria-label="${esc(t('se_done'))}">✓</button>` : '<span></span>'}</div>${detail}`;
  }).join('');
  const sel = new Set(b.maint.opts.map(maintKey));
  const picker = edit ? `<div class="f">${hintP(t('mt_pick_hint'))}${maintCands(b.start, b.id).map(c => `<label class="check"><input type="checkbox" data-chg="mtsel" data-b="${b.id}" data-k="${esc(maintKey(c))}"${sel.has(maintKey(c)) ? ' checked' : ''}><span><b>${esc(c.name)}</b><span class="hint">${esc(t('mt_from', { b: c.from }))}</span></span></label>`).join('') || hintP(t('mt_nocands'))}</div>` : '';
  if (!rows && !edit && compact) return '';
  return `<div class="${compact ? '' : 'card'}"><div class="row" style="justify-content:space-between"><span class="lbl">${esc(t('mt_title'))}</span>
    ${compact ? '' : `<span class="row"><button type="button" class="btn ghost small" data-act="mtedit" data-b="${b.id}" aria-pressed="${edit}">${esc(t(edit ? 'mt_editdone' : 'mt_edit'))}</button><button type="button" class="btn ghost small" data-act="mtoff" data-b="${b.id}">${esc(t('mt_off'))}</button></span>`}</div>
    ${compact ? '' : hintP(t('mt_hint'))}${rows || (edit ? '' : hintP(t('mt_none')))}${picker}</div>`;
}
/* Doing the maintenance session today: instead of today's session, in addition, or everything moves back a day. */
function maintAsk(b, i) {
  const o = b.maint.opts[i], m = maintSess(o); if (!m) return;
  const today = todayStr(), flex = isFlex(b), w = Math.max(0, weekOf(b, today));
  let todays = [];
  if (flex) { const F = b.flex; if (F.next < flexTotal(b) && flexDue(b) <= today) { const a = flexAt(b, F.next); if (a) todays = [a]; } }
  else { todays = weekSessions(b, w).filter(s => countable(s) && s.day === dayIdx(today) && !isDone(today, s.id)).map(s => ({ w, s })); }
  const names = todays.map(x => sessLabel(x.s)).join(', ');
  const next = flex ? flexAt(b, b.flex.next) : null;
  const dlg = document.createElement('div');
  dlg.className = 'modal'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'mt-t');
  dlg.innerHTML = `<div class="modal-box"><h2 id="mt-t">${esc(t('mt_ask_t', { s: m.name }))}</h2>
    ${todays.length ? `<button type="button" class="btn fx-opt" data-mt="repl"><b>${esc(t('mt_repl'))}</b><span>${esc(t('mt_repl_d', { s: names }))}</span></button>` : ''}
    <button type="button" class="btn ${todays.length ? 'ghost ' : ''}fx-opt" data-mt="extra"><b>${esc(t('mt_extra'))}</b><span>${esc(t('mt_extra_d'))}</span></button>
    ${flex && next ? `<button type="button" class="btn ghost fx-opt" data-mt="shift"><b>${esc(t('mt_shift'))}</b><span>${esc(t('mt_shift_d', { s: sessLabel(next.s) }))}</span></button>` : ''}
    ${!flex ? hintP(t('mt_fix_hint')) : ''}
    <div class="row"><button type="button" class="btn ghost small" data-mt="no">${esc(t('wz_cancel'))}</button></div></div>`;
  const close = how => {
    dlg.remove(); document.removeEventListener('keydown', key);
    if (how === 'no') return;
    const rec = { date: today, o: maintKey(o), how };
    if (how === 'repl') {
      if (flex) { const k = b.flex.next; if (flexMark(b, k, today)) { b.flex.log[k].repl = true; rec.k = k; } }
      else { rec.sids = todays.map(x => x.s.id); todays.forEach(x => P.done.push({ date: today, sid: x.s.id, iid: null, entryId: null, repl: 'maint' })); }
    } else if (how === 'shift') { const due = flexDue(b); b.flex.due = addDays(due > today ? due : today, 1); b.flex.moved = true; }
    maintLog(b).push(rec);
    savePlan(); render(); if (state.tab === 'plan') renderPlan(); toast(t('mt_saved'));
    fbAsk(b, w, m, today);
  };
  const key = e => { if (e.key === 'Escape') close('no'); };
  dlg.addEventListener('click', e => { const x = e.target.closest('[data-mt]'); if (x) close(x.dataset.mt); else if (e.target === dlg) close('no'); });
  document.addEventListener('keydown', key);
  document.body.appendChild(dlg);
}
const isRepl = (date, sid) => P.done.some(d => d.date === date && d.sid === sid && d.repl);

/* ---------- block review ---------- */
const blockStop = b => (isFlex(b) ? flexEnd(b) : blockEnd(b));
const blockOver = b => todayStr() >= blockStop(b) || (isFlex(b) && b.flex.next >= flexTotal(b) && flexTotal(b) > 0);
/* The review can be opened from the start of the last week on. */
const reviewOpen = b => todayStr() >= addDays(b.start, Math.max(0, b.weeks - 1) * cyc(b));
function nextBlockOf(b) {
  const end = blockStop(b);
  return P.blocks.filter(x => x.id !== b.id && x.start >= b.start && x.start >= addDays(end, -7) && x.start <= addDays(end, 21))
    .sort((a, c) => (a.start < c.start ? -1 : 1))[0] || null;
}
function reviewAdh(b) {
  if (isFlex(b)) { const L = Object.values(b.flex.log); return { d: L.filter(x => x.st === 'done').length, n: flexTotal(b), skip: L.filter(x => x.st === 'skip').length }; }
  let n = 0, d = 0;
  for (let w = 0; w < b.weeks; w++) { const s = weekStats(b, w, todayStr()); n += s.n; d += s.d; }
  return { n, d, skip: 0 };
}
function reviewFb(b) {
  const L = P.fb.filter(f => f.b === b.id);
  const c = [0, 0, 0, 0, 0]; L.forEach(f => { c[f.rpe]++; });
  return { n: L.length, c, pain: L.filter(f => f.pain).length };
}
/* First and last test of each kind inside the block (max hang per grip/edge, endurance test per grip/edge/load, 1RM per exercise). */
function reviewTests(b) {
  const from = b.start, to = addDays(blockStop(b), 3);
  const list = sorted().filter(e => dateKey(e.ts) >= from && dateKey(e.ts) <= to).reverse();
  const groups = {};
  const add = (k, label, v, unit, d) => { (groups[k] = groups[k] || { label, unit, d, vals: [] }).vals.push(v); };
  list.forEach(e => {
    if (isMaxTest(e)) { const x = hangTestTotal(e); add('h|' + e.grip + armOf(e) + x.edge, `${t('rv_maxhang')} · ${gripLabel(e)} · ${fmt(x.edge, 1)} mm`, x.total, 'kg', 1); }
    else if (isETest(e)) add('e|' + e.grip + armOf(e) + edgesOf(e)[0] + '|' + loadsOf(e)[0], `${t('etest_tag')} · ${gripLabel(e)} · ${fmt(edgesOf(e)[0], 1)} mm`, e.reps, t('u_reps'), 0);
    else if (e.type === 'kraft' && e.test) { const o = kraftOrm(e); if (o) add('k|' + normEx(e.ex), `1RM · ${e.ex}`, o.bwex ? o.total - o.bw : o.total, 'kg', 1); }
  });
  return Object.values(groups).map(g => {
    const a = g.vals[0], z = g.vals[g.vals.length - 1], one = g.vals.length < 2;
    const ch = !one && a ? (z - a) / Math.abs(a) * 100 : null;
    return { ...g, a, z, one, ch };
  });
}
/* Ascents in the block per category: count and hardest, compared with the same span before. */
function reviewAscents(b) {
  const from = b.start, to = blockStop(b), span = daysBetween(from, to), pFrom = addDays(from, -span);
  const all = sorted().filter(e => e.type === 'ascent');
  const cats = {};
  all.forEach(e => {
    const d = dateKey(e.ts), k = e.kind + '|' + e.env;
    const sc = catScale(e.kind, e.env), v = sc.value(e);
    if (v == null) return;
    const c = cats[k] = cats[k] || { kind: e.kind, env: e.env, sc, n: 0, best: null, before: null };
    if (d >= from && d < to) { c.n++; if (c.best == null || v > c.best) c.best = v; }
    else if (d >= pFrom && d < from && (c.before == null || v > c.before)) c.before = v;
  });
  return Object.values(cats).filter(c => c.n);
}
/* Proposed changes for the next block. regen: the next block was made by the assistant and has not started, so its
   sessions can change; otherwise only the intensity of automatic exercises. */
const RV = {
  less: {
    ok: (x, nb) => x.regen && wzTotal(nb.gen.foci) > 2,
    foci(f) {
      const order = ['anta', 'kraft'];
      let c = order.find(k => (f[k] || []).length);
      if (!c) c = WZ_CATS.slice().sort((a, z) => (f[z] || []).length - (f[a] || []).length)[0];
      f[c].pop();
    }
  },
  lessfinger: {
    ok: (x, nb) => x.regen && wzHigh(nb.gen.foci) >= 2,
    foci(f) {
      const c = WZ_CATS.slice().sort((a, z) => f[z].filter(q => wzF(q).fl === 2).length - f[a].filter(q => wzF(q).fl === 2).length)[0];
      const i = f[c].map(q => wzF(q).fl).lastIndexOf(2);
      if (i >= 0) f[c].splice(i, 1);
    }
  },
  softer: { ok: (x, nb) => blockHasAuto(nb), opt: o => { o.adjStart = (o.adjStart || 0) - 5; }, item: it => { it.auto.start -= 5; } },
  harder: { ok: (x, nb) => blockHasAuto(nb), opt: o => { o.adjInc = (o.adjInc || 0) + 0.5; }, item: it => { it.auto.inc += 0.5; } }
};
const blockLists = b => [b.sessions, b.sessionsB || [], ...Object.values(b.overrides || {})];
const blockHasAuto = b => blockLists(b).some(l => l.some(s => s.items.some(isAuto)));
function reviewProposals(b, nb) {
  const a = reviewAdh(b), f = reviewFb(b), rate = a.n ? a.d / a.n : 1;
  const ids = [];
  const hard = f.c[4], easy = f.c[1];
  if (a.n && rate < 0.6) ids.push('less');
  if (f.pain >= 2) ids.push('lessfinger');
  if (f.pain >= 2 || hard >= Math.max(2, f.n * 0.25)) ids.push('softer');
  else if (rate >= 0.85 && f.n >= 3 && easy >= f.n * 0.5 && !f.pain) ids.push('harder');
  if (!nb) return ids;
  const x = { regen: !!nb.gen && nb.start > todayStr() };
  return ids.filter(id => RV[id].ok(x, nb));
}
function reviewHTML(pg) {
  const b = findBlock(pg.id); if (!b) return emptyBox(t('novals'));
  const nb0 = nextBlockOf(b), nb = nb0 && nb0.prevVersion ? nb0 : nb0;
  const a = reviewAdh(b), f = reviewFb(b), tests = reviewTests(b), asc = reviewAscents(b);
  const pct = a.n ? Math.round(a.d / a.n * 100) : 0;
  const testRows = tests.length ? tests.map(x => `<div class="item"><span><span class="st">${esc(x.label)}</span><span class="sd">${esc(x.one
    ? t('rv_one', { v: fmt(x.a, x.d) + ' ' + x.unit })
    : `${fmt(x.a, x.d)} → ${fmt(x.z, x.d)} ${x.unit}${x.ch != null ? ` (${x.ch >= 0 ? '+' : '−'}${fmt(Math.abs(x.ch), 1)} %)` : ''}`)}</span></span><span></span></div>`).join('') : hintP(t('rv_notests'));
  const ascRows = asc.length ? asc.map(c => `<div class="item"><span><span class="st">${esc(t(c.kind))}${c.kind === 'board' ? '' : ' · ' + esc(t(c.env))}</span><span class="sd">${esc(t('rv_asc', { n: c.n, g: c.sc.label(c.best) }))}${c.before != null ? ' · ' + esc(t('rv_before', { g: c.sc.label(c.before) })) : ''}</span></span><span></span></div>`).join('') : hintP(t('rv_noasc'));
  const fbTxt = f.n ? t('rv_fb', { n: f.n, e: f.c[1], o: f.c[2], h: f.c[3], x: f.c[4], p: f.pain }) : t('rv_nofb');
  /* Proposals: preselected from the rules, or the ones applied last time. */
  const applied = nb && nb.adjusted && nb.adjusted.from === b.id ? nb.adjusted.ids : null;
  const base = nb && nb.prevVersion && applied ? nb.prevVersion : nb;
  if (!pg.sel) pg.sel = applied ? applied.slice() : reviewProposals(b, base);
  const offer = base ? Object.keys(RV).filter(id => RV[id].ok({ regen: !!base.gen && base.start > todayStr() }, base)) : (b.gen ? ['less', 'lessfinger', 'softer', 'harder'] : []);
  const rec = new Set(reviewProposals(b, base));
  const props = offer.length ? offer.map(id => `<label class="check"><input type="checkbox" data-chg="rvsel" data-id="${id}"${pg.sel.includes(id) ? ' checked' : ''}><span><b>${esc(t('rv_p_' + id))}</b><span class="hint">${esc(t('rv_ph_' + id))}${rec.has(id) ? ' · ' + esc(t('rv_rec')) : ''}</span></span></label>`).join('') : hintP(t('rv_noprop'));
  const nextPart = base
    ? `<div class="card"><h2>${esc(t('rv_next', { name: base.name }))}</h2>${hintP(t(base.gen && base.start > todayStr() ? 'rv_next_hint' : 'rv_next_hint_int'))}${props}
        <div class="row"><button type="button" class="btn" data-act="rvapply" data-b="${b.id}">${esc(t('rv_apply'))}</button>
        <button type="button" class="btn ghost" data-act="rvkeep" data-b="${b.id}">${esc(t(applied ? 'rv_restore' : 'rv_keep'))}</button></div></div>`
    : `<div class="card"><h2>${esc(t('rv_nonext'))}</h2>${b.gen ? `${hintP(t('rv_nonext_hint'))}${props}<div class="row"><button type="button" class="btn" data-act="rvplan" data-b="${b.id}">${esc(t('rv_plan'))}</button><button type="button" class="btn ghost" data-act="rvkeep" data-b="${b.id}">${esc(t('rv_done'))}</button></div>` : `<div class="row"><button type="button" class="btn" data-act="rvkeep" data-b="${b.id}">${esc(t('rv_done'))}</button></div>`}</div>`;
  return `<div class="card" style="border-left:6px solid ${COLORS[b.color || 0]}"><h2>${esc(t('rv_title', { name: b.name }))}</h2>
      <div class="banner"><b>${esc(t('rv_adh', { d: a.d, n: a.n, p: pct }))}</b>${a.skip ? `<span>${esc(t('rv_skip', { n: a.skip }))}</span>` : ''}<span>${esc(fbTxt)}</span></div></div>
    <div class="card"><h2>${esc(t('rv_tests'))}</h2><div class="items">${testRows}</div></div>
    <div class="card"><h2>${esc(t('rv_ascents'))}</h2><div class="items">${ascRows}</div></div>${nextPart}`;
}
function forEachAuto(b, fn) { blockLists(b).forEach(l => l.forEach(s => s.items.forEach(it => { if (isAuto(it)) fn(it); }))); }
/* Applies the chosen changes to the next block (restoring its earlier version first, so changes can be redone). */
function applyReview(b, ids) {
  let nb = nextBlockOf(b); if (!nb) return null;
  if (nb.prevVersion && nb.adjusted && nb.adjusted.from === b.id) nb = restorePrev(nb);
  const prev = clone(nb);
  let res = nb;
  ids = ids.filter(id => RV[id].ok({ regen: !!nb.gen && nb.start > todayStr() }, nb));
  if (ids.length) {
    const regen = !!nb.gen && nb.start > todayStr();
    if (regen) {
      const weeks = Math.max(1, Math.round(nb.weeks * cyc(nb) / 7));
      const wz = wzNew({ blk: WZ_BLOCKS.includes(nb.goal) ? nb.goal : 'base', start: nb.start, weeks, from: nb.gen, replace: nb.id, name: nb.name });
      wz.deload = !!nb.deload;
      ids.forEach(id => { if (RV[id].foci) RV[id].foci(wz.foci); if (RV[id].opt) RV[id].opt(wz.opt); });
      wzBuildEls(wz);
      if (wz.els.some(e => e.day == null)) wzAuto(wz);
      res = wzMakeBlock(wz, { tests: nb.gen.opt.tests, retest: nb.gen.opt.retest, color: nb.color, season: nb.season });
    } else ids.forEach(id => { if (RV[id].item) forEachAuto(nb, RV[id].item); });
    res.prevVersion = prev; res.adjusted = { from: b.id, ids, date: todayStr() };
  }
  b.review = { date: todayStr(), next: res.id, ids };
  savePlan();
  return res;
}
function restorePrev(nb) {
  const p = nb.prevVersion; if (!p) return nb;
  const i = P.blocks.indexOf(nb);
  P.blocks[i] = p;
  return p;
}
function adjustedBannerHTML(b) {
  if (!b.adjusted) return '';
  const src = findBlock(b.adjusted.from);
  return `<div class="banner"><b>${esc(t('rv_adjusted', { name: src ? src.name : '–' }))}</b><span>${esc(b.adjusted.ids.map(id => t('rv_p_' + id)).join(' · '))}</span>
    <div class="row">${src ? `<button type="button" class="btn ghost small" data-act="review" data-b="${src.id}">${esc(t('rv_change'))}</button>` : ''}
    ${b.prevVersion ? `<button type="button" class="btn ghost small" data-act="rvundo" data-b="${b.id}">${esc(t('rv_restore'))}</button>` : ''}</div></div>`;
}
/* Finished blocks of the last 30 days without a review. */
function reviewPromptHTML() {
  const today = todayStr();
  return P.blocks.filter(b => !b.review && blockOver(b) && blockStop(b) >= addDays(today, -30) && weekSessions(b, 0).length)
    .map(b => `<div class="banner"><b>${esc(t('rv_prompt', { name: b.name }))}</b><div class="row"><button type="button" class="btn small" data-act="review" data-b="${b.id}">${esc(t('rv_open'))}</button></div></div>`).join('');
}
/* Extra parts of the "planned for today" card. */
function coachTodayHTML() {
  const day = todayStr(), b = flexActive(day) || blockAt(day);
  const mt = b ? maintCardHTML(b, true) : '';
  return fbWarnHTML() + reviewPromptHTML() + mt;
}

/* ---------- own sessions for the assistant ---------- */
function ownSaveHTML(pg) {
  const b = findBlock(pg.id), s = b && findSession(b, pg.w, pg.s);
  if (!s) return emptyBox(t('novals'));
  const guessCat = { hang: 'hang', kraft: 'kraft', board: 'board', campus: 'campus', rvol: 'rope', rpe: 'rope', rproj: 'rope', rons: 'rope', anta: 'anta' }[s.type] || 'boulder';
  const fl = pg.fl ?? fbFl(s.type);
  return `<div class="card"><h2>${esc(t('own_title'))}</h2>${hintP(t('own_hint'))}<div class="grid">
      <label class="f full"><span>${esc(t('name'))}</span><input id="own-name" value="${esc(sessLabel(s))}" autocomplete="off"></label>
      <label class="f"><span>${esc(t('own_cat'))}</span><select id="own-cat">${WZ_CATS.map(c => `<option value="${c}"${c === guessCat ? ' selected' : ''}>${esc(t('wcat_' + c))}</option>`).join('')}</select></label>
      <div class="f"><span class="lbl">${esc(t('own_fl'))}</span><div class="seg" role="group">${[0, 1, 2].map(v => `<button type="button" data-act="ownfl" data-v="${v}" aria-pressed="${fl === v}">${esc(t('own_fl' + v))}</button>`).join('')}</div></div>
      <label class="check full"><input type="checkbox" id="own-fresh"><span><b>${esc(t('own_fresh'))}</b><span class="hint">${esc(t('own_fresh_h'))}</span></span></label>
      <label class="f full"><span>${esc(t('own_desc'))}</span><span class="hint">${esc(t('optional'))}</span><input id="own-desc" value="${esc(s.note || '')}" autocomplete="off"></label>
    </div><button type="button" class="btn" data-act="ownsavego">${esc(t('own_save'))}</button></div>`;
}
function ownListHTML() {
  if (!P.own.length) return '';
  return `<div class="card"><h2>${esc(t('own_list'))}</h2>${hintP(t('own_list_h'))}<div class="items">${P.own.map(o => `<div class="item"><span><span class="st">${esc(o.name)}</span><span class="sd">${esc(t('wcat_' + o.cat))} · ${esc(t('own_fl' + o.fl))} · ${esc(itemsText(o.items))}</span></span>
    <button type="button" class="btn danger small" data-act="owndel" data-o="${o.id}">${esc(t('del'))}</button></div>`).join('')}</div></div>`;
}

Object.assign(ACTS, {
  fback(el) {
    const id = el.dataset.id;
    if (id === 'load') P.fbLoadAck = mondayOf(todayStr());
    else { const f = P.fb.find(x => x.id === id); if (f) f.ack = true; }
    savePlan(); render();
  },
  mtview(el) { const k = el.dataset.b + ':' + el.dataset.o; state.mtOpen = state.mtOpen === k ? null : k; render(); if (state.tab === 'plan') renderPlan(); },
  mtdo(el) {
    const b = findBlock(el.dataset.b), i = Number(el.dataset.o); if (!b || !b.maint) return;
    const o = b.maint.opts[i]; if (!o) return;
    const L = maintLog(b), j = L.map(x => x.o === maintKey(o) && x.date === todayStr()).lastIndexOf(true);
    if (j >= 0) {
      /* Done today already: ticking again takes it back, including what it replaced. */
      const d = L[j];
      if (d.how === 'repl' && isFlex(b) && d.k != null) flexUnmark(b, d.k);
      if (d.how === 'repl' && d.sids) P.done = P.done.filter(x => !(x.date === d.date && x.repl === 'maint' && d.sids.includes(x.sid)));
      L.splice(j, 1); savePlan(); render(); if (state.tab === 'plan') renderPlan(); return;
    }
    maintAsk(b, i);
  },
  mtedit(el) { state.mtEdit = state.mtEdit === el.dataset.b ? null : el.dataset.b; renderPlan(); },
  mtoff(el) { const b = findBlock(el.dataset.b); if (!b || !b.maint) return; b.maint.on = false; state.mtEdit = null; savePlan(); renderPlan(); toast(t('mt_offdone')); },
  mton(el) {
    const b = findBlock(el.dataset.b); if (!b) return;
    if (!b.maint) b.maint = { opts: maintOpts(b.start, b.id), log: [] };
    b.maint.on = true; if (!b.maint.opts.length) state.mtEdit = b.id;
    savePlan(); renderPlan();
  },
  review(el) {
    const id = el.dataset.b;
    if (el.closest('#today')) openPlanAt([{ p: 'review', id }]); else go({ p: 'review', id });
  },
  rvapply(el) {
    const b = findBlock(el.dataset.b), pg = navTop(); if (!b) return;
    const nb = applyReview(b, pg.sel || []);
    toast(t(pg.sel && pg.sel.length ? 'rv_applied' : 'rv_kept'));
    if (nb) { state.planNav = [{ p: 'season' }, { p: 'block', id: nb.id, w: 'tpl' }]; renderPlan(); window.scrollTo(0, 0); } else goBack();
  },
  rvkeep(el) {
    const b = findBlock(el.dataset.b); if (!b) return;
    const nb = nextBlockOf(b);
    if (nb && nb.prevVersion && nb.adjusted && nb.adjusted.from === b.id) restorePrev(nb);
    b.review = { date: todayStr(), next: nb ? nb.id : null, ids: [] };
    savePlan(); toast(t('rv_kept')); goBack();
  },
  rvundo(el) {
    const nb = findBlock(el.dataset.b); if (!nb) return;
    const src = nb.adjusted && findBlock(nb.adjusted.from);
    const p = restorePrev(nb);
    if (src && src.review) src.review.ids = [];
    savePlan(); state.planNav = [{ p: 'season' }, { p: 'block', id: p.id, w: 'tpl' }]; renderPlan(); toast(t('rv_restored'));
  },
  rvplan(el) {
    const b = findBlock(el.dataset.b), pg = navTop(); if (!b || !b.gen) return;
    const wz = wzNew({ blk: WZ_NEXT[b.goal] || 'base', start: blockStop(b), from: b.gen });
    (pg.sel || []).forEach(id => { if (RV[id].foci) RV[id].foci(wz.foci); if (RV[id].opt) RV[id].opt(wz.opt); });
    b.review = { date: todayStr(), next: null, ids: (pg.sel || []).slice() };
    savePlan();
    replaceTop({ p: 'wizard', step: 1, wz });
  },
  ownsave() { const pg = navTop(); go({ p: 'ownsave', id: pg.id, w: pg.w, s: pg.s }); },
  ownfl(el) { const pg = navTop(); pg.fl = Number(el.dataset.v); $$('[data-act="ownfl"]').forEach(x => x.setAttribute('aria-pressed', x === el)); },
  ownsavego() {
    const pg = navTop(), b = findBlock(pg.id), s = b && findSession(b, pg.w, pg.s); if (!s) return;
    const name = $('#own-name').value.trim() || sessLabel(s);
    const items = s.items.filter(i => !i.etest).map(i => { const x = clone(i); delete x.id; return x; });
    P.own.push({ id: 'own' + newId(''), name, cat: $('#own-cat').value, fl: pg.fl ?? fbFl(s.type), fresh: $('#own-fresh').checked, type: s.type, desc: $('#own-desc').value.trim(), items });
    savePlan(); toast(t('own_saved')); goBack();
  },
  owndel(el) {
    if (!armed(el, t('own_del_sure'))) return;
    P.own = P.own.filter(o => o.id !== el.dataset.o); savePlan(); renderPlan();
  }
});
Object.assign(CHG, {
  mtsel(el) {
    const b = findBlock(el.dataset.b); if (!b || !b.maint) return;
    const k = el.dataset.k, c = maintCands(b.start, b.id).find(x => maintKey(x) === k);
    b.maint.opts = b.maint.opts.filter(o => maintKey(o) !== k);
    if (el.checked && c) b.maint.opts.push({ b: c.b, sid: c.sid, type: c.type });
    savePlan(); renderPlan();
  },
  rvsel(el) {
    const pg = navTop(), id = el.dataset.id;
    pg.sel = (pg.sel || []).filter(x => x !== id);
    if (el.checked) pg.sel.push(id);
  }
});
$('#s-fb').addEventListener('change', ev => { S.fb = ev.target.checked; saveSettings(); });

Object.assign(I18N.de, {
  e_etest_reps: 'Trage beim Ausdauertest die geschafften Wiederholungen ein.',
  etest_tag: 'Ausdauertest', etest_res: '{n} Wdh. geschafft', etest_plan: 'Repeater 7/3 bis zum Versagen, Wdh. zählen',
  etest_noload: 'Last: 60 % deines Max-Hang-Tests (zuerst den Max-Test machen)', etest_same: 'gleiche Last wie beim Starttest',
  m_etest: 'Ausdauertest (Wdh.)',
  wz_etest: 'Ausdauertest am Hangboard', wz_etest_hint: 'Nach dem Max-Hang-Test: Repeater 7/3 mit 60 % davon, so viele Wiederholungen wie möglich. Beim Re-Test gleiche Last, damit du vergleichen kannst.',
  wn_etest: 'Nach dem Max-Test 10 min Pause. Dann Repeater 7 s hängen / 3 s Pause mit der angegebenen Last, bis du nicht mehr hältst. Geschaffte Wiederholungen als Test eintragen.',
  fb_t: 'Wie war {s}?', fb_r1: 'Leicht', fb_rh1: 'RPE 6 oder weniger, noch viel Luft', fb_r2: 'Passend', fb_rh2: 'RPE 7–8, fordernd, aber sauber',
  fb_r3: 'Hart', fb_rh3: 'RPE 9, gerade noch geschafft', fb_r4: 'Zu hart', fb_rh4: 'RPE 10 oder nicht geschafft',
  fb_pain: 'Fingerschmerzen', fb_pain_h: 'Ziehen oder Schmerz in Fingern, Ringbändern oder Sehnen', fb_save: 'Speichern', fb_skip: 'Überspringen',
  fb_off_hint: 'Passt die automatische Steigerung an. Abschaltbar in den Einstellungen.', fb_saved: 'Danke, gespeichert.',
  fb_adj: 'angepasst {v} %',
  fb_w_prog: '{s} am {date} war zu hart. Die Last wurde gesenkt. Wenn das öfter passiert, mach eine leichtere Woche.',
  fb_w_climb: '{s} am {date}: hart und mit Fingerschmerzen. Gönn den Fingern 2–3 Tage ohne harte Belastung und beobachte die Stelle.',
  fb_w_pain: '{s} am {date}: hart und mit Fingerschmerzen. Die Last wurde zwei Stufen gesenkt. Bei stechendem Schmerz pausieren.',
  fb_w_load: 'Deine Fingerlast liegt diese Woche {p} % über dem Schnitt der letzten 4 Wochen. Plötzliche Steigerungen erhöhen das Verletzungsrisiko.',
  fb_ack: 'Verstanden', fb_load: 'Fingerlast', fb_load_v: 'Letzte 7 Tage: {cur} · Ø der 4 Wochen davor: {avg}',
  fb_load_h: 'Aus deinen Rückmeldungen: fingerintensive Einheiten zählen doppelt, die Anstrengung wird mitgerechnet.',
  fb_h_pain: 'Letztes Mal ({date}) mit Fingerschmerzen: heute deutlich leichter, weniger Sätze, keine Maximalversuche.',
  fb_h_max: 'Letztes Mal ({date}) zu hart: heute 1–2 Sätze weniger oder kleinere Abstände.',
  fb_h_hard: 'Letztes Mal ({date}) hart: heute nicht steigern.',
  fb_h_easy: 'Letztes Mal ({date}) leicht: heute einen Schritt mehr, z. B. eine Sprosse weiter oder ein Satz mehr.',
  s_fb: 'Rückmeldung nach Einheiten', s_fb_l: 'Nach geplanten Einheiten nach Anstrengung und Fingerschmerzen fragen',
  s_fb_hint: 'Passt die automatische Steigerung an, warnt bei zu hoher Belastung und zeigt deine Fingerlast.',
  mt_title: 'Erhaltung (optional)', mt_hint: 'Einheiten aus den letzten Blöcken, damit Aufgebautes nicht verloren geht. Ob und wie oft du sie einbaust, entscheidest du. Abhaken, wenn du eine gemacht hast.',
  mt_stat: '{n}× gemacht, zuletzt {date}', mt_never: 'noch nicht gemacht', mt_edit: 'Anpassen', mt_editdone: 'Fertig',
  mt_pick_hint: 'Wähle, welche Einheiten aus den letzten Blöcken hier zur Erinnerung stehen sollen.', mt_nocands: 'Keine passenden Einheiten in den letzten Blöcken.', mt_none: 'Keine Einheit ausgewählt. Über „Anpassen“ wählen.',
  mt_from: 'aus {b}', mt_off: 'Ausblenden', mt_offdone: 'Erhaltung für diesen Block ausgeblendet.', mt_on: 'Erhaltung anzeigen',
  mt_ask_t: '{s} heute gemacht?', mt_repl: 'Statt der heutigen Einheit', mt_repl_d: '{s} gilt damit als erledigt.',
  mt_extra: 'Zusätzlich', mt_extra_d: 'Der Plan bleibt, wie er ist.',
  mt_shift: 'Alles verschiebt sich nach hinten', mt_shift_d: '{s} und alles danach rücken einen Tag nach hinten.',
  mt_fix_hint: 'Bei festen Wochentagen kann sich der Plan nicht verschieben. Dafür gibt es die festen Abstände.',
  mt_saved: 'Erhaltung eingetragen', mt_done_repl: 'heute statt einer Einheit', mt_done_extra: 'heute zusätzlich', mt_done_shift: 'heute, Plan verschoben',
  mt_repl_pill: 'ersetzt', wz_maint: 'Erhaltung aus den letzten Blöcken',
  wz_maint_hint: 'Einheiten aus den letzten ein bis zwei Blöcken stehen im Block zur Erinnerung, ohne festen Tag und ganz optional. Vorausgewählt ist die Schlüsseleinheit, im Block jederzeit änderbar.',
  rv_title: 'Rückblick: {name}', rv_adh: '{d} von {n} Einheiten erledigt ({p} %)', rv_skip: '{n} übersprungen',
  rv_fb: '{n} Rückmeldungen: {e}× leicht, {o}× passend, {h}× hart, {x}× zu hart, {p}× Fingerschmerzen', rv_nofb: 'Keine Rückmeldungen zu den Einheiten.',
  rv_tests: 'Tests', rv_maxhang: 'Max Hang', rv_one: 'Nur ein Test: {v}', rv_notests: 'In diesem Block wurden keine Tests eingetragen.',
  rv_ascents: 'Ascents', rv_asc: '{n} Ascents, schwerster {g}', rv_before: 'vorher {g}', rv_noasc: 'Keine Ascents in diesem Zeitraum.',
  rv_next: 'Nächster Block: {name}', rv_next_hint: 'Vorgeschlagene Änderungen sind vorausgewählt. Du kannst sie ändern, später wieder ändern oder den Block lassen, wie er ist.',
  rv_next_hint_int: 'Der nächste Block läuft schon oder ist nicht mit dem Assistenten erstellt. Daher lässt sich nur die Intensität anpassen.',
  rv_p_less: 'Eine Einheit pro Woche weniger', rv_ph_less: 'Wenn weniger als 60 % erledigt wurden: lieber weniger, dafür regelmäßig.',
  rv_p_lessfinger: 'Eine fingerintensive Einheit weniger', rv_ph_lessfinger: 'Bei wiederholten Fingerschmerzen.',
  rv_p_softer: 'Start-Intensität 5 % niedriger', rv_ph_softer: 'Bei Fingerschmerzen oder vielen zu harten Einheiten.',
  rv_p_harder: 'Steigerung 0,5 %-Punkte pro Woche höher', rv_ph_harder: 'Wenn fast alles erledigt wurde und sich meist leicht anfühlte.',
  rv_rec: 'empfohlen', rv_noprop: 'Für den nächsten Block gibt es nichts anzupassen.',
  rv_apply: 'Übernehmen', rv_keep: 'So lassen', rv_restore: 'Vorherige Version wiederherstellen', rv_done: 'Fertig',
  rv_nonext: 'Noch kein nächster Block', rv_nonext_hint: 'Die ausgewählten Änderungen fließen in den nächsten Block ein, wenn du ihn jetzt planst.', rv_plan: 'Nächsten Block planen',
  rv_applied: 'Nächster Block angepasst', rv_kept: 'Rückblick abgeschlossen', rv_restored: 'Vorherige Version wiederhergestellt',
  rv_adjusted: 'Angepasst nach dem Rückblick auf {name}', rv_change: 'Wieder ändern',
  rv_prompt: '„{name}“ ist abgeschlossen.', rv_open: 'Rückblick ansehen', rv_btn: 'Rückblick',
  own_title: 'Als eigene Einheit für den Assistenten', own_hint: 'Die Einheit erscheint im Plan mit Edgework unter der gewählten Kategorie, mit ihren Übungen. Die Fingerlast zählt für die Ruheregeln.',
  own_cat: 'Kategorie', own_fl: 'Fingerlast', own_fl0: 'Gering', own_fl1: 'Mittel', own_fl2: 'Hoch',
  own_fresh: 'Braucht ausgeruhte Finger', own_fresh_h: 'Der Tag davor bleibt möglichst ohne Fingerbelastung.', own_desc: 'Kurzbeschreibung',
  own_save: 'Speichern', own_saved: 'Eigene Einheit gespeichert', own_btn: 'Für den Assistenten speichern',
  own_list: 'Eigene Einheiten im Assistenten', own_list_h: 'Im Plan mit Edgework bei der jeweiligen Kategorie wählbar.', own_tag: 'eigene', own_del_sure: 'Wirklich löschen?'
});
Object.assign(I18N.en, {
  e_etest_reps: 'Enter the reps you managed in the endurance test.',
  etest_tag: 'Endurance test', etest_res: '{n} reps', etest_plan: 'Repeaters 7/3 to failure, count the reps',
  etest_noload: 'Load: 60 % of your max hang test (do the max test first)', etest_same: 'same load as the first test',
  m_etest: 'Endurance test (reps)',
  wz_etest: 'Hangboard endurance test', wz_etest_hint: 'After the max hang test: repeaters 7/3 at 60 % of it, as many reps as possible. The retest uses the same load so you can compare.',
  wn_etest: 'Rest 10 min after the max test. Then repeaters, 7 s hang / 3 s rest at the given load, until you cannot hold on. Log the reps as a test.',
  fb_t: 'How was {s}?', fb_r1: 'Easy', fb_rh1: 'RPE 6 or less, plenty left', fb_r2: 'Right', fb_rh2: 'RPE 7–8, demanding but clean',
  fb_r3: 'Hard', fb_rh3: 'RPE 9, only just', fb_r4: 'Too hard', fb_rh4: 'RPE 10 or not managed',
  fb_pain: 'Finger pain', fb_pain_h: 'Strain or pain in fingers, pulleys or tendons', fb_save: 'Save', fb_skip: 'Skip',
  fb_off_hint: 'Adjusts the automatic progression. Can be switched off in the settings.', fb_saved: 'Thanks, saved.',
  fb_adj: 'adjusted {v} %',
  fb_w_prog: '{s} on {date} was too hard. The load was lowered. If this happens more often, take an easier week.',
  fb_w_climb: '{s} on {date}: hard and with finger pain. Give your fingers 2–3 days without hard loading and watch the spot.',
  fb_w_pain: '{s} on {date}: hard and with finger pain. The load was lowered two steps. Pause if the pain is sharp.',
  fb_w_load: 'Your finger load this week is {p} % above the average of the last 4 weeks. Sudden increases raise the injury risk.',
  fb_ack: 'Got it', fb_load: 'Finger load', fb_load_v: 'Last 7 days: {cur} · average of the 4 weeks before: {avg}',
  fb_load_h: 'From your feedback: finger-intensive sessions count double, effort is included.',
  fb_h_pain: 'Last time ({date}) with finger pain: much easier today, fewer sets, no max attempts.',
  fb_h_max: 'Last time ({date}) too hard: 1–2 sets fewer or shorter moves today.',
  fb_h_hard: 'Last time ({date}) hard: do not progress today.',
  fb_h_easy: 'Last time ({date}) easy: one step more today, e.g. one rung further or one more set.',
  s_fb: 'Feedback after sessions', s_fb_l: 'Ask for effort and finger pain after planned sessions',
  s_fb_hint: 'Adjusts the automatic progression, warns about too much load and shows your finger load.',
  mt_title: 'Maintenance (optional)', mt_hint: 'Sessions from the last blocks so what you built is not lost. Whether and how often you fit them in is up to you. Tick one when you did it.',
  mt_stat: 'done {n}×, last {date}', mt_never: 'not done yet', mt_edit: 'Adjust', mt_editdone: 'Done',
  mt_pick_hint: 'Choose which sessions from the last blocks stay here as a reminder.', mt_nocands: 'No suitable sessions in the last blocks.', mt_none: 'No session chosen. Pick some with “Adjust”.',
  mt_from: 'from {b}', mt_off: 'Hide', mt_offdone: 'Maintenance hidden for this block.', mt_on: 'Show maintenance',
  mt_ask_t: 'Did {s} today?', mt_repl: 'Instead of today’s session', mt_repl_d: '{s} counts as done.',
  mt_extra: 'In addition', mt_extra_d: 'The plan stays as it is.',
  mt_shift: 'Everything moves back', mt_shift_d: '{s} and everything after move back one day.',
  mt_fix_hint: 'With fixed weekdays the plan cannot move. Fixed gaps can.',
  mt_saved: 'Maintenance logged', mt_done_repl: 'today instead of a session', mt_done_extra: 'today in addition', mt_done_shift: 'today, plan moved',
  mt_repl_pill: 'replaced', wz_maint: 'Maintenance from the last blocks',
  wz_maint_hint: 'Sessions from the last one or two blocks stay in the block as a reminder, on no fixed day and fully optional. The key session is preselected; you can change it in the block at any time.',
  rv_title: 'Review: {name}', rv_adh: '{d} of {n} sessions done ({p} %)', rv_skip: '{n} skipped',
  rv_fb: '{n} feedbacks: {e}× easy, {o}× right, {h}× hard, {x}× too hard, {p}× finger pain', rv_nofb: 'No feedback on the sessions.',
  rv_tests: 'Tests', rv_maxhang: 'Max hang', rv_one: 'Only one test: {v}', rv_notests: 'No tests were logged in this block.',
  rv_ascents: 'Ascents', rv_asc: '{n} ascents, hardest {g}', rv_before: 'before {g}', rv_noasc: 'No ascents in this period.',
  rv_next: 'Next block: {name}', rv_next_hint: 'Proposed changes are preselected. You can change them, change them again later or leave the block as it is.',
  rv_next_hint_int: 'The next block is already running or was not made with the assistant, so only the intensity can be adjusted.',
  rv_p_less: 'One session per week fewer', rv_ph_less: 'If less than 60 % was done: better fewer, but regularly.',
  rv_p_lessfinger: 'One finger-intensive session fewer', rv_ph_lessfinger: 'With repeated finger pain.',
  rv_p_softer: 'Start intensity 5 % lower', rv_ph_softer: 'With finger pain or many sessions that were too hard.',
  rv_p_harder: 'Progression 0.5 points per week higher', rv_ph_harder: 'If almost everything was done and mostly felt easy.',
  rv_rec: 'recommended', rv_noprop: 'Nothing to adjust for the next block.',
  rv_apply: 'Apply', rv_keep: 'Leave as is', rv_restore: 'Restore previous version', rv_done: 'Done',
  rv_nonext: 'No next block yet', rv_nonext_hint: 'The selected changes go into the next block if you plan it now.', rv_plan: 'Plan next block',
  rv_applied: 'Next block adjusted', rv_kept: 'Review finished', rv_restored: 'Previous version restored',
  rv_adjusted: 'Adjusted after the review of {name}', rv_change: 'Change again',
  rv_prompt: '“{name}” is finished.', rv_open: 'See review', rv_btn: 'Review',
  own_title: 'As own session for the assistant', own_hint: 'The session appears in Plan with Edgework under the chosen category, with its exercises. The finger load counts for the rest rules.',
  own_cat: 'Category', own_fl: 'Finger load', own_fl0: 'Low', own_fl1: 'Medium', own_fl2: 'High',
  own_fresh: 'Needs rested fingers', own_fresh_h: 'The day before stays free of finger load where possible.', own_desc: 'Short description',
  own_save: 'Save', own_saved: 'Own session saved', own_btn: 'Save for the assistant',
  own_list: 'Own sessions in the assistant', own_list_h: 'Selectable in Plan with Edgework under their category.', own_tag: 'own', own_del_sure: 'Really delete?'
});
