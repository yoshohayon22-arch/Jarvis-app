/* ---------- sample mails ---------- */
const CAT = { mci: 'MCI Sport', ecole: 'École', rdv: 'Rdv & dates', admin: 'Admin perso', hidden: 'Masqué' };
const CATORDER = { mci: 0, ecole: 1, rdv: 2, admin: 3, hidden: 9 };
const APP_STATUSES = ['À envoyer', 'Envoyée', 'Réponse reçue', 'Acceptée', 'Refusée'];
function sampleMails() {
  const s1 = SCHOOLS[0] || { ecole: 'École A', id: '' }, s2 = SCHOOLS[1] || { ecole: 'École B', id: '' };
  const M = (id, cat, acc, from, offH, subject, sum, todo, body, extra) => Object.assign({ id, cat, acc, from, date: new Date(Date.now() - offH * 3600e3), subject, sum, todo, body }, extra || {});
  const dl = addD(sod(new Date()), 12);
  return [
    M('m1', 'mci', 'outlook', 'Clément Michon', 22, 'Planning clubs — tes dispos ?', 'Clément cale les visites clubs de la semaine prochaine. Il veut tes créneaux avant vendredi.', 'Lui envoyer 2–3 créneaux. T\'es en retard d\'un jour.',
      'Salut,\n\nOn cale les visites clubs pour la semaine prochaine. Tu peux m\'envoyer tes dispos (2-3 créneaux) d\'ici vendredi ?\n\nMerci\nClément', { task: { title: 'Répondre à Clément (créneaux clubs)', dur: 15, cal: 'mci' }, replyTo: 'Clément' }),
    M('m2', 'mci', 'outlook', 'Club partenaire', 30, 'Visuels saison : validation avant lundi', 'Le club attend ta validation des visuels de la saison.', 'Valider ou commenter les visuels avant lundi.',
      'Bonjour,\n\nVous trouverez les visuels pour la saison. Merci de nous faire un retour avant lundi.\n\nCordialement', { task: { title: 'Valider les visuels du club', dur: 60, cal: 'mci' } }),
    M('m3', 'ecole', 'gmail', 'Admissions · ' + short(s1), 2, 'Votre candidature : pièce manquante (exemple)', 'Il manque ta lettre de motivation pour compléter le dossier.', 'Envoyer la lettre de motivation avant le ' + dl.getDate() + ' ' + MONTHS[dl.getMonth()] + '.',
      'Bonjour,\n\nVotre dossier est incomplet : merci de nous transmettre votre lettre de motivation avant le ' + fullDay(dl) + '.\n\nService des admissions\n\n[Mail d\'exemple généré pour le prototype]', { task: { title: 'Lettre de motivation · ' + short(s1), dur: 120, cal: 'google' }, schoolId: s1.id, statusHint: 'Réponse reçue' }),
    M('m4', 'ecole', 'gmail', short(s2), 50, 'Séance d\'information en ligne (exemple)', 'Invitation à une séance d\'info en ligne sur le programme.', 'Décider si tu y vas. Je peux l\'ajouter à l\'agenda.',
      'Bonjour,\n\nNous organisons une séance d\'information en ligne sur nos programmes. Inscription via notre site.\n\n[Mail d\'exemple généré pour le prototype]', { task: { title: 'Séance d\'info · ' + short(s2), dur: 60, cal: 'google' }, schoolId: s2.id }),
    M('m5', 'rdv', 'gmail', 'Cabinet dentaire', 70, 'Confirmation de votre rendez-vous lundi 10:00', 'Rdv confirmé lundi à 10:00, Rue de la Terrassière 12.', 'L\'ajouter à l\'agenda.',
      'Bonjour,\n\nNous vous confirmons votre rendez-vous lundi à 10h00.\nAdresse : Rue de la Terrassière 12, 1207 Genève.\n\nCabinet dentaire', { address: 'Rue de la Terrassière 12, 1207 Genève', event: { dayOfWeek: 1, h: 10, m: 0, dur: 45, title: 'Dentiste', cal: 'icloud' } }),
    M('m6', 'admin', 'gmail', 'Opérateur mobile', 96, 'Votre facture de novembre : 59.90 CHF', 'Facture de 59.90 CHF à payer avant le 20.', 'Payer avant le 20.', 'Bonjour,\n\nVotre facture de 59.90 CHF est disponible. Échéance : le 20 du mois.\n', { task: { title: 'Payer facture mobile (59.90 CHF)', dur: 15, cal: 'icloud' } }),
    M('m7', 'admin', 'gmail', 'Assurance maladie', 120, 'Décompte de prestations', 'Nouveau décompte disponible. Rien à payer.', 'Rien. Juste à archiver.', 'Bonjour,\n\nUn nouveau décompte est disponible dans votre espace client.\n'),
    M('m8', 'hidden', 'gmail', 'Newsletter sport', 5, '-30% ce week-end seulement', 'Pub.', '', 'Promo.'),
    M('m9', 'hidden', 'outlook', 'Webinar marketing', 26, 'Les 10 tendances du sport business', 'Newsletter.', '', 'Newsletter.'),
    M('m10', 'hidden', 'gmail', 'Appli de running', 40, 'Ton récap de la semaine', 'Notification.', '', 'Récap.')
  ];
}
let MAILS = sampleMails();
const mailDone = m => !!(st.mailState[m.id] && (st.mailState[m.id].task || st.mailState[m.id].replied));
function prioMails() { return MAILS.filter(m => m.cat !== 'hidden').sort((a, b) => (mailDone(a) - mailDone(b)) || (CATORDER[a.cat] - CATORDER[b.cat]) || (b.date - a.date)); }

