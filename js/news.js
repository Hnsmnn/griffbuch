'use strict';
/* "What's new": shown once after an update that brings new entries here, and on demand from the settings.
   Add a new release at the TOP of NEWS with the next id. Someone who opens the app for the first time sees nothing
   (all ids count as seen); the dev and the real app remember separately. */
const NEWS = [
  {
    id: 4, date: '2026-12-19',
    de: [
      ['Vorziehen, Rest nach hinten', 'Bei festen Abständen kannst du eine spätere Einheit vorziehen, ohne etwas zu überspringen: Alles, was eigentlich dran wäre, rückt nach hinten.'],
      ['Pausen gehören zur Einheit', 'Ziehst du eine Einheit vor oder tauschst sie, nimmt sie ihre eigene Pause mit, auch an einem Ruhetag.']
    ],
    en: [
      ['Pull forward, rest moves back', 'With fixed gaps you can pull a later session forward without skipping anything: everything that was due moves back.'],
      ['Rest belongs to the session', 'When you pull a session forward or swap it, it takes its own rest along, even on a rest day.']
    ]
  },
  {
    id: 3, date: '2026-12-19',
    de: [
      ['Rückmeldung nach Einheiten', 'Nach einer geplanten Einheit fragt Edgework kurz nach Anstrengung und Fingerschmerzen. Die automatische Steigerung passt sich an, bei zu hoher Belastung gibt es eine Warnung. Abschaltbar in den Einstellungen.'],
      ['Fingerlast', 'Aus deinen Rückmeldungen: die Belastung der letzten 7 Tage im Vergleich zu den 4 Wochen davor.'],
      ['Rückblick', 'Am Blockende: erledigte Einheiten, Tests und Grade, dazu Vorschläge für den nächsten Block, die du übernehmen, wieder ändern oder lassen kannst.'],
      ['Erhaltung', 'Einheiten aus den letzten Blöcken stehen zur Erinnerung im Block, ohne festen Tag und ganz optional. Welche, wählst du selbst.'],
      ['Ausdauertest und Lifts', 'Repeater-Test am Hangboard beim Test und Re-Test. Neue Griffart „Lift“ ohne Körpergewicht.'],
      ['Mehr Einheiten', 'Koordination & Flash, Board-Kraftausdauer, Onsight-Training, Rumpf, und eigene Einheiten aus deinem Plan.'],
      ['Board-Sync (Android)', 'Eine Helfer-App holt geschaffte Boulder aus Kilter, Tension und Moonboard und schickt sie an Edgework. Zu finden in den Einstellungen.'],
      ['Board-Fortschritt pro Session', 'Bei Board-Bouldern zeigen Niveau und Kletterpunkte jede Session einzeln, getrennt nach Board und Winkel. Der Winkel lässt sich beim Eintragen angeben.'],
      ['Einträge bearbeiten', 'Im Verlauf hat jeder Eintrag jetzt „Bearbeiten“.']
    ],
    en: [
      ['Feedback after sessions', 'After a planned session Edgework briefly asks for effort and finger pain. The automatic progression adapts, and you get a warning if the load is too high. Can be switched off in the settings.'],
      ['Finger load', 'From your feedback: the load of the last 7 days compared with the 4 weeks before.'],
      ['Review', 'At the end of a block: sessions done, tests and grades, plus proposals for the next block that you can apply, change again or leave.'],
      ['Maintenance', 'Sessions from the last blocks stay in the block as a reminder, on no fixed day and fully optional. You choose which.'],
      ['Endurance test and lifts', 'Repeater test on the hangboard at test and retest. New grip “Lift” without body weight.'],
      ['More sessions', 'Coordination & flash, board power endurance, onsight training, core, and your own sessions from your plan.'],
      ['Board sync (Android)', 'A helper app fetches sent boulders from Kilter, Tension and Moonboard and passes them to Edgework. See the settings.'],
      ['Board progress per session', 'For board boulders, level and climbing points show every session on its own, split by board and angle. You can enter the angle when logging.'],
      ['Edit entries', 'Every entry in the history now has “Edit”.']
    ]
  },
  {
    id: 2, date: '2026-12-19',
    de: [
      ['Timer', 'Satz und Wiederholung sind während des Laufs groß zu sehen. Deine Einstellungen bleiben auch nach dem Schließen der App erhalten.'],
      ['Board-Boulder', 'Unter Halle gibt es jetzt „Board“, mit Kilterboard, Moonboard und Tensionboard zur Auswahl. Bewertet wird wie am Fels.'],
      ['Campusboard', 'Im Plan mit Edgework als eigene Einheit: mit Füßen, Leitern, Max Reach, Doubles und Kraftausdauer, passend zum Block.'],
      ['Nachträglich eintragen', 'Bei festen Abständen kannst du Einheiten auch für vergangene Tage vorziehen oder tauschen. Die Abstände zählen dann ab diesem Tag.']
    ],
    en: [
      ['Timer', 'Set and rep are shown large while it runs. Your settings stay after closing the app.'],
      ['Board boulders', 'Under gym there is now “Board”, with Kilterboard, Moonboard and Tensionboard to pick. Graded like rock.'],
      ['Campus board', 'A session of its own in Plan with Edgework: feet-on, ladders, max reach, doubles and power endurance, matched to the block.'],
      ['Logging afterwards', 'With fixed gaps you can pull forward or swap sessions on past days too. The gaps then count from that day.']
    ]
  },
  {
    id: 1, date: '2026-12-03',
    de: [
      ['Neuer Name: Edgework', 'Griffbuch heißt jetzt Edgework. Deine Daten bleiben, wie sie sind.'],
      ['Plan mit Edgework', 'Im Plan beantwortest du ein paar Fragen und bekommst einen fertigen Block mit Einheiten, Übungen, Tests und Ruhetagen.'],
      ['Saison planen', 'Mehrere Blöcke auf ein Ziel hin: Kletterurlaub, Wettkampf oder Wintertraining, mit Leistungsphase und Tapering.'],
      ['Feste Abstände', 'Statt fester Wochentage nur Reihenfolge und Pausen. Einheiten lassen sich vorziehen, tauschen oder überspringen, der Plan rückt mit.'],
      ['App-Icon', 'In den Einstellungen: drei Motive und eine frei wählbare Farbe.'],
      ['Sicherung', 'Herunterladen oder teilen (z. B. per Mail) und eine Erinnerung, standardmäßig wöchentlich.']
    ],
    en: [
      ['New name: Edgework', 'Griffbuch is now called Edgework. Your data stays as it is.'],
      ['Plan with Edgework', 'Answer a few questions in the plan and get a ready block with sessions, exercises, tests and rest days.'],
      ['Plan a season', 'Several blocks towards a goal: a climbing trip, a competition or winter training, with a performance phase and taper.'],
      ['Fixed gaps', 'Instead of fixed weekdays only order and rests. Sessions can be pulled forward, swapped or skipped, and the plan moves along.'],
      ['App icon', 'In the settings: three designs and any colour you like.'],
      ['Backup', 'Download or share (e.g. by email), plus a reminder, weekly by default.']
    ]
  }
];
const NEWS_KEY = NS + '.newsSeen';
const newsLatest = () => (NEWS.length ? NEWS[0].id : 0);

