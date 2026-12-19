/* Season planner: from a target date (trip, competition) or a winter period to a series of blocks.
   Step 1 goal and dates, step 2 phases (proposed, editable), step 3 settings; each phase becomes an assistant block
   (sessions proposed, distributed and placed automatically), which can later be re-planned one by one. */

/* Weeks per phase: [min, ideal, max]. */
const SZ_PH = { base: [3, 6, 8], endu: [3, 5, 6], max: [3, 5, 6], power: [2, 3, 4], pe: [2, 3, 4], perf: [2, 3, 3], recov: [1, 1, 1] };
/* Who gets extra weeks first; later phases (closer to the goal) win ties. */
const SZ_PRIO = ['max', 'perf', 'power', 'pe', 'base', 'endu', 'recov'];
/* When time is short these phases go first. */
const SZ_DROP = ['base', 'pe', 'power', 'max'];
const SZ_COL = { base: 1, endu: 4, max: 0, power: 3, pe: 2, perf: 5, recov: 1 };
const SZ_KINDS = ['trip', 'comp', 'winter'];

const szSum = ph => ph.reduce((n, p) => n + p.weeks, 0);
const szWeeks = sz => (sz.start && sz.target ? Math.ceil(daysBetween(sz.start, sz.target) / 7) : 0);

/* The last cycle: ends with the performance phase for a trip or competition, with power (endurance) in winter. */
function szSeq(sz) {
  const rope = sz.disc === 'rope';
  if (sz.kind === 'winter') return rope ? ['base', 'max', 'power', 'pe'] : ['base', 'max', 'power'];
  return rope ? ['base', 'max', 'power', 'pe', 'perf'] : ['base', 'max', 'power', 'perf'];
}
function szPropose(sz) {
  const N = szWeeks(sz);
  const pre = sz.disc === 'rope' ? ['base', 'max', 'pe', 'recov'] : ['base', 'max', 'power', 'recov'];
  const sum = (seq, k) => seq.reduce((n, p) => n + SZ_PH[p][k], 0);
  let seq = szSeq(sz);
  /* Long horizons: earlier cycles, each ending with a recovery week. */
  while (sum(seq, 2) < N && N - sum(seq, 1) >= sum(pre, 0)) seq = pre.concat(seq);
  /* Short horizons: drop phases until the minimum fits. */
  for (const d of SZ_DROP) { if (sum(seq, 0) <= N) break; const i = seq.indexOf(d); if (i >= 0 && seq.length > 1) seq.splice(i, 1); }
  const ph = seq.map(blk => ({ blk, weeks: SZ_PH[blk][0] }));
  while (szSum(ph) > N && ph.some(p => p.weeks > 1)) ph.reduce((a, p) => (p.weeks >= a.weeks ? p : a)).weeks--;
  /* Fill up to the ideal length, then to the maximum, one week at a time by priority. */
  for (const k of [1, 2]) {
    let grew = true;
    while (szSum(ph) < N && grew) {
      grew = false;
      SZ_PRIO.forEach(blk => {
        for (let i = ph.length - 1; i >= 0; i--) {
          const p = ph[i];
          if (p.blk === blk && p.weeks < SZ_PH[blk][k] && szSum(ph) < N) { p.weeks++; grew = true; }
        }
      });
    }
  }
  /* Still time left (too short for another cycle): spread it over base and strength phases. */
  const spare = ph.filter(p => p.blk === 'base' || p.blk === 'max' || p.blk === 'endu');
  for (let i = 0; szSum(ph) < N && ph.length; i++) (spare.length ? spare[i % spare.length] : ph[0]).weeks++;
  sz.phases = ph;
  sz.propKey = szKey(sz);
}
const szKey = sz => [sz.kind, sz.disc, szWeeks(sz)].join('|');

