'use strict';
/* Blocks with fixed gaps instead of fixed weekdays ("feste Abstände").
   The weekdays of template week A only set the order of the sessions and the days between them.
   All sessions of the block form one sequence k = week × n + position (n = sessions per week, rest days left out).
   b.flex = { next, due, moved, log }: next is the first open session and due its date; log[k] = { date, st: 'done' | 'skip' }
   exists for every k < next. Later sessions are projected from due with the template gaps, so doing a session late,
   moving it or catching up shifts everything after it. Until the first session is done or moved, due follows the block start. */

const isFlex = b => !!(b && b.flex);
function flexDays(b) { return b.sessions.filter(countable).map(s => s.day).sort((x, y) => x - y); }
const flexLen = b => flexDays(b).length;
const flexTotal = b => flexLen(b) * b.weeks;
/* Days of rest after the session at slot k, before the next one (the week wraps around). The rest belongs to the
   session itself, not to its slot: a session pulled forward or swapped takes its own rest along. */
function flexGap(b, k) {
  const d = flexDays(b), n = d.length;
  if (!n) return cyc(b);
  const i = (b.flex ? flexSrc(b, k) : k) % n;
  return i < n - 1 ? d[i + 1] - d[i] : cyc(b) - d[n - 1] + d[0];
}
function flexInit(b) { b.flex = { next: 0, due: b.start, moved: false, log: {} }; }
function flexDue(b) {
  const F = b.flex;
  if (F.next === 0 && !F.moved) { const d = flexDays(b); return addDays(b.start, d.length ? d[0] : 0); }
  return F.due;
}
/* Sessions of week w in sequence order. */
const flexSeq = (b, w) => weekSessions(b, w).filter(countable).slice().sort((x, y) => x.day - y.day);
/* Sessions can swap places in the sequence: perm[k] is the template position shown at slot k (missing = k itself). */
const flexSrc = (b, k) => { const p = b.flex.perm; return p && p[k] != null ? p[k] : k; };
function flexPos(b, src) {
  const p = b.flex.perm || {};
  for (const k in p) if (p[k] === src) return Number(k);
  return src;
}
function flexSwap(b, a, c) {
  const F = b.flex, sa = flexSrc(b, a), sc = flexSrc(b, c);
  F.perm = F.perm || {};
  F.perm[a] = sc; F.perm[c] = sa;
  [a, c].forEach(k => { if (F.perm[k] === k) delete F.perm[k]; });
}
/* Session at slot `from` moves to slot `to` (to < from); the ones in between move one slot back. dir -1 undoes it. */
function flexRotate(b, to, from, dir) {
  const F = b.flex, src = [];
  for (let j = to; j <= from; j++) src.push(flexSrc(b, j));
  const order = dir < 0 ? [...src.slice(1), src[0]] : [src[src.length - 1], ...src.slice(0, -1)];
  F.perm = F.perm || {};
  order.forEach((x, i) => { if (x === to + i) delete F.perm[to + i]; else F.perm[to + i] = x; });
}
function flexAt(b, k) {
  const n = flexLen(b);
  if (!n || k < 0 || k >= flexTotal(b)) return null;
  const src = flexSrc(b, k), w = Math.floor(src / n), s = flexSeq(b, w)[src % n];
  return s ? { w, s, k } : null;
}
function flexK(b, w, s) {
  const n = flexLen(b), i = flexSeq(b, w).findIndex(x => x.id === s.id);
  return i < 0 || !n ? -1 : flexPos(b, w * n + Math.min(i, n - 1));
}
function flexDate(b, k) {
  const F = b.flex;
  if (k < F.next) return F.log[k] ? F.log[k].date : flexDue(b);
  let date = flexDue(b);
  for (let j = F.next; j < k; j++) date = addDays(date, flexGap(b, j));
  return date;
}
function flexState(b, k) {
  const F = b.flex;
  if (k < F.next) return (F.log[k] || {}).st || 'done';
  const today = todayStr(), due = flexDue(b);
  if (k === F.next) return due < today ? 'missed' : due === today ? 'today' : 'next';
  return 'open';
}
const flexEnd = b => { const tot = flexTotal(b); return tot ? addDays(flexDate(b, tot - 1), 1) : blockEnd(b); };
const flexWd = date => `${t('d' + dayIdx(date))} ${dayDate(date)}`;