function newsHTML(list) {
  return list.map(r => `<div class="news-rel"><div class="lbl">${esc(dayDate(r.date))}${r.date.slice(0, 4) !== todayStr().slice(0, 4) ? '.' + r.date.slice(0, 4) : ''}</div>
    <ul class="news-list">${(r[S.lang] || r.de).map(([h, d]) => `<li><b>${esc(h)}</b><span>${esc(d)}</span></li>`).join('')}</ul></div>`).join('');
}
function openNews(list, title) {
  const dlg = $('#newsdlg');
  $('#news-t').textContent = title;
  $('#news-body').innerHTML = newsHTML(list);
  dlg.hidden = false;
  $('#news-ok').focus();
}
function closeNews() {
  const dlg = $('#newsdlg');
  if (dlg.hidden) return false;
  dlg.hidden = true;
  try { localStorage.setItem(NEWS_KEY, String(newsLatest())); } catch (e) { }
  return true;
}
/* At startup: new entries since the last visit, but only for people who already used the app. */
function maybeShowNews() {
  let seen = null; try { seen = localStorage.getItem(NEWS_KEY); } catch (e) { }
  const used = state.entries.length || P.blocks.length || P.templates.length;
  if (seen == null && !used) { try { localStorage.setItem(NEWS_KEY, String(newsLatest())); } catch (e) { } return; }
  const fresh = NEWS.filter(r => r.id > (Number(seen) || 0));
  if (fresh.length) openNews(fresh, t('news_title'));
}
$('#news-ok').addEventListener('click', closeNews);
$('#newsdlg').addEventListener('click', ev => { if (ev.target.id === 'newsdlg') closeNews(); });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') closeNews(); });
$('#s-news').addEventListener('click', () => openNews(NEWS, t('news_all')));

Object.assign(I18N.de, { news_title: 'Neu in Edgework', news_all: 'Neuigkeiten', news_ok: 'Alles klar', news_show: 'Neuigkeiten anzeigen' });
Object.assign(I18N.en, { news_title: 'New in Edgework', news_all: 'What’s new', news_ok: 'Got it', news_show: 'Show what’s new' });