function proposeFromMail(m) {
  if (m.event) {
    let d = sod(new Date()); for (let i = 1; i < 8; i++) { const x = addD(d, i); if (x.getDay() === m.event.dayOfWeek) { d = x; break; } }
    const a = new Date(d); a.setHours(m.event.h, m.event.m, 0, 0);
    return propose({ title: m.event.title, start: a, end: new Date(a.getTime() + m.event.dur * 60000), cal: m.event.cal, loc: m.address || '', mailId: m.id, why: 'tiré du mail « ' + m.subject + ' »' });
  }
  const t = m.task || { title: m.subject, dur: 30, cal: 'google' };
  const slot = findSlots(t.dur, new Date(), addD(new Date(), 21), 1)[0];
  if (!slot) { toast('Aucun créneau libre dans les 3 semaines.'); return null; }
  return propose({ title: t.title, start: slot.start, end: slot.end, cal: t.cal, mailId: m.id, why: 'premier créneau libre' });
}

/* ---------- HOME : Ta journée ---------- */
function nextEvent() { const now = new Date(); return allEvents().find(e => e.start > now) || allEvents().find(e => e.end > now); }
function curEvent() { const now = new Date(); return allEvents().find(e => e.start <= now && e.end > now); }
function friydaySays() {
  const now = new Date(); const today = eventsBetween(sod(now), addD(sod(now), 1), true);
  const late = prioMails().filter(m => !mailDone(m) && m.todo && (now - m.date) > 18 * 3600e3);
  const pend = st.proposals.filter(p => p.status === 'pending').length;
  const parts = [];
  parts.push(today.length ? today.length + ' rdv aujourd\'hui.' : 'Rien dans l\'agenda aujourd\'hui.');
  if (late.length) parts.push(late.length === 1 ? 'Un mail traîne : ' + late[0].from + '. Fais-le maintenant.' : late.length + ' mails traînent. ' + late[0].from + ' d\'abord.');
  if (pend) parts.push(pend + ' truc' + (pend > 1 ? 's' : '') + ' à valider.');
  const bl = nextBlock(now); if (bl && bl.start - now < 36 * 3600e3 && bl.start > now) parts.push(bl.label + ' ' + dayLabel(bl.start) + ' à ' + hm(bl.start) + '. Rien de calé après.');
  return parts.join(' ');
}
function renderHome() {
  const now = new Date(); const nx = nextEvent();
  let count = '—', nxt = 'Rien de prévu.';
  const cur = curEvent();
  if (nx) { const mins = Math.round((nx.start - now) / 60000); nxt = 'Prochain · ' + nx.title + ' ' + (sameDay(nx.start, now) ? 'à ' : dayLabel(nx.start) + ' ') + hm(nx.start); if (cur) nxt = 'En ce moment · ' + cur.title + ' jusqu\'à ' + hm(cur.end) + '. ' + nxt; count = mins <= 0 ? 'en cours' : mins < 60 ? mins + ' min' : Math.floor(mins / 60) + 'h' + pad(mins % 60); }
  const today = eventsBetween(sod(now), addD(sod(now), 1), true);
  const bl = nextBlock(now);
  const pend = st.proposals.filter(p => p.status === 'pending');
  const mails = prioMails().filter(m => !mailDone(m)).slice(0, 4);
  const dls = schoolDeadlines().slice(0, 3);
  $('#v-home').innerHTML = '<div class="bento">' +
    '<div class="tile hero"><div class="t"><span>TA JOURNÉE · ' + esc(fullDay(now).toUpperCase()) + '</span><span id="aiDot"></span></div>' +
      '<div><div style="font:700 15px Manrope,sans-serif;color:#B3ADA6">' + esc(nxt) + '</div><div class="count">' + esc(count) + '</div></div>' +
      '<p class="say">' + esc(friydaySays()) + '</p>' +
      '<div class="row">' + (mails[0] && mails[0].replyTo ? '<button class="btn ok" data-go="draft" data-id="' + mails[0].id + '">Répondre à ' + esc(mails[0].replyTo) + '</button>' : '') +
      (nx && nx.loc && !/teams|en ligne|bureau/i.test(nx.loc) ? '<button class="btn" style="background:#262321;color:#fff" data-go="trip" data-to="' + esc(nx.loc) + '" data-at="' + localIso(nx.start) + '">Comment j\'y vais ?</button>' : '') + '</div></div>' +
    '<div class="tile" style="grid-row:span 2"><div class="t"><span>AGENDA · AUJOURD\'HUI</span><button class="btn sm" data-go="agenda">Semaine</button></div>' +
      (today.length ? today.map(e => '<button class="ag-item c-' + e.cal + '" style="border:0;text-align:left;width:100%" data-ev="' + esc(e.id) + '"><span class="h">' + hm(e.start) + '</span><span><b>' + esc(e.title) + '</b><span>' + esc(CALS[e.cal]) + (e.loc ? ' · ' + esc(e.loc) : '') + '</span></span></button>').join('') : '<p class="empty">Journée libre.</p>') + '</div>' +
    '<div class="tile shabt"><div class="t"><span>' + (bl ? esc(bl.label.toUpperCase()) : 'CHABBAT') + '</span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFD27A" stroke-width="1.8" aria-hidden="true"><path d="M8 22V11h3v11M13 22V11h3v11"/><path d="M9.5 8c-1-1-1-2.5 0-4 1 1.5 1 3 0 4zM14.5 8c-1-1-1-2.5 0-4 1 1.5 1 3 0 4z"/></svg></div>' +
      (bl ? (bl.start <= now ? '<div class="big">en cours</div><div class="small" style="color:#DAD6F7;font-weight:700">Fin ' + esc(dayLabel(bl.end)) + ' ' + hm(bl.end) + '</div>' : '<div class="big">' + esc(DAYS[bl.start.getDay()]) + ' ' + hm(bl.start) + '</div><div class="small" style="color:#DAD6F7;font-weight:700">→ ' + esc(DAYS[bl.end.getDay()]) + ' ' + hm(bl.end) + ' · ' + esc(fullDay(bl.start)) + '. Agenda bloqué.</div>') : '<p>Pas de données.</p>') +
      '<div class="small" style="color:#C7C2F0">Horaires Hebcal · Genève</div></div>' +
    '<div class="tile"><div class="t"><span>ÉCOLES · DATES LIMITES</span><button class="btn sm" data-go="ecoles">Voir</button></div>' +
      (dls.length ? dls.map(x => '<div style="display:flex;align-items:baseline;gap:10px"><span class="sg" style="white-space:nowrap;font-size:' + (x === dls[0] ? 34 : 18) + 'px;font-weight:700;color:var(--accink)">J-' + x.days + '</span><span class="small" style="font-weight:700">' + esc(x.label) + '</span></div>').join('') : '<p class="empty">Aucune date limite 2027 publiée pour l\'instant. Je surveille.</p>') + '</div>' +
    '<div class="tile span2"><div class="t"><span>MAILS PRIORITAIRES</span><button class="btn sm" data-go="mail">Boîte</button></div>' +
      (mails.length ? mails.map(m => '<button class="mrow" data-mail="' + m.id + '"><span class="pill p-' + m.cat + '">' + esc(CAT[m.cat]) + '</span><span class="s">' + esc(m.subject) + '</span><span class="small muted" style="font-weight:700">' + esc(m.from) + '</span></button>').join('') : '<p class="empty">Rien d\'urgent. Propre.</p>') + '</div>' +
    '<div class="tile span2 valt"><div class="t"><span>À VALIDER</span><span>' + pend.length + '</span></div>' +
      (pend.length ? pend.slice(0, 3).map(p => propHTML(p, true)).join('') : '<p class="empty" style="color:var(--accsofti)">Rien en attente. Ouvre un mail et fais « Créer la tâche », ou demande-moi « trouve-moi 2h cette semaine ».</p>') + '</div>' +
  '</div>';
}
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g) { const k = g.dataset.go;
    if (k === 'draft') { st.mailSel = g.dataset.id; show('mail'); askDraft(MAILS.find(m => m.id === g.dataset.id)); }
    else if (k === 'trip') { goTrip(g.dataset.to, g.dataset.at ? parseLocal(g.dataset.at) : null); }
    else show(k); return; }
  const mm = e.target.closest('[data-mail]'); if (mm) { st.mailSel = mm.dataset.mail; show('mail'); return; }
  const ev = e.target.closest('[data-ev]'); if (ev) { const x = allEvents().find(z => z.id === ev.dataset.ev); if (x) eventModal(x); }
});
function eventModal(x) {
  modal('<span class="pill p-' + (x.cal === 'mci' ? 'mci' : x.cal === 'google' ? 'rdv' : 'admin') + '" style="align-self:flex-start">' + esc(CALS[x.cal]) + '</span><h2 class="sg" style="margin:0">' + esc(x.title) + '</h2><p style="margin:0;font-weight:700">' + esc(fullDay(x.start)) + ' · ' + hm(x.start) + '–' + hm(x.end) + '</p>' + (x.loc ? '<p class="muted" style="margin:0">' + esc(x.loc) + '</p>' : '') + (x.note ? '<p style="margin:0">' + esc(x.note) + '</p>' : '') +
    '<div class="row">' + (x.loc && !/teams|en ligne|bureau/i.test(x.loc) ? '<button class="btn ok" id="mTrip">Comment j\'y vais ?</button>' : '') + '<button class="btn" data-close>Fermer</button></div>', b => { const t = $('#mTrip', b); if (t) t.onclick = () => { closeModal(); goTrip(x.loc, x.start); }; });
}