function flexMark(b, k, date) {
  const F = b.flex, at = flexAt(b, k);
  if (!at || k !== F.next) return false;
  F.log[k] = { date, st: 'done' };
  if (!isDone(date, at.s.id)) P.done.push({ date, sid: at.s.id, iid: null, entryId: null });
  F.next = k + 1; F.due = addDays(date, flexGap(b, k)); F.moved = true;
  return true;
}
function flexUnmark(b, k) {
  const F = b.flex, L = F.log[k], at = flexAt(b, k);
  if (!L || k !== F.next - 1) return false;
  if (at && L.st === 'done') P.done = P.done.filter(d => !(d.date === L.date && d.sid === at.s.id));
  if (L.swap != null) flexSwap(b, k, L.swap);
  if (L.ins != null) flexRotate(b, k, L.ins, -1);
  delete F.log[k]; F.next = k; F.due = L.date; F.moved = true;
  return true;
}
/* Skip the next session: the one after it takes its date (today at the earliest), everything after moves forward. */
function flexSkip(b) {
  const F = b.flex, today = todayStr(), due = flexDue(b);
  if (F.next >= flexTotal(b)) return;
  F.log[F.next] = { date: due, st: 'skip' };
  F.next++; F.due = due < today ? today : due; F.moved = true;
}
/* Doing a later session k on `date` instead of the next one:
   pull — k moves to the date, the sessions in between are dropped (skipped), all after k move forward;
   swap — k and the next session change places, so the next one comes later at k's place;
   ins — k moves to the date, nothing is dropped: the next session and all up to k move one place back. */
function flexDo(b, k, date, how) {
  const F = b.flex;
  if (how === 'ins') { const c = F.next; flexRotate(b, c, k, 1); if (flexMark(b, c, date)) F.log[c].ins = k; return; }
  if (how === 'pull') { flexContinue(b, k, date); flexMark(b, k, date); }
  else if (how === 'swap') { const c = F.next; flexSwap(b, c, k); if (flexMark(b, c, date)) F.log[c].swap = k; }
}
/* The earliest day a session can still be done on: the day of the last done or skipped one (or the block start). */
function flexMinDate(b) {
  const F = b.flex, L = F.next > 0 ? F.log[F.next - 1] : null;
  return L && L.date > b.start ? L.date : b.start;
}
/* Asks how to fit in a later session (ticked in the plan, or logged from the logbook); then() runs after any choice.
   The day may lie in the past (logged afterwards): the gaps then count from that day. Ticked in the plan (no date),
   the dialog asks for the day, today by default. */