/* Sessions per week of one phase, from the assistant defaults, the discipline and the volume. */
function szFoci(sz, blk) {
  const rope = sz.disc === 'rope', main = rope ? 'rope' : 'boulder';
  const src = blk === 'perf' && sz.kind === 'comp' && !rope ? WZ_DEF_COMP : (rope ? WZ_DEF_ROPE : WZ_DEF)[blk] || WZ_DEF.base;
  const f = clone(src);
  WZ_CATS.forEach(c => { f[c] = f[c] || []; });
  if (!rope) f.rope = [];
  if (sz.vol === 'low') {
    f.anta = [];
    ['hang', 'kraft', 'board', 'campus'].forEach(c => { f[c] = f[c].slice(0, 1); });
    const order = ['kraft', 'campus', 'board', rope ? 'boulder' : 'hang', main];
    while (wzTotal(f) > 4) { const c = order.find(x => f[x].length > (x === main ? 1 : 0)); if (!c) break; f[c].pop(); }
  } else if (sz.vol === 'high' && blk !== 'recov' && blk !== 'perf') f[main].push(rope ? 'rvol' : 'bvol');
  return f;
}
/* Deload (taper in the performance phase) for blocks of three weeks or more, and always before the goal. */
const szDeload = (blk, weeks) => blk !== 'recov' && (blk === 'perf' ? weeks > 1 : weeks >= 3);

function szNew() {
  const today = todayStr(), mon = dayIdx(today) === 0 ? today : addDays(mondayOf(today), 7);
  const start = wzFreeStart(mon, 1);
  const opt = wzDefaultOpt();
  opt.tests = true; opt.retest = true;
  const sz = { kind: 'trip', disc: 'boulder', start, target: addDays(start, 16 * 7 - 2), name: '', vol: 'norm', opt, phases: [], propKey: '' };
  return sz;
}
function openSeason() { go({ p: 'szplan', step: 1, sz: szNew() }); }

