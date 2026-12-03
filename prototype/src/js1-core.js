/* ---------- utils ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const uid = () => Math.random().toString(36).slice(2, 9);
const DAYS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
const DAYSL = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const hm = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const localIso = d => ymd(d) + 'T' + hm(d);
const parseLocal = s => { const m = String(s).match(/^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d))?/); return m ? new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : new Date(s); };
const sod = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const sameDay = (a, b) => ymd(a) === ymd(b);
const dayLabel = d => { const t = sod(new Date()); const diff = Math.round((sod(d) - t) / 864e5); if (diff === 0) return "aujourd'hui"; if (diff === 1) return 'demain'; if (diff === -1) return 'hier'; return DAYSL[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 4).replace(/\.$/, '') ; };
const fullDay = d => DAYSL[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
const durTxt = min => min < 60 ? min + ' min' : Math.floor(min / 60) + 'h' + (min % 60 ? pad(min % 60) : '');
const store = {
  get(k, def) { try { const v = localStorage.getItem('friyday:' + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem('friyday:' + k, JSON.stringify(v)); } catch (e) {} }
};
function toast(msg, ms) { const r = $('#toastRoot'); r.innerHTML = '<div class="toast" role="status">' + esc(msg) + '</div>'; clearTimeout(toast.t); toast.t = setTimeout(() => { r.innerHTML = ''; }, ms || 3200); }
function modal(html, onMount) {
  const r = $('#modalRoot');
  r.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><div class="mbox">' + html + '</div></div>';
  const m = r.firstChild;
  m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) closeModal(); });
  if (onMount) onMount(m.firstChild);
  const f = m.querySelector('input,select,textarea,button'); if (f) f.focus();
}
function closeModal() { $('#modalRoot').innerHTML = ''; }
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('#modalRoot').innerHTML) closeModal(); else if ($('#sheet').classList.contains('open')) toggleChat(false); } });

/* ---------- embedded real data ---------- */
const JEW = JSON.parse($('#d-jewish').textContent);
const BLOCKS = JEW.blocks.map(b => ({ start: parseLocal(b[0]), end: parseLocal(b[1]), label: cleanHolLabel(b[2]) }));
function cleanHolLabel(l) { if (l === 'Chabbat') return 'Chabbat'; const p = l.split(' / ').map(x => x.replace(/\s\d{4}$/, '').trim()); return Array.from(new Set(p)).join(' · '); }
const HOLS = JEW.hol.map(h => ({ date: h[0], title: h[1] }));
let SCHOOLS = JSON.parse($('#d-schools').textContent);
const short = s => (s.ecole || '').split(/\s[–-]\s|\s\(/)[0];

/* ---------- settings + state ---------- */
const DEFAULT_SETTINGS = {
  home: { label: '', lat: null, lon: null },
  margin: 5, dayStart: 8, dayEnd: 22,
  crit: { domaines: 'Sport + data/IA ; management du sport ; digital/IA ; journalisme sportif', formats: 'Bachelor, certificat court, cours en ligne ; idéalement avec stages', pays: 'Suisse et Israël en priorité ; Espagne ou ailleurs possible', langues: 'Français ou anglais', budget: 10000, rentree: 'Septembre 2027' }
};
const S = Object.assign({}, DEFAULT_SETTINGS, store.get('settings', {}));
S.crit = Object.assign({}, DEFAULT_SETTINGS.crit, S.crit || {});
const saveSettings = () => store.set('settings', S);
const HOME_FALLBACK = { label: 'Eaux-Vives (adresse à saisir dans Réglages)', lat: 46.2009, lon: 6.1609 };
const home = () => (S.home && S.home.lat ? S.home : HOME_FALLBACK);

const st = {
  view: 'home', calMode: 'week', calRef: sod(new Date()), srcOn: { google: true, mci: true, icloud: true },
  mailAcc: 'all', mailCat: 'prio', mailSel: null, mailQuery: '', mailHits: null,
  proposals: store.get('proposals', []), created: store.get('created', []), mailState: store.get('mailState', {}),
  apps: store.get('apps', {}), chat: store.get('chat', [])
};
const persist = () => { store.set('proposals', st.proposals); store.set('created', st.created); store.set('mailState', st.mailState); store.set('apps', st.apps); store.set('chat', st.chat.slice(-60)); };

/* ---------- calendars ---------- */
const CALS = { google: 'Google Agenda', mci: 'Outlook MCI', icloud: 'iCloud' };
function D(off, h, m) { const d = addD(sod(new Date()), off); d.setHours(h, m || 0, 0, 0); return d; }
function sampleEvents() {
  const E = (off, h, m, dur, title, cal, loc, note) => ({ id: 's' + off + '-' + h + '-' + m, title, cal, start: D(off, h, m), end: new Date(D(off, h, m).getTime() + dur * 60000), loc: loc || '', note: note || '', sample: true });
  const list = [
    E(-3, 9, 0, 60, 'Réunion équipe MCI', 'mci', 'Bureau MCI Sport'), E(-3, 14, 0, 120, 'Bloc dossier écoles', 'google'), E(-3, 19, 0, 90, 'Salle', 'icloud'),
    E(-2, 10, 0, 120, 'Visite club partenaire', 'mci'), E(-2, 18, 0, 60, 'Appel parents', 'icloud'),
    E(-1, 9, 0, 30, 'Stand-up MCI', 'mci'), E(-1, 13, 0, 60, 'Déjeuner', 'google', 'Place du Molard, Genève'), E(-1, 17, 0, 90, 'Foot', 'icloud', 'Centre sportif du Bout-du-Monde, Genève'),
    E(0, 9, 30, 60, 'Call Clément Michon', 'mci', 'Teams', 'Point clubs semaine prochaine'), E(0, 12, 30, 60, 'Déjeuner avec Noam', 'google', 'Place du Molard, Genève'),
    E(0, 14, 0, 60, 'Rdv conseiller banque', 'google', 'Rue du Rhône 50, Genève'), E(0, 16, 0, 60, 'Webinaire portes ouvertes', 'google', 'En ligne'), E(0, 19, 0, 90, 'Foot', 'icloud', 'Centre sportif du Bout-du-Monde, Genève'),
    E(1, 9, 0, 30, 'Stand-up MCI', 'mci'), E(1, 13, 0, 60, 'Point hebdo MCI', 'mci', 'Bureau MCI Sport'),
    E(2, 11, 0, 90, 'Brunch famille', 'icloud', 'Carouge, Genève'), E(2, 15, 0, 120, 'Bloc dossier écoles', 'google'),
    E(3, 10, 0, 120, 'Visite club partenaire', 'mci', 'Stade de Genève, Lancy'), E(3, 18, 30, 60, 'Salle', 'icloud'),
    E(4, 9, 0, 30, 'Stand-up MCI', 'mci'), E(4, 12, 0, 60, 'Déjeuner Clément', 'mci', 'Plainpalais, Genève'),
    E(5, 14, 0, 60, 'Coiffeur', 'icloud', 'Rue de la Servette 20, Genève'), E(6, 10, 0, 60, 'Réunion équipe MCI', 'mci'),
    E(8, 9, 30, 60, 'Call partenaires', 'mci'), E(9, 19, 0, 90, 'Foot', 'icloud', 'Centre sportif du Bout-du-Monde, Genève'), E(11, 10, 0, 120, 'Bloc dossier écoles', 'google')
  ];
  return list.filter(e => !inBlock(e.start, e.end));
}
const SAMPLE_EVENTS = sampleEvents();
function allEvents() {
  const made = st.created.map(e => Object.assign({}, e, { start: parseLocal(e.start), end: parseLocal(e.end) }));
  return SAMPLE_EVENTS.concat(made).sort((a, b) => a.start - b.start);
}
function eventsBetween(a, b, all) { return allEvents().filter(e => e.end > a && e.start < b && (all || st.srcOn[e.cal])); }
function inBlock(a, b) { return BLOCKS.find(x => a < x.end && b > x.start) || null; }
function blocksBetween(a, b) { return BLOCKS.filter(x => x.end > a && x.start < b); }
function nextBlock(from) { return BLOCKS.find(x => x.end > from) || null; }

/* free-slot finder: 8h-22h, not on chabbat/yom tov, not over events or pending proposals, not in the past */
function findSlots(durMin, from, to, max, opts) {
  opts = opts || {};
  const out = []; const now = new Date(); now.setMinutes(Math.ceil(now.getMinutes() / 15) * 15, 0, 0);
  const busy = allEvents().map(e => [e.start, e.end]).concat(st.proposals.filter(p => p.status === 'pending').map(p => [parseLocal(p.start), parseLocal(p.end)]));
  for (let d = sod(from); d <= to && out.length < (max || 5); d = addD(d, 1)) {
    let t = new Date(d); t.setHours(opts.minHour || S.dayStart, 0, 0, 0);
    const end = new Date(d); end.setHours(S.dayEnd, 0, 0, 0);
    if (t < now) t = new Date(Math.max(t, now));
    let found = 0;
    while (t.getTime() + durMin * 60000 <= end.getTime() && out.length < (max || 5)) {
      const e = new Date(t.getTime() + durMin * 60000);
      const clash = busy.find(b => t < b[1] && e > b[0]) || inBlock(t, e);
      if (clash) { t = new Date(Math.max(t.getTime() + 15 * 60000, (clash.end || clash[1]).getTime())); continue; }
      out.push({ start: new Date(t), end: e }); found++;
      if (opts.perDay && found >= opts.perDay) break;
      t = new Date(e.getTime() + 60 * 60000);
    }
  }
  return out;
}

/* ---------- proposals (nothing is written without a click) ---------- */
function propose(p) {
  const pr = Object.assign({ id: 'p' + uid(), status: 'pending', cal: 'google', createdAt: localIso(new Date()) }, p);
  if (pr.start instanceof Date) pr.start = localIso(pr.start);
  if (pr.end instanceof Date) pr.end = localIso(pr.end);
  st.proposals.push(pr); persist(); refresh(); return pr;
}
function proposalWarn(p) {
  const a = parseLocal(p.start), b = parseLocal(p.end);
  const bl = inBlock(a, b);
  if (bl) return 'Ça tombe pendant ' + bl.label + ' (' + fullDay(bl.start) + ' ' + hm(bl.start) + ' → ' + fullDay(bl.end) + ' ' + hm(bl.end) + ').';
  if (a.getHours() < S.dayStart || b.getHours() + b.getMinutes() / 60 > S.dayEnd) return 'Hors de ta plage ' + S.dayStart + 'h–' + S.dayEnd + 'h.';
  return '';
}
function acceptProposal(id) {
  const p = st.proposals.find(x => x.id === id); if (!p) return;
  const w = proposalWarn(p); if (w) { toast(w + ' Modifie le créneau.'); return; }
  p.status = 'accepted';
  if (p.kind === 'status') { st.apps[p.schoolId] = p.newStatus; toast('Suivi mis à jour : ' + p.newStatus); }
  else { st.created.push({ id: 'c' + uid(), title: p.title, cal: p.cal, start: p.start, end: p.end, loc: p.loc || '', note: p.note || '', fromProposal: p.id }); toast('Ajouté à ' + CALS[p.cal] + ' (simulé dans le prototype).'); }
  if (p.mailId) { st.mailState[p.mailId] = Object.assign({}, st.mailState[p.mailId], { task: true }); }
  persist(); refresh();
}
function refuseProposal(id) { const p = st.proposals.find(x => x.id === id); if (!p) return; p.status = 'refused'; persist(); refresh(); toast('Refusé. Je ne le reproposerai pas.'); }
function editProposal(id) {
  const p = st.proposals.find(x => x.id === id); if (!p) return;
  if (p.kind === 'status') { modal('<h2 class="sg" style="margin:0">Modifier le statut</h2><select class="f" id="mSt">' + APP_STATUSES.map(s => '<option' + (s === p.newStatus ? ' selected' : '') + '>' + esc(s) + '</option>').join('') + '</select><div class="row"><button class="btn ok" id="mOk">Valider</button><button class="btn" data-close>Annuler</button></div>', b => { $('#mOk', b).onclick = () => { p.newStatus = $('#mSt', b).value; persist(); closeModal(); acceptProposal(p.id); }; }); return; }
  const a = parseLocal(p.start), b2 = parseLocal(p.end);
  modal('<h2 class="sg" style="margin:0">Modifier avant de valider</h2>' +
    '<label class="l" for="mT">Quoi</label><input class="f" id="mT" value="' + esc(p.title) + '">' +
    '<div class="row"><div style="flex:1"><label class="l" for="mD">Jour</label><input class="f" type="date" id="mD" value="' + ymd(a) + '"></div>' +
    '<div style="flex:1"><label class="l" for="mS">Début</label><input class="f" type="time" id="mS" value="' + hm(a) + '"></div>' +
    '<div style="flex:1"><label class="l" for="mE">Fin</label><input class="f" type="time" id="mE" value="' + hm(b2) + '"></div></div>' +
    '<label class="l" for="mC">Calendrier</label><select class="f" id="mC">' + Object.keys(CALS).map(k => '<option value="' + k + '"' + (k === p.cal ? ' selected' : '') + '>' + CALS[k] + '</option>').join('') + '</select>' +
    '<p class="small muted" id="mW" style="margin:4px 0 0"></p>' +
    '<div class="row"><button class="btn ok" id="mOk">Valider avec ces changements</button><button class="btn" id="mFree">Autre créneau libre</button><button class="btn" data-close>Annuler</button></div>', box => {
      const upd = () => { const t = { start: $('#mD', box).value + 'T' + $('#mS', box).value, end: $('#mD', box).value + 'T' + $('#mE', box).value }; $('#mW', box).textContent = proposalWarn(t); };
      ['#mD', '#mS', '#mE'].forEach(s => $(s, box).addEventListener('input', upd)); upd();
      $('#mFree', box).onclick = () => { const dur = Math.max(15, (parseLocal(p.end) - parseLocal(p.start)) / 60000); const after = parseLocal($('#mD', box).value + 'T' + $('#mE', box).value); const s = findSlots(dur, after, addD(after, 14), 1, {})[0]; if (s) { $('#mD', box).value = ymd(s.start); $('#mS', box).value = hm(s.start); $('#mE', box).value = hm(s.end); upd(); } };
      $('#mOk', box).onclick = () => { p.title = $('#mT', box).value.trim() || p.title; p.start = $('#mD', box).value + 'T' + $('#mS', box).value; p.end = $('#mD', box).value + 'T' + $('#mE', box).value; p.cal = $('#mC', box).value; const w = proposalWarn(p); if (w) { $('#mW', box).textContent = w; return; } persist(); closeModal(); acceptProposal(p.id); };
    });
}
function propHTML(p, compact) {
  const a = parseLocal(p.start), b = parseLocal(p.end);
  const when = p.kind === 'status' ? 'Suivi candidature → ' + esc(p.newStatus) : esc(fullDay(a)) + ' · ' + hm(a) + '–' + hm(b) + ' · ' + esc(CALS[p.cal]);
  const stTxt = p.status === 'accepted' ? '<span class="pill p-ecole">Validé</span>' : p.status === 'refused' ? '<span class="pill p-hidden">Refusé</span>' : '';
  return '<div class="' + (compact ? 'prop' : 'card') + '" data-prop="' + esc(p.id) + '">' + (compact ? '' : '<span class="k">PROPOSITION · À VALIDER</span>') +
    '<b>' + esc(p.title) + '</b><span class="small muted" style="font-weight:700">' + when + (p.why ? ' · ' + esc(p.why) : '') + '</span>' +
    (p.status === 'pending' ? '<div class="row"><button class="btn ok sm" data-act="acc">Valider</button><button class="btn sm" data-act="edit">Modifier</button><button class="btn sm ghost" data-act="ref">Refuser</button></div>' : stTxt) + '</div>';
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const host = b.closest('[data-prop]'); if (!host) return;
  const id = host.dataset.prop; const a = b.dataset.act;
  if (a === 'acc') acceptProposal(id); else if (a === 'edit') editProposal(id); else if (a === 'ref') refuseProposal(id);
});