function flexAsk(b, k, date, then) {
  const F = b.flex, cur = flexAt(b, F.next), a = flexAt(b, k);
  if (!cur || !a) return;
  const n = k - F.next, curL = sessLabel(cur.s), aL = sessLabel(a.s), today = todayStr(), lo = flexMinDate(b);
  const pick = !date, g = flexGap(b, k);
  const gapTxt = g === 0 ? t('fx_r0') : g === 1 ? t('fx_r1') : t('fx_rn', { n: g });
  let day = date || today;
  if (day < lo) day = lo;
  if (day > today && pick) day = today;
  const dlg = document.createElement('div');
  dlg.className = 'modal'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'fx-ask-t');
  const body = () => {
    const isToday = day === today, on = isToday ? t('fx_w_today') : t('fx_w_on', { date: flexWd(day) }), from = isToday ? t('fx_w_today') : flexWd(day);
    return `<h2 id="fx-ask-t">${esc(isToday ? t('fx_ask_t', { s: aL }) : t('fx_ask_tp', { s: aL, date: flexWd(day) }))}</h2>
    <p>${esc(t('fx_ask_p', { s: aL, date: flexWd(flexDate(b, k)), cur: curL, cdate: flexWd(flexDue(b)) }))} ${esc(t('fx_ask_gap', { s: aL, g: gapTxt }))}</p>
    ${pick ? `<label class="f"><span>${esc(t('fx_ask_day'))}</span><input type="date" class="fx-day" min="${lo}" max="${today}" value="${day}"></label>` : ''}
    ${n > 1 ? `<button type="button" class="btn fx-opt" data-fx="ins"><b>${esc(isToday ? t('fx_ins') : t('fx_ins_d', { date: flexWd(day) }))}</b><span>${esc(t('fx_ins_x', { s: aL, cur: curL, on, from }))}</span></button>` : ''}
    <button type="button" class="btn${n > 1 ? ' ghost' : ''} fx-opt" data-fx="pull"><b>${esc(isToday ? t('fx_pull') : t('fx_pull_d', { date: flexWd(day) }))}</b><span>${esc(t(n === 1 ? 'fx_pull_1' : 'fx_pull_n', { s: aL, cur: curL, n, on, from }))}</span></button>
    <button type="button" class="btn ghost fx-opt" data-fx="swap"><b>${esc(t('fx_swap', { cur: curL }))}</b><span>${esc(t('fx_swap_d', { s: aL, cur: curL, date: flexWd(flexDate(b, k)), on, from }))}</span></button>
    <div class="row"><button type="button" class="btn ghost small" data-fx="no">${esc(t(then ? 'fx_keep' : 'wz_cancel'))}</button></div>`;
  };
  dlg.innerHTML = `<div class="modal-box">${body()}</div>`;
  dlg.addEventListener('change', e => {
    if (!e.target.classList.contains('fx-day') || !e.target.value) return;
    day = e.target.value < lo ? lo : e.target.value > today ? today : e.target.value;
    dlg.querySelector('.modal-box').innerHTML = body();
    dlg.querySelector('.fx-day').focus();
  });
  const close = how => {
    dlg.remove(); document.removeEventListener('keydown', key);
    if (how !== 'no') { flexDo(b, k, day, how); toast(t('fx_done')); }
    savePlan(); render();
    if (then) then();
    if (how !== 'no') fbAsk(b, a.w, a.s, day);
  };
  const key = e => { if (e.key === 'Escape') close('no'); };
  dlg.addEventListener('click', e => {
    const x = e.target.closest('[data-fx]');
    if (x) close(x.dataset.fx); else if (e.target === dlg) close('no');
  });
  document.addEventListener('keydown', key);
  document.body.appendChild(dlg);
  dlg.querySelector('.fx-opt').focus();
}
/* Go on with session `to` on `date`. Sessions between the current one and `to` count as skipped;
   to === next means catching up on the missed session. */
function flexContinue(b, to, date) {
  const F = b.flex;
  const dates = [];
  for (let j = F.next; j < to; j++) dates.push([j, flexDate(b, j)]);
  dates.forEach(([j, d]) => { F.log[j] = { date: d < date ? d : date, st: 'skip' }; });
  F.next = to; F.due = date; F.moved = true;
}
/* Ticking a session in a flex block: the next one is simply done; a later one asks whether to pull it
   forward or swap it with the next one; only the last done or skipped one can be unticked.
   The next session ticked after its day counts on its planned day (it was probably done and just not ticked). */
function flexToggle(b, w, s) {
  const k = flexK(b, w, s), today = todayStr(), due = flexDue(b);
  if (k < 0) return;
  if (k === b.flex.next) flexMark(b, k, due < today ? due : today);
  else if (k > b.flex.next) { flexAsk(b, k, null); return; }
  else if (!flexUnmark(b, k)) { toast(t('fx_order')); return; }
  savePlan();
}