/* ---------- pages ---------- */
const SZ_STEPS = ['sz_s1', 'sz_s2', 'sz_s3'];
function szplanHTML(pg) {
  const sz = pg.sz, st = pg.step;
  const prog = `<div class="wz-prog" aria-hidden="true">${SZ_STEPS.map((_, i) => `<i class="${i < st ? 'on' : ''}"></i>`).join('')}</div>`;
  const head = `<div class="card"><h2>${esc(t('sz_title'))}</h2>${prog}<p class="lbl" style="margin:0">${esc(t('sz_step', { n: st, name: t(SZ_STEPS[st - 1]) }))}</p>${st === 1 ? hintP(t('sz_intro')) : ''}</div>`;
  const body = [szStep1, szStep2, szStep3][st - 1](pg);
  const nav = `<div class="card"><p class="err" id="sz-err"></p><div class="row" style="justify-content:space-between">
      ${st > 1 ? `<button type="button" class="btn ghost" data-act="wzprev">${esc(t('wz_prev'))}</button>` : '<span></span>'}
      ${st < 3 ? `<button type="button" class="btn" data-act="sznext">${esc(t('wz_next'))}</button>`
      : `<button type="button" class="btn" data-act="szcreate">${esc(t('sz_create', { n: sz.phases.length }))}</button>`}</div></div>`;
  return head + body + nav;
}
function szStep1(pg) {
  const sz = pg.sz, N = szWeeks(sz), win = sz.kind === 'winter';
  const kinds = SZ_KINDS.map(k => `<label class="check"><input type="radio" name="sz-kind" value="${k}" data-chg="sz" data-k="kind"${sz.kind === k ? ' checked' : ''}><span><b>${esc(t('sz_k_' + k))}</b><span class="hint">${esc(t('sz_kh_' + k))}</span></span></label>`).join('');
  const disc = `<div class="seg" role="group">${['boulder', 'rope'].map(d => `<button type="button" data-act="szdisc" data-v="${d}" aria-pressed="${sz.disc === d}">${esc(t('sz_d_' + d))}</button>`).join('')}</div>`;
  return `<div class="card"><div class="lbl">${esc(t('sz_kind'))}</div><div class="items">${kinds}</div></div>
    <div class="card"><div class="f"><span class="lbl">${esc(t('sz_disc'))}</span>${disc}${hintP(t('sz_disc_hint'))}</div></div>
    <div class="card"><div class="grid">
      <label class="f"><span>${esc(t('b_start'))}</span><span class="hint">${esc(t('b_start_hint'))}</span><input type="date" data-chg="sz" data-k="start" value="${sz.start}"></label>
      <label class="f"><span>${esc(t(win ? 'sz_end' : 'sz_target'))}</span><span class="hint">${esc(t(win ? 'sz_end_hint' : 'sz_target_hint'))}</span><input type="date" data-chg="sz" data-k="target" value="${sz.target}"></label></div>
      <p class="prefill">${N > 0 ? esc(t(win ? 'sz_weeks_w' : 'sz_weeks', { n: N, d: dayDate(addDays(sz.start, N * 7 - 1)) })) : ''}</p>
      <label class="f"><span>${esc(t('b_name'))}</span><input data-chg="sz" data-k="name" value="${esc(sz.name)}" placeholder="${esc(t('sz_name_ph'))}" autocomplete="off"></label></div>`;
}
function szStep2(pg) {
  const sz = pg.sz, N = szWeeks(sz), S = szSum(sz.phases);
  let d = sz.start;
  const rows = sz.phases.map((p, i) => {
    const from = d; d = addDays(d, p.weeks * 7);
    const last = i === sz.phases.length - 1;
    const dl = szDeload(p.blk, p.weeks) ? t(p.blk === 'perf' && last && sz.kind !== 'winter' ? 'sz_taper' : 'sz_deload') : '';
    const opts = WZ_BLOCKS.map(b => `<option value="${b}"${b === p.blk ? ' selected' : ''}>${esc(t('g_' + b))}</option>`).join('');
    return `<div class="sz-ph" style="--blk:${COLORS[SZ_COL[p.blk]]}">
      <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><select data-chg="szph" data-i="${i}" aria-label="${esc(t('sz_phase', { n: i + 1 }))}">${opts}</select>
        <button type="button" class="wz-x" data-act="szrm" data-i="${i}" aria-label="${esc(t('sz_rm'))}">×</button></div>
      <div class="stepper-row"><span><b>${esc(dayDate(from))}–${esc(dayDate(addDays(d, -1)))}</b><span class="hint">${esc(t('wbd_' + p.blk))}${dl ? ' ' + esc(dl) : ''}</span></span>
        <div class="stepper"><button type="button" data-act="szwk" data-i="${i}" data-v="-1" aria-label="${esc(t('sz_wk_minus'))}">−</button><output>${p.weeks}</output><button type="button" data-act="szwk" data-i="${i}" data-v="1" aria-label="${esc(t('sz_wk_plus'))}">+</button></div></div></div>`;
  }).join('');
  const bar = `<div class="sz-bar" aria-hidden="true">${sz.phases.map(p => `<i style="flex:${p.weeks};background:${COLORS[SZ_COL[p.blk]]}" title="${esc(t('g_' + p.blk))}">${p.weeks}</i>`).join('')}${S < N ? `<i class="free" style="flex:${N - S}"></i>` : ''}</div>`;
  const sum = S === N ? `<div class="banner">${esc(t('sz_sum_ok', { s: S }))}</div>`
    : `<div class="banner warn">${esc(t(S > N ? 'sz_sum_more' : 'sz_sum_less', { s: S, n: N, d: N - S }))}</div>`;
  return `<div class="card"><div class="row" style="justify-content:space-between"><h2>${esc(t('sz_s2'))}</h2>
      <button type="button" class="btn ghost small" data-act="szprop">${esc(t('sz_repropose'))}</button></div>
      ${hintP(t('sz_prop_hint'))}${bar}${sum}</div>
    <div class="card">${rows}<button type="button" class="btn ghost small" data-act="szadd">${esc(t('sz_add'))}</button></div>
    <div class="card"><details class="wz-rules"><summary>${esc(t('sz_why_t'))}</summary>${hintP(t('sz_why'))}</details></div>`;
}
function szStep3(pg) {
  const sz = pg.sz;
  const all = sz.phases.map(p => szFoci(sz, p.blk));
  const foci = Object.fromEntries(WZ_CATS.map(c => [c, all.flatMap(f => f[c])]));
  /* The detail settings are the assistant's; they act on pg.wz.opt, which is the season's opt. */
  pg.wz = { opt: sz.opt, foci, deload: true, els: [] };
  const vol = `<div class="seg" role="group">${['low', 'norm', 'high'].map(v => `<button type="button" data-act="szvol" data-v="${v}" aria-pressed="${sz.vol === v}">${esc(t('sz_vol_' + v))}</button>`).join('')}</div>`;
  const prev = sz.phases.map((p, i) => {
    const list = WZ_CATS.flatMap(c => all[i][c]).map(wzFName);
    return `<li><b>${esc(t('g_' + p.blk))}</b> · ${esc(t('sz_n_wk', { n: p.weeks }))}: ${esc(list.join(', ') || '–')}</li>`;
  }).join('');
  return `<div class="card"><div class="f"><span class="lbl">${esc(t('sz_vol'))}</span>${vol}${hintP(t('sz_vol_hint'))}</div>
      <details class="wz-rules" open><summary>${esc(t('sz_preview'))}</summary><ul class="wz-issues">${prev}</ul></details></div>
    ${wzStep4(pg.wz)}
    <div class="card">${hintP(t('sz_after'))}</div>`;
}

