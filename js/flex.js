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
/* Days from session k to session k + 1 (the week wraps around). */
function flexGap(b, k) {
  const d = flexDays(b), n = d.length;
  if (!n) return cyc(b);
  const i = k % n;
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
function flexAt(b, k) {
  const n = flexLen(b);
  if (!n || k < 0 || k >= flexTotal(b)) return null;
  const w = Math.floor(k / n), s = flexSeq(b, w)[k % n];
  return s ? { w, s, k } : null;
}
function flexK(b, w, s) {
  const n = flexLen(b), i = flexSeq(b, w).findIndex(x => x.id === s.id);
  return i < 0 || !n ? -1 : w * n + Math.min(i, n - 1);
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
  if (!L || L.st !== 'done' || k !== F.next - 1) return false;
  if (at) P.done = P.done.filter(d => !(d.date === L.date && d.sid === at.s.id));
  delete F.log[k]; F.next = k; F.due = L.date; F.moved = true;
  return true;
}
/* Go on with session `to` on `date`. Sessions between the current one and `to` count as skipped;
   to === next means catching up on the missed session. */
function flexContinue(b, to, date) {
  const F = b.flex;
  const dates = [];
  for (let j = F.next; j < to; j++) dates.push([j, flexDate(b, j)]);
  dates.forEach(([j, d]) => { F.log[j] = { date: d, st: 'skip' }; });
  F.next = to; F.due = date; F.moved = true;
}
/* Ticking a session in a flex block: only the next one can be ticked, only the last one unticked.
   A session ticked after its day counts on its planned day (it was probably done and just not ticked). */
function flexToggle(b, w, s) {
  const k = flexK(b, w, s), today = todayStr(), due = flexDue(b);
  if (k < 0) return;
  if (k === b.flex.next) flexMark(b, k, due < today ? due : today);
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
    <label class="f" style="width:100%"><span>${esc(t('fx_move'))}</span><span class="hint">${esc(t('fx_move_hint'))}</span><input type="date" data-chg="fxdue" data-b="${b.id}" value="${flexDue(b)}"></label>${late}</div>`;
  return head + (flexState(b, F.next) === 'missed' ? flexMissedHTML(b) : '');
}
function flexWeekHTML(b, w) {
  const n = flexLen(b);
  const pills = { done: 'fx_st_done', skip: 'fx_st_skip', missed: 'fx_st_missed', today: 'today', next: 'fx_st_next' };
  return flexSeq(b, w).map((s, i) => {
    const k = w * n + Math.min(i, n - 1), date = flexDate(b, k), st = flexState(b, k);
    const pill = pills[st] ? ` <span class="pill${st === 'today' ? ' today' : ''}">${esc(t(pills[st]))}</span>` : '';
    const gap = k < flexTotal(b) - 1 ? flexGap(b, k) : null;
    return `<div class="dayrow"><div class="dayhead"><span>${esc(flexWd(date))}${pill}</span>
      ${gap != null ? `<small>${esc(gap === 0 ? t('fx_gap0') : gap === 1 ? t('fx_gap1') : t('fx_gapn', { n: gap }))}</small>` : ''}</div>
      ${sessRowHTML(b, w, s)}</div>`;
  }).join('') || hintP(t('fx_banner_empty'));
}
/* "Planned for today" for a flex block: the due session(s), or the catch-up question when one was missed. */
function flexTodayHTML(b) {
  const F = b.flex, today = todayStr(), due = flexDue(b);
  const head = `<div class="row" style="justify-content:space-between"><h2>${esc(t('today_title'))}</h2><span class="prefill">${esc(b.name)}</span></div>`;
  if (due < today) return `<div class="card">${head}${flexMissedHTML(b)}</div>`;
  let list = '';
  for (let k = F.next; k < flexTotal(b) && flexDate(b, k) === today; k++) { const a = flexAt(b, k); if (a) list += todaySessHTML(b, a.w, a.s); }
  return list ? `<div class="card">${head}${list}</div>` : '';
}
/* The flex block whose next session is due today or overdue. */
const flexActive = day => P.blocks.find(b => isFlex(b) && b.flex.next < flexTotal(b) && flexDue(b) <= day && b.start <= day);

Object.assign(ACTS, {
  fxgo(el) {
    const b = findBlock(el.dataset.b), sel = el.closest('.banner').querySelector('.fx-to');
    if (!b || !sel) return;
    flexContinue(b, Number(sel.value), todayStr()); savePlan(); render();
    toast(t('fx_done'));
  }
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
  fx_today: 'Ab heute so weitermachen', fx_missed_hint: 'Wählst du eine spätere Einheit, gelten die dazwischen als übersprungen. Alle folgenden Einheiten rücken entsprechend nach.',
  fx_done: 'Plan angepasst', fx_order: 'Bei festen Abständen kannst du nur die nächste Einheit abhaken.',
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
  fx_today: 'Continue from today', fx_missed_hint: 'If you pick a later session, the ones in between count as skipped. All following sessions move accordingly.',
  fx_done: 'Plan updated', fx_order: 'With fixed gaps you can only tick off the next session.',
  fx_st_done: 'done', fx_st_skip: 'skipped', fx_st_missed: 'missed', fx_st_next: 'next',
  fx_gap0: 'next on the same day', fx_gap1: 'next on the following day', fx_gapn: 'next after {n} days',
  fx_cycles: '{n} rounds of {d} days', bf_cycle: 'Cycle (days)', bf_cycle_hint: '3–14, default 7. Other lengths count weeks as rounds.',
  bf_flex: 'Fixed gaps instead of weekdays', bf_flex_hint: 'Sessions keep their order and gaps. Moving one moves all that follow.'
});