/* ---------- views ---------- */
function flexMissedHTML(b) {
  const F = b.flex, n = flexLen(b), tot = flexTotal(b), cur = flexAt(b, F.next);
  if (!cur) return '';
  let opts = '';
  for (let k = F.next; k < Math.min(tot, F.next + n); k++) {
    const a = flexAt(b, k);
    if (a) opts += `<option value="${k}">${esc(sessLabel(a.s))} · ${esc(t('week_n', { w: a.w + 1, n: b.weeks }))}${k === F.next ? ' · ' + esc(t('fx_catchup')) : ''}</option>`;
  }
  return `<div class="banner warn"><b>${esc(t('fx_missed', { s: sessLabel(cur.s), date: flexWd(flexDue(b)) }))}</b>
    <label class="f" style="width:100%"><span>${esc(t('fx_cont'))}</span><select class="fx-to">${opts}</select></label>
    <div class="row"><button type="button" class="btn small" data-act="fxgo" data-b="${b.id}">${esc(t('fx_today'))}</button></div>
    <span class="prefill">${esc(t('fx_missed_hint'))}</span></div>`;
}
function flexBannerHTML(b) {
  const F = b.flex, tot = flexTotal(b);
  if (!tot) return `<div class="banner">${esc(t('fx_banner_empty'))}</div>`;
  if (F.next >= tot) return `<div class="banner"><b>${esc(t('fx_finished'))}</b></div>`;
  const cur = flexAt(b, F.next), end = flexEnd(b);
  const late = end > blockEnd(b) ? `<span>${esc(t('fx_later', { date: dayDate(addDays(end, -1)), n: daysBetween(blockEnd(b), end) }))}</span>` : '';
  const head = `<div class="banner"><span class="lbl">${esc(t('fx_mode'))}</span>
    <span>${esc(t('fx_next', { s: sessLabel(cur.s), w: cur.w + 1 }))}</span>
    <div class="row"><button type="button" class="btn ghost small" data-act="fxskip" data-b="${b.id}">${esc(t('fx_skip'))}</button></div>
    <span class="prefill">${esc(t('fx_other_hint'))}</span>
    <label class="f" style="width:100%"><span>${esc(t('fx_move'))}</span><span class="hint">${esc(t('fx_move_hint'))}</span><input type="date" data-chg="fxdue" data-b="${b.id}" value="${flexDue(b)}"></label>${late}</div>`;
  return head + (flexState(b, F.next) === 'missed' ? flexMissedHTML(b) : '');
}
function flexWeekHTML(b, w) {
  const n = flexLen(b);
  const pills = { done: 'fx_st_done', skip: 'fx_st_skip', missed: 'fx_st_missed', today: 'today', next: 'fx_st_next' };
  /* Slots of this week in order; a swapped session shows at the slot it now has. */
  const row = (k, a) => {
    const date = flexDate(b, k), st = flexState(b, k);
    const pill = pills[st] ? ` <span class="pill${st === 'today' ? ' today' : ''}">${esc(t(st === 'done' && (b.flex.log[k] || {}).repl ? 'mt_repl_pill' : pills[st]))}</span>` : '';
    const gap = k < flexTotal(b) - 1 ? flexGap(b, k) : null;
    return `<div class="dayrow"><div class="dayhead"><span>${esc(flexWd(date))}${pill}</span>
      ${gap != null ? `<small>${esc(gap === 0 ? t('fx_gap0') : gap === 1 ? t('fx_gap1') : t('fx_gapn', { n: gap }))}</small>` : ''}</div>
      ${sessRowHTML(b, a.w, a.s)}</div>`;
  };
  let html = '';
  for (let k = w * n; k < (w + 1) * n; k++) { const a = flexAt(b, k); if (a) html += row(k, a); }
  /* A week with more sessions than the template: the extra ones share the last slot. */
  flexSeq(b, w).slice(n).forEach(s => { html += row(w * n + n - 1, { w, s }); });
  return html || hintP(t('fx_banner_empty'));
}
/* "Planned for today" for a flex block: the due session(s) or a rest day, the catch-up question when one was missed,
   skipping, and the next sessions to do instead. */
function flexTodayHTML(b) {
  const F = b.flex, today = todayStr(), due = flexDue(b), n = flexLen(b), tot = flexTotal(b);
  const head = `<div class="row" style="justify-content:space-between"><h2>${esc(t('today_title'))}</h2><span class="prefill">${esc(b.name)}</span></div>`;
  if (due < today) return `<div class="card">${head}${flexMissedHTML(b)}</div>`;
  let list = '', k = F.next;
  for (; k < tot && flexDate(b, k) === today; k++) { const a = flexAt(b, k); if (a) list += todaySessHTML(b, a.w, a.s); }
  const cur = flexAt(b, F.next);
  if (!list && cur) list = `<p class="prefill">${esc(t('fx_rest_today', { s: sessLabel(cur.s), date: flexWd(due) }))}</p>`;
  let other = '';
  for (let j = k; j < Math.min(tot, k + Math.max(n, 3)); j++) { const a = flexAt(b, j); if (a) other += `<div class="dayrow"><div class="dayhead"><span>${esc(flexWd(flexDate(b, j)))}</span></div>${sessRowHTML(b, a.w, a.s)}</div>`; }
  const skip = cur ? `<div class="row"><button type="button" class="btn ghost small" data-act="fxskip" data-b="${b.id}">${esc(t('fx_skip_s', { s: sessLabel(cur.s) }))}</button></div>` : '';
  return `<div class="card">${head}${list}${skip}
    ${other ? `<details class="wz-rules"><summary>${esc(t('fx_other'))}</summary>${hintP(t('fx_other_hint'))}${other}</details>` : ''}</div>`;
}
/* The running flex block (from its start until all sessions are done). */
const flexActive = day => P.blocks.find(b => isFlex(b) && b.flex.next < flexTotal(b) && b.start <= day);