/* ---------- create ---------- */
function szCreate(el) {
  const pg = navTop(), sz = pg.sz, err = $('#sz-err');
  if (!sz.phases.length) { err.textContent = t('sz_none'); return; }
  const clash = overlapping(sz.start, szSum(sz.phases), null);
  if (clash) { err.textContent = t('e_overlap', { name: clash.name }) + ' ' + t('sz_overlap_fix'); return; }
  const id = newId('s');
  const name = sz.name.trim() || t('sz_default_name', { d: dayDate(sz.target) });
  P.seasons = P.seasons || [];
  P.seasons.push({ id, name, kind: sz.kind, disc: sz.disc, start: sz.start, target: sz.target });
  let start = sz.start, first = null;
  sz.phases.forEach((p, i) => {
    const wz = wzNew({ blk: p.blk, start, weeks: p.weeks });
    wz.start = start;
    wz.opt = clone(sz.opt);
    wz.foci = szFoci(sz, p.blk);
    wz.deload = szDeload(p.blk, p.weeks);
    wz.name = `${name} · ${t('g_' + p.blk)}`;
    wzBuildEls(wz);
    wzAuto(wz);
    const b = wzMakeBlock(wz, { tests: i === 0 && sz.opt.tests, retest: sz.opt.retest && p.blk !== 'perf' && p.blk !== 'recov', season: id, color: SZ_COL[p.blk] });
    if (!first) first = b;
    start = blockEnd(b);
  });
  savePlan();
  state.planNav = [{ p: 'season' }];
  renderPlan(); window.scrollTo(0, 0);
  toast(t('sz_done', { n: sz.phases.length }));
}

/* Week rows of the season list: the goal marker of a season that still has blocks. */
function szGoalPill(mon) {
  return (P.seasons || []).filter(s => s.kind !== 'winter' && mondayOf(s.target) === mon && P.blocks.some(b => b.season === s.id))
    .map(s => ` <span class="pill goal">${esc(t('sz_goal_pill', { name: s.name, d: dayDate(s.target) }))}</span>`).join('');
}
const szOf = b => (b && b.season ? (P.seasons || []).find(s => s.id === b.season) : null);