/* ---------- MAIL view ---------- */
function mailList() {
  let l = MAILS.filter(m => st.mailAcc === 'all' || m.acc === st.mailAcc);
  if (st.mailHits) l = l.filter(m => st.mailHits.includes(m.id));
  else if (st.mailCat === 'prio') l = l.filter(m => m.cat !== 'hidden'); else l = l.filter(m => m.cat === st.mailCat);
  return l.sort((a, b) => (mailDone(a) - mailDone(b)) || (CATORDER[a.cat] - CATORDER[b.cat]) || (b.date - a.date));
}
function renderMail() {
  const cnt = c => MAILS.filter(m => (st.mailAcc === 'all' || m.acc === st.mailAcc) && (c === 'prio' ? m.cat !== 'hidden' : m.cat === c)).length;
  const list = mailList(); if (!st.mailSel || !MAILS.find(m => m.id === st.mailSel)) st.mailSel = (list[0] || {}).id;
  const m = MAILS.find(x => x.id === st.mailSel);
  const fb = (k, label, dot, on) => '<button class="fb' + (on ? ' on' : '') + '" data-mf="' + k + '"><span>' + (dot ? '<i style="background:' + dot + '"></i>' : '') + esc(label) + '</span><span class="sg small">' + (k.startsWith('acc:') ? '' : cnt(k)) + '</span></button>';
  $('#v-mail').innerHTML = '<div class="mail">' +
    '<div class="tile flt"><span class="k" style="padding:0 12px 4px">COMPTES</span>' +
      ['all', 'gmail', 'outlook'].map(a => '<button class="fb' + (st.mailAcc === a ? ' on' : '') + '" data-ma="' + a + '">' + (a === 'all' ? 'Tous' : a === 'gmail' ? 'Gmail perso' : 'Outlook MCI') + '</button>').join('') +
      '<span class="k" style="padding:14px 12px 4px">PRIORITÉ</span>' + fb('prio', 'Importants', '', st.mailCat === 'prio' && !st.mailHits) +
      fb('mci', 'MCI Sport', 'var(--m)', st.mailCat === 'mci') + fb('ecole', 'Écoles', 'var(--e)', st.mailCat === 'ecole') + fb('rdv', 'Rdv & dates', 'var(--g)', st.mailCat === 'rdv') + fb('admin', 'Admin perso', 'var(--i)', st.mailCat === 'admin') +
      '<div style="height:10px"></div>' + fb('hidden', 'Masqués (pub, newsletters)', '', st.mailCat === 'hidden') + '</div>' +
    '<div class="tile" style="padding:12px"><form id="mSearch" class="row" style="flex-wrap:nowrap"><label class="sr" for="mq">Rechercher</label><input class="f" id="mq" placeholder="« le mail de l\'école sur les documents »" value="' + esc(st.mailQuery) + '"><button class="btn sm" type="submit">OK</button></form>' +
      (st.mailHits ? '<div class="row small" style="font-weight:700">' + st.mailHits.length + ' résultat(s) <button class="btn sm ghost" id="mClr">Effacer</button></div>' : '') +
      '<div class="ml">' + (list.length ? list.map(x => '<button class="mi' + (x.id === st.mailSel ? ' on' : '') + (mailDone(x) ? ' done' : '') + '" data-mi="' + x.id + '"><span class="top"><span class="pill p-' + x.cat + '">' + esc(CAT[x.cat]) + '</span>' + esc(x.from) + '<span class="sg muted" style="margin-left:auto;font-size:12px">' + esc(sameDay(x.date, new Date()) ? hm(x.date) : DAYS[x.date.getDay()] + ' ' + x.date.getDate()) + '</span></span><b style="font-size:14px">' + esc(x.subject) + '</b><span class="sum">' + esc(x.sum) + '</span></button>').join('') : '<p class="empty">Rien ici.</p>') + '</div></div>' +
    '<div class="tile md" id="mDetail">' + (m ? mailDetail(m) : '<p class="empty">Choisis un mail.</p>') + '</div></div>';
}
function mailDetail(m) {
  const msx = st.mailState[m.id] || {};
  const sch = m.schoolId && SCHOOLS.find(s => s.id === m.schoolId);
  return '<div class="row"><span class="pill p-' + m.cat + '">' + esc(CAT[m.cat]) + '</span><span class="small muted" style="font-weight:700">' + esc(m.from) + ' · ' + (m.acc === 'outlook' ? 'Outlook MCI' : 'Gmail') + ' · ' + esc(dayLabel(m.date)) + ' ' + hm(m.date) + '</span>' + (mailDone(m) ? '<span class="pill p-ecole">Traité</span>' : '') + '</div>' +
    '<h2 class="sg" style="margin:0;font-size:28px;line-height:1.1">' + esc(m.subject) + '</h2>' +
    (m.cat === 'hidden' ? '<p class="muted" style="margin:0">Masqué : pub ou newsletter. Je ne te dérange pas avec ça.</p>' :
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px"><div class="box"><span class="k">RÉSUMÉ</span><span style="font-weight:600">' + esc(m.sum) + '</span></div><div class="box acc"><span class="k">CE QUE TU DOIS FAIRE</span><span style="font-weight:700">' + esc(m.todo || 'Rien.') + '</span></div></div>' +
    '<div class="row">' + (m.task || m.event ? '<button class="btn ok" id="mTask">Créer la tâche</button>' : '') + '<button class="btn" id="mDraft">Rédiger une réponse</button>' + (m.address ? '<button class="btn" id="mGo">Comment j\'y vais ?</button>' : '') + (sch ? '<button class="btn" id="mStat">Mettre à jour le suivi</button>' : '') + '</div>') +
    '<div id="mDraftBox">' + (msx.draft ? draftHTML(m, msx.draft) : '') + '</div>' +
    '<details><summary class="small" style="font-weight:800;cursor:pointer">Voir le mail</summary><div class="body" style="margin-top:8px">' + esc(m.body) + '</div></details>';
}
function draftHTML(m, text) {
  return '<div class="card" style="border:2px solid var(--ink)" data-draft="' + m.id + '"><span class="k">BROUILLON · RELIS AVANT D\'ENVOYER</span><label class="sr" for="dt-' + m.id + '">Brouillon</label><textarea class="f" id="dt-' + m.id + '">' + esc(text) + '</textarea><div class="row"><button class="btn ok" data-dr="send">Envoyer</button><button class="btn" data-dr="redo">Réécrire</button><button class="btn ghost" data-dr="cancel">Annuler</button></div></div>';
}
function askDraft(m) {
  if (!m) return;
  modal('<h2 class="sg" style="margin:0">Répondre à ' + esc(m.from) + '</h2><label class="l" for="dq">Tu veux dire quoi ?</label><input class="f" id="dq" placeholder="ex. je suis dispo jeudi matin"><div class="row"><button class="btn ok" id="dOk">Rédiger</button><button class="btn" data-close>Annuler</button></div>', b => {
    const go = async () => { const want = $('#dq', b).value.trim(); if (!want) return; closeModal(); await makeDraft(m, want); };
    $('#dOk', b).onclick = go; $('#dq', b).addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  });
}
async function makeDraft(m, want) {
  let text = '';
  const box = $('#mDraftBox'); if (box && st.view === 'mail') box.innerHTML = '<p class="thinking">Friyday rédige…</p>';
  if (AI.sample) {
    try {
      const r = await AI.sample('Rédige une réponse courte en français à ce mail, ton naturel et direct, tutoiement si le mail tutoie. Ce que Yosh veut dire : "' + want + '". Signe exactement "Yosh". Ne renvoie QUE le texte du mail, sans objet ni commentaire.\n\nMail de ' + m.from + ' :\n' + m.body, { cache: false, modelTier: 'quick' });
      text = (r.text || '').trim();
    } catch (e) { text = ''; }
  }
  if (!text) { const hi = /^salut|^hello|^coucou/i.test(m.body) ? 'Salut ' + (m.replyTo || '') + ',' : 'Bonjour,'; text = hi.trim() + '\n\n' + want.charAt(0).toUpperCase() + want.slice(1) + (/[.!?]$/.test(want) ? '' : '.') + '\n\nYosh'; }
  st.mailState[m.id] = Object.assign({}, st.mailState[m.id], { draft: text }); persist();
  if (st.view === 'mail') renderMail();
  return text;
}
document.addEventListener('click', e => {
  const t = e.target;
  const ma = t.closest('[data-ma]'); if (ma) { st.mailAcc = ma.dataset.ma; renderMail(); return; }
  const mf = t.closest('[data-mf]'); if (mf) { st.mailCat = mf.dataset.mf; st.mailHits = null; st.mailQuery = ''; st.mailSel = null; renderMail(); return; }
  const mi = t.closest('[data-mi]'); if (mi) { st.mailSel = mi.dataset.mi; renderMail(); if (innerWidth < 1100) $('#mDetail').scrollIntoView({ behavior: 'smooth' }); return; }
  if (t.closest('#mClr')) { st.mailHits = null; st.mailQuery = ''; renderMail(); return; }
  const m = MAILS.find(x => x.id === st.mailSel);
  if (t.closest('#mTask') && m) { const p = proposeFromMail(m); if (p) toast('Proposé : ' + p.title + ' · ' + fullDay(parseLocal(p.start)) + ' ' + hm(parseLocal(p.start)) + '. Valide-le dans « Ta journée » ou l\'agenda.', 4500); return; }
  if (t.closest('#mDraft') && m) { askDraft(m); return; }
  if (t.closest('#mGo') && m) { goTrip(m.address, m.event ? null : null); return; }
  if (t.closest('#mStat') && m) { const p = propose({ kind: 'status', schoolId: m.schoolId, newStatus: m.statusHint || 'Réponse reçue', title: 'Suivi ' + ((SCHOOLS.find(s => s.id === m.schoolId) || {}).ecole || '') + ' → ' + (m.statusHint || 'Réponse reçue'), start: localIso(new Date()), end: localIso(new Date()), mailId: m.id }); editProposal(p.id); return; }
  const dr = t.closest('[data-dr]');
  if (dr) { const host = dr.closest('[data-draft]'); const mm = MAILS.find(x => x.id === host.dataset.draft); const ta = host.querySelector('textarea');
    if (dr.dataset.dr === 'send') { st.mailState[mm.id] = Object.assign({}, st.mailState[mm.id], { replied: true, draft: null, sent: ta.value }); persist(); toast('Envoi simulé : dans le prototype, rien ne part vraiment.', 4000); refresh(); }
    else if (dr.dataset.dr === 'cancel') { st.mailState[mm.id] = Object.assign({}, st.mailState[mm.id], { draft: null }); persist(); refresh(); }
    else askDraft(mm); }
});
document.addEventListener('input', e => { const ta = e.target.closest('[data-draft] textarea'); if (ta) { const id = ta.closest('[data-draft]').dataset.draft; st.mailState[id] = Object.assign({}, st.mailState[id], { draft: ta.value }); persist(); } });
document.addEventListener('submit', async e => {
  if (e.target.id !== 'mSearch') return; e.preventDefault();
  const q = $('#mq').value.trim(); st.mailQuery = q; if (!q) { st.mailHits = null; renderMail(); return; }
  st.mailHits = await searchMails(q); renderMail();
});
async function searchMails(q) {
  if (AI.sample) {
    try {
      const idx = MAILS.map(m => ({ id: m.id, de: m.from, objet: m.subject, resume: m.sum, categorie: CAT[m.cat], date: ymd(m.date) }));
      const r = await AI.sample.json('Voici des mails (JSON). Renvoie un tableau JSON des id qui répondent à la recherche "' + q + '", du plus pertinent au moins pertinent. Tableau vide si rien.\n' + JSON.stringify(idx), { cache: false, modelTier: 'quick' });
      if (Array.isArray(r)) return r.filter(id => MAILS.find(m => m.id === id));
    } catch (e) {}
  }
  const w = q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\W+/).filter(x => x.length > 2 && !['les', 'des', 'sur', 'mail', 'mails', 'une', 'pour', 'avec'].includes(x));
  return MAILS.map(m => { const h = (m.from + ' ' + m.subject + ' ' + m.sum + ' ' + m.body + ' ' + CAT[m.cat]).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); return [m.id, w.filter(x => h.includes(x)).length]; }).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
}