Object.assign(ACTS, {
  fxgo(el) {
    const b = findBlock(el.dataset.b), sel = el.closest('.banner').querySelector('.fx-to');
    if (!b || !sel) return;
    flexContinue(b, Number(sel.value), todayStr()); savePlan(); render();
    toast(t('fx_done'));
  },
  fxskip(el) { const b = findBlock(el.dataset.b); if (!b) return; flexSkip(b); savePlan(); render(); toast(t('fx_skipped')); }
});
Object.assign(CHG, {
  fxdue(el) {
    const b = findBlock(el.dataset.b);
    if (!b || !el.value) return;
    b.flex.due = el.value; b.flex.moved = true; savePlan(); render();
  }
});

Object.assign(I18N.de, {
  fx_mode: 'Feste Abstände', fx_day: 'Tag {n}',
  fx_next: 'Nächste Einheit: {s} (Woche {w})', fx_move: 'Termin der nächsten Einheit', fx_move_hint: 'Alle folgenden Einheiten rücken mit.',
  fx_later: 'Der Block endet dadurch voraussichtlich am {date}, {n} Tage später als geplant.',
  fx_finished: 'Alle Einheiten dieses Blocks sind erledigt.', fx_banner_empty: 'Lege in Muster A Einheiten an. Ihre Tage legen Reihenfolge und Abstände fest.',
  fx_tpl_hint: 'Feste Abstände: Die Tage hier legen nur Reihenfolge und Abstände fest, nicht die Wochentage.',
  fx_missed: 'Verpasst: {s}, geplant am {date}', fx_cont: 'Wie geht es weiter?', fx_catchup: 'nachholen',
  fx_today: 'Ab heute so weitermachen', fx_missed_hint: 'Wählst du eine spätere Einheit, gelten die dazwischen als übersprungen. Alle folgenden Einheiten rücken entsprechend nach. Schon gemacht, aber nicht eingetragen? Hake die Einheit im Plan ab oder trage sie mit dem richtigen Datum ein, das geht auch mit späteren Einheiten.',
  fx_done: 'Plan angepasst', fx_order: 'Zurücknehmen geht nur bei der zuletzt erledigten oder übersprungenen Einheit.',
  fx_skip: 'Nächste Einheit überspringen', fx_skip_s: '{s} überspringen', fx_skipped: 'Übersprungen, alles danach rückt vor.',
  fx_other: 'Heute etwas anderes machen', fx_other_hint: 'Du kannst auch eine spätere Einheit abhaken oder eintragen. Dann fragt Edgework, ob sie vorgezogen, getauscht oder alles dazwischen übersprungen wird.',
  fx_rest_today: 'Heute ist Ruhetag. Als Nächstes: {s} am {date}',
  fx_ask_t: '{s} heute machen?', fx_ask_tp: '{s} am {date} gemacht?', fx_ask_day: 'Gemacht am', fx_w_today: 'heute', fx_w_on: 'am {date}', fx_ask_p: '{s} war für {date} geplant, als Nächstes steht {cur} ({cdate}) an.',
  fx_pull: 'Heute machen, dazwischen überspringen', fx_pull_d: 'Am {date}, dazwischen überspringen', fx_pull_1: '{cur} fällt weg. Alles nach {s} rückt nach vorne, die Abstände zählen ab {from}', fx_pull_n: 'Die {n} Einheiten dazwischen fallen weg (ab {cur}). Alles nach {s} rückt nach vorne, die Abstände zählen ab {from}',
  fx_swap: 'Mit {cur} tauschen', fx_swap_d: '{s} kommt {on} an die Stelle von {cur}, und {cur} rückt auf den Platz von {s}. Die folgenden Abstände zählen ab {from}',
  fx_keep: 'Nur eintragen, Plan nicht ändern',
  fx_ask_gap: 'Danach folgt die Pause, die zu {s} gehört: {g}.', fx_r0: 'keine, die nächste Einheit am selben Tag', fx_r1: 'die nächste Einheit am Folgetag', fx_rn: 'die nächste Einheit nach {n} Tagen',
  fx_ins: 'Heute vorziehen, Rest nach hinten', fx_ins_d: 'Auf {date} vorziehen, Rest nach hinten', fx_ins_x: '{s} kommt {on} dran, nichts fällt weg. {cur} und alles danach rücken um eine Einheit nach hinten, die Abstände zählen ab {from}',
  fx_st_done: 'erledigt', fx_st_skip: 'übersprungen', fx_st_missed: 'verpasst', fx_st_next: 'als Nächstes',
  fx_gap0: 'nächste am selben Tag', fx_gap1: 'nächste am Folgetag', fx_gapn: 'nächste nach {n} Tagen',
  fx_cycles: '{n} Durchgänge à {d} Tage', bf_cycle: 'Zyklus (Tage)', bf_cycle_hint: '3–14, Standard 7. Bei anderen Längen zählen „Wochen“ als Durchgänge.',
  bf_flex: 'Feste Abstände statt Wochentage', bf_flex_hint: 'Die Einheiten behalten Reihenfolge und Abstände. Verschiebst du eine, rücken alle folgenden mit.'
});
Object.assign(I18N.en, {
  fx_mode: 'Fixed gaps', fx_day: 'Day {n}',
  fx_next: 'Next session: {s} (week {w})', fx_move: 'Date of the next session', fx_move_hint: 'All following sessions move along.',
  fx_later: 'The block will now probably end on {date}, {n} days later than planned.',
  fx_finished: 'All sessions of this block are done.', fx_banner_empty: 'Add sessions in template A. Their days set order and gaps.',
  fx_tpl_hint: 'Fixed gaps: the days here only set order and gaps, not the weekdays.',
  fx_missed: 'Missed: {s}, planned for {date}', fx_cont: 'How do you want to go on?', fx_catchup: 'catch up',
  fx_today: 'Continue from today', fx_missed_hint: 'If you pick a later session, the ones in between count as skipped. All following sessions move accordingly. Already done but not logged? Tick the session in the plan or log it with the right date, later sessions included.',
  fx_done: 'Plan updated', fx_order: 'Only the last done or skipped session can be unticked.',
  fx_skip: 'Skip next session', fx_skip_s: 'Skip {s}', fx_skipped: 'Skipped, everything after moves forward.',
  fx_other: 'Do something else today', fx_other_hint: 'You can also tick or log a later session. Edgework then asks whether to pull it forward, swap it or skip the ones between.',
  fx_rest_today: 'Rest day today. Next: {s} on {date}',
  fx_ask_t: 'Do {s} today?', fx_ask_tp: 'Did {s} on {date}?', fx_ask_day: 'Done on', fx_w_today: 'today', fx_w_on: 'on {date}', fx_ask_p: '{s} was planned for {date}, next up is {cur} ({cdate}).',
  fx_pull: 'Do it today, skip the ones between', fx_pull_d: 'On {date}, skip the ones between', fx_pull_1: '{cur} is dropped. Everything after {s} moves forward, the gaps count from {from}', fx_pull_n: 'The {n} sessions in between are dropped (from {cur}). Everything after {s} moves forward, the gaps count from {from}',
  fx_swap: 'Swap with {cur}', fx_swap_d: '{s} takes the place of {cur} {on}, and {cur} moves to the place of {s}. The following gaps count from {from}',
  fx_keep: 'Just log it, keep the plan',
  fx_ask_gap: 'Then comes the rest that belongs to {s}: {g}.', fx_r0: 'none, the next session on the same day', fx_r1: 'the next session on the following day', fx_rn: 'the next session after {n} days',
  fx_ins: 'Pull forward to today, rest moves back', fx_ins_d: 'Pull forward to {date}, rest moves back', fx_ins_x: '{s} comes {on}, nothing is dropped. {cur} and everything after move back by one session, the gaps count from {from}',
  fx_st_done: 'done', fx_st_skip: 'skipped', fx_st_missed: 'missed', fx_st_next: 'next',
  fx_gap0: 'next on the same day', fx_gap1: 'next on the following day', fx_gapn: 'next after {n} days',
  fx_cycles: '{n} rounds of {d} days', bf_cycle: 'Cycle (days)', bf_cycle_hint: '3–14, default 7. Other lengths count weeks as rounds.',
  bf_flex: 'Fixed gaps instead of weekdays', bf_flex_hint: 'Sessions keep their order and gaps. Moving one moves all that follow.'
});