/* ---------- actions ---------- */
Object.assign(ACTS, {
  szplan: () => openSeason(),
  szdisc(el) { navTop().sz.disc = el.dataset.v; renderPlan(); },
  sznext() {
    const pg = navTop(), sz = pg.sz, err = $('#sz-err'), N = szWeeks(sz);
    if (pg.step === 1) {
      if (!sz.start || !sz.target) { err.textContent = t('e_bstart'); return; }
      if (sz.target <= sz.start) { err.textContent = t('sz_order'); return; }
      if (N < 2) { err.textContent = t('sz_short'); return; }
      if (N > 52) { err.textContent = t('sz_long'); return; }
      const clash = overlapping(sz.start, N, null);
      if (clash) { err.textContent = t('e_overlap', { name: clash.name }) + ' ' + t('sz_overlap_fix'); return; }
      if (sz.propKey !== szKey(sz) || !sz.phases.length) szPropose(sz);
    }
    if (pg.step === 2) {
      if (!sz.phases.length) { err.textContent = t('sz_none'); return; }
      const clash = overlapping(sz.start, szSum(sz.phases), null);
      if (clash) { err.textContent = t('e_overlap', { name: clash.name }) + ' ' + t('sz_overlap_fix'); return; }
    }
    wzGo(pg.step + 1);
  },
  szprop() { szPropose(navTop().sz); renderPlan(); },
  szwk(el) { const p = navTop().sz.phases[Number(el.dataset.i)]; if (p) p.weeks = Math.max(1, Math.min(12, p.weeks + Number(el.dataset.v))); renderPlan(); },
  szrm(el) { navTop().sz.phases.splice(Number(el.dataset.i), 1); renderPlan(); },
  szadd() { const sz = navTop().sz, last = sz.phases[sz.phases.length - 1], blk = last ? WZ_NEXT[last.blk] || 'base' : 'base'; sz.phases.push({ blk, weeks: SZ_PH[blk][1] }); renderPlan(); },
  szvol(el) { navTop().sz.vol = el.dataset.v; renderPlan(); },
  szcreate: el => szCreate(el)
});
Object.assign(CHG, {
  sz(el) {
    const sz = navTop().sz, k = el.dataset.k;
    if (k === 'name') { sz.name = el.value; return; }
    if (k === 'kind') sz.kind = el.value;
    else if (k === 'start') { if (el.value) sz.start = mondayOf(el.value); }
    else if (k === 'target') { if (el.value) sz.target = el.value; }
    renderPlan();
  },
  szph(el) { const p = navTop().sz.phases[Number(el.dataset.i)]; if (p) { p.blk = el.value; renderPlan(); } }
});

/* ---------- texts ---------- */
Object.assign(I18N.de, {
  sz_step: 'Schritt {n} von 3 · {name}', sz_btn: 'Saison planen', sz_title: 'Saison planen', sz_s1: 'Ziel', sz_s2: 'Phasen', sz_s3: 'Einstellungen',
  sz_intro: 'Plane mehrere Blöcke am Stück auf ein Ziel hin: einen Kletterurlaub, einen Wettkampf oder dein Wintertraining. Edgework schlägt Phasen je nach verfügbarer Zeit vor, du passt sie an, und jede Phase wird ein fertiger Block.',
  sz_kind: 'Worauf planst du hin?',
  sz_k_trip: 'Kletterurlaub / Felssaison', sz_kh_trip: 'Aufbau zum Urlaub hin mit Leistungsphase am Ende. Die letzte Woche ist Tapering: wenig Volumen, volle Erholung, damit du frisch ankommst.',
  sz_k_comp: 'Wettkampf', sz_kh_comp: 'Wie beim Urlaub, aber die Leistungsphase setzt auf kurze, harte, dynamische Boulder und Board. Tapering in der Woche vor dem Wettkampf.',
  sz_k_winter: 'Wintertraining', sz_kh_winter: 'Aufbau ohne festen Leistungstermin: Grundlagen, Maximalkraft und Power. Bei langer Dauer in mehreren Zyklen mit Erholungswochen dazwischen.',
  sz_disc: 'Schwerpunkt', sz_d_boulder: 'Bouldern', sz_d_rope: 'Seilklettern',
  sz_disc_hint: 'Seilklettern bekommt Routen-Sessions und eine Kraftausdauer-Phase, Bouldern mehr Power und Board.',
  sz_target: 'Zieldatum', sz_target_hint: 'Abreise oder Wettkampftag. Die Woche mit diesem Datum ist die letzte Trainingswoche.',
  sz_end: 'Ende', sz_end_hint: 'Bis wann soll das Wintertraining gehen?',
  sz_weeks: '{n} Wochen bis zum Ziel (letzte Trainingswoche endet am {d}).', sz_weeks_w: '{n} Wochen (bis {d}).',
  sz_name_ph: 'z. B. Fontainebleau 2027', sz_default_name: 'Saison bis {d}',
  sz_order: 'Das Zieldatum muss nach dem Start liegen.', sz_short: 'Zu kurz: Eine Saison braucht mindestens 2 Wochen.', sz_long: 'Zu lang: höchstens 52 Wochen. Plane längere Zeiträume in zwei Teilen.',
  sz_overlap_fix: 'Wähle einen späteren Start oder lösche den Block.',
  sz_prop_hint: 'Vorschlag nach der Zeit bis zum Ziel. Ändere Art und Länge der Phasen, wie du möchtest. Jede Phase wird ein eigener Block, den du später mit „Mit Assistenten neu planen“ einzeln anpassen kannst.',
  sz_sum_ok: '{s} Wochen, passt genau zum Ziel.',
  sz_sum_more: 'Die Phasen ergeben {s} Wochen, bis zum Ziel sind es {n}. Die letzte Phase endet erst nach dem Ziel.',
  sz_sum_less: 'Die Phasen ergeben {s} Wochen, bis zum Ziel sind es {n}. Vor dem Ziel bleiben {d} Wochen ohne Block.',
  sz_phase: 'Phase {n}', sz_rm: 'Phase entfernen', sz_add: '+ Phase', sz_repropose: 'Neu vorschlagen',
  sz_wk_minus: 'Eine Woche weniger', sz_wk_plus: 'Eine Woche mehr',
  sz_taper: 'Letzte Woche: Tapering.', sz_deload: 'Letzte Woche: Entlastung.',
  sz_why_t: 'Wie entsteht der Vorschlag?',
  sz_why: 'Erst Grundlagen und Volumen, dann Maximalkraft, daraus Power (beim Seilklettern zusätzlich Kraftausdauer), am Ende die Leistungsphase mit Tapering. Ist viel Zeit, wiederholt sich der Zyklus mit einer Erholungswoche dazwischen. Ist wenig Zeit, fallen zuerst Grundlage, Kraftausdauer und Power weg; Maximalkraft und Leistungsphase bekommen zusätzliche Wochen zuerst.',
  sz_vol: 'Umfang', sz_vol_low: 'Wenig', sz_vol_norm: 'Normal', sz_vol_high: 'Viel',
  sz_vol_hint: 'Wenig: höchstens 4 Einheiten pro Woche, ohne Ausgleich. Viel: eine zusätzliche Volumen-Session in den Aufbauphasen.',
  sz_preview: 'Einheiten pro Woche', sz_n_wk: '{n} Wo.',
  sz_after: 'Die Einheiten werden automatisch auf die Tage verteilt. Tests gibt es in der ersten Woche des ersten Blocks, Nachtests in den Entlastungswochen. Jeden Block kannst du danach öffnen und mit dem Assistenten neu planen.',
  sz_create: '{n} Blöcke anlegen', sz_none: 'Keine Phasen.', sz_done: 'Saison mit {n} Blöcken angelegt.',
  sz_taper_pill: 'Tapering',   sz_goal_pill: 'Ziel: {name}', sz_season: 'Saison {name}'
});
Object.assign(I18N.en, {
  sz_step: 'Step {n} of 3 · {name}', sz_btn: 'Plan a season', sz_title: 'Plan a season', sz_s1: 'Goal', sz_s2: 'Phases', sz_s3: 'Settings',
  sz_intro: 'Plan several blocks in a row towards a goal: a climbing trip, a competition or your winter training. Edgework proposes phases for the time available, you adjust them, and each phase becomes a ready block.',
  sz_kind: 'What are you planning for?',
  sz_k_trip: 'Climbing trip / rock season', sz_kh_trip: 'Build-up towards the trip with a performance phase at the end. The last week is the taper: little volume, full recovery, so you arrive fresh.',
  sz_k_comp: 'Competition', sz_kh_comp: 'Like a trip, but the performance phase focuses on short, hard, dynamic boulders and board. Taper in the week before the competition.',
  sz_k_winter: 'Winter training', sz_kh_winter: 'Build-up without a fixed performance date: base, max strength and power. Over long periods in several cycles with recovery weeks in between.',
  sz_disc: 'Focus', sz_d_boulder: 'Bouldering', sz_d_rope: 'Rope climbing',
  sz_disc_hint: 'Rope climbing gets route sessions and a power endurance phase, bouldering more power and board.',
  sz_target: 'Target date', sz_target_hint: 'Departure or competition day. The week with this date is the last training week.',
  sz_end: 'End', sz_end_hint: 'When should the winter training end?',
  sz_weeks: '{n} weeks to the goal (last training week ends {d}).', sz_weeks_w: '{n} weeks (until {d}).',
  sz_name_ph: 'e.g. Fontainebleau 2027', sz_default_name: 'Season until {d}',
  sz_order: 'The target date must be after the start.', sz_short: 'Too short: a season needs at least 2 weeks.', sz_long: 'Too long: at most 52 weeks. Plan longer periods in two parts.',
  sz_overlap_fix: 'Pick a later start or delete the block.',
  sz_prop_hint: 'Proposal based on the time to the goal. Change type and length of the phases as you like. Each phase becomes its own block, which you can adjust later with “Re-plan with assistant”.',
  sz_sum_ok: '{s} weeks, exactly up to the goal.',
  sz_sum_more: 'The phases add up to {s} weeks, the goal is {n} weeks away. The last phase ends after the goal.',
  sz_sum_less: 'The phases add up to {s} weeks, the goal is {n} weeks away. {d} weeks before the goal have no block.',
  sz_phase: 'Phase {n}', sz_rm: 'Remove phase', sz_add: '+ Phase', sz_repropose: 'Propose again',
  sz_wk_minus: 'One week less', sz_wk_plus: 'One week more',
  sz_taper: 'Last week: taper.', sz_deload: 'Last week: deload.',
  sz_why_t: 'How is the proposal made?',
  sz_why: 'First base and volume, then max strength, turned into power (plus power endurance for rope climbing), and finally the performance phase with a taper. With lots of time the cycle repeats with a recovery week in between. With little time base, power endurance and power go first; max strength and the performance phase get extra weeks first.',
  sz_vol: 'Volume', sz_vol_low: 'Low', sz_vol_norm: 'Normal', sz_vol_high: 'High',
  sz_vol_hint: 'Low: at most 4 sessions a week, no antagonist training. High: one extra volume session in the build-up phases.',
  sz_preview: 'Sessions per week', sz_n_wk: '{n} wk',
  sz_after: 'Sessions are distributed over the days automatically. Tests come in the first week of the first block, retests in deload weeks. You can open every block afterwards and re-plan it with the assistant.',
  sz_create: 'Create {n} blocks', sz_none: 'No phases.', sz_done: 'Season with {n} blocks created.',
  sz_taper_pill: 'Taper',   sz_goal_pill: 'Goal: {name}', sz_season: 'Season {name}'
});
