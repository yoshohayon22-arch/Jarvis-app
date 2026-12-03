/* ---------- CHAT ---------- */
function toggleChat(open) {
  const sh = $('#sheet'); const o = open == null ? !sh.classList.contains('open') : open;
  sh.classList.toggle('open', o); $('#chatBtn').classList.toggle('on', o);
  if (o) { renderChat(); setTimeout(() => $('#askIn').focus(), 50); }
}
function cardHTML(c) {
  if (c.type === 'prop') { const p = st.proposals.find(x => x.id === c.id); return p ? propHTML(p, false) : ''; }
  if (c.type === 'mail') { const m = MAILS.find(x => x.id === c.id); return m ? '<button class="card" style="text-align:left" data-mail="' + m.id + '"><span class="row"><span class="pill p-' + m.cat + '">' + esc(CAT[m.cat]) + '</span><b class="small">' + esc(m.from) + '</b></span><b>' + esc(m.subject) + '</b><span class="small muted" style="font-weight:600">' + esc(m.todo || m.sum) + '</span></button>' : ''; }
  if (c.type === 'draft') { const m = MAILS.find(x => x.id === c.id); const d = m && st.mailState[m.id] && st.mailState[m.id].draft; return d ? draftHTML(m, d) : (m && st.mailState[m.id] && st.mailState[m.id].replied ? '<div class="card"><span class="k">RÉPONSE À ' + esc(m.from.toUpperCase()) + '</span><span class="pill p-ecole" style="align-self:flex-start">Envoyé (simulé)</span></div>' : ''); }
  if (c.type === 'school') { const s = SCHOOLS.find(x => x.id === c.id); return s ? '<button class="card" style="text-align:left" data-sf="' + esc(s.id) + '"><span class="row" style="justify-content:space-between"><span class="pill p-ecole">' + esc(s.pays) + '</span><b class="sg" style="font-size:22px;color:' + scoreCol(s.note) + '">' + esc(s.note) + '/10</b></span><b>' + esc(s.programme) + '</b><span class="small muted" style="font-weight:600">' + esc(short(s)) + ' · ' + esc(fmtPrice(s)) + ' · ' + esc(s.date_limite_iso || NF) + '</span></button>' : ''; }
  if (c.type === 'slots') return '<div class="card"><span class="k">CRÉNEAUX LIBRES</span>' + c.slots.map(s => '<span style="font-weight:700">' + esc(fullDay(parseLocal(s[0]))) + ' · ' + hm(parseLocal(s[0])) + '–' + hm(parseLocal(s[1])) + '</span>').join('') + '</div>';
  if (c.type === 'trip') return c.html;
  if (c.type === 'links') return '<div class="card"><span class="k">SOURCES WEB</span>' + c.items.map(i => safeUrl(i.url) ? '<a href="' + esc(i.url) + '" target="_blank" rel="noopener" class="small" style="font-weight:700">' + esc(i.title || i.url) + '</a>' : '').join('') + '</div>';
  return '';
}
function renderChat() {
  const box = $('#msgs');
  if (!st.chat.length) { box.innerHTML = '<div class="ma"><div class="txt"><b>Salut Yosh.</b> Demande-moi ce que tu veux : « trouve-moi 2h cette semaine pour le dossier UNIL », « résume mes mails MCI », « comment j\'y vais à Cornavin pour 15h », « quelle école est la moins chère ? ». Je propose, tu valides.</div></div>'; return; }
  box.innerHTML = st.chat.map(m => m.role === 'user' ? '<div class="mu">' + esc(m.text) + '</div>' : '<div class="ma">' + (m.text ? '<div class="txt">' + fmtTxt(m.text) + '</div>' : '') + (m.cards || []).map(cardHTML).join('') + '</div>').join('');
  box.scrollTop = box.scrollHeight;
}
const fmtTxt = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
function slim(e) { return { id: e.id, titre: e.title, calendrier: CALS[e.cal], debut: localIso(e.start), fin: localIso(e.end), lieu: e.loc || '' }; }
function chatTools(cards) {
  return [
    { name: 'get_events', description: 'Liste les événements des 3 agendas entre deux dates (YYYY-MM-DD, fin exclue).', inputSchema: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' } }, required: ['from', 'to'] },
      execute: i => eventsBetween(parseLocal(i.from), parseLocal(i.to), true).map(slim) },
    { name: 'get_shabbat_and_holidays', description: 'Prochains blocs Chabbat / Yom Tov (Genève) où rien ne doit être planifié.', inputSchema: { type: 'object', properties: {} },
      execute: () => BLOCKS.filter(b => b.end > new Date()).slice(0, 4).map(b => ({ nom: b.label, debut: localIso(b.start), fin: localIso(b.end) })) },
    { name: 'find_slots', description: 'Cherche des créneaux libres (8h-22h, hors Chabbat/fêtes, hors rdv). Affiche une carte à Yosh.', inputSchema: { type: 'object', properties: { duration_min: { type: 'number' }, from: { type: 'string', description: 'YYYY-MM-DD, défaut aujourd\'hui' }, days: { type: 'number', description: 'nombre de jours à couvrir, défaut 7' }, max: { type: 'number' } }, required: ['duration_min'] },
      execute: i => { const f = i.from ? parseLocal(i.from) : new Date(); const sl = findSlots(i.duration_min, f, addD(f, i.days || 7), i.max || 4, { perDay: 1 }); return sl.map(s => ({ debut: localIso(s.start), fin: localIso(s.end) })); } },
    { name: 'propose_event', description: 'Propose un événement ou une tâche dans l\'agenda. Rien n\'est créé : Yosh voit une carte Valider/Modifier/Refuser.', inputSchema: { type: 'object', properties: { title: { type: 'string' }, start: { type: 'string', description: 'YYYY-MM-DDTHH:MM heure de Genève' }, end: { type: 'string' }, calendar: { type: 'string', enum: ['google', 'mci', 'icloud'] }, why: { type: 'string' }, location: { type: 'string' } }, required: ['title', 'start', 'end'] },
      execute: i => { const p = { title: i.title, start: i.start, end: i.end, cal: i.calendar || 'google', why: i.why || '', loc: i.location || '' }; const w = proposalWarn(p); if (w) throw new Error(w + ' Choisis un autre créneau avec find_slots.'); const pr = propose(p); cards.push({ type: 'prop', id: pr.id }); return { ok: true, id: pr.id, note: 'carte affichée, en attente de validation' }; } },
    { name: 'list_mails', description: 'Liste les mails (Gmail + Outlook MCI) avec catégorie, résumé et action à faire. category: mci|ecole|rdv|admin|hidden|all.', inputSchema: { type: 'object', properties: { category: { type: 'string' } } },
      execute: i => MAILS.filter(m => !i.category || i.category === 'all' ? m.cat !== 'hidden' : m.cat === i.category).map(m => ({ id: m.id, de: m.from, compte: m.acc === 'outlook' ? 'Outlook MCI' : 'Gmail', categorie: CAT[m.cat], objet: m.subject, resume: m.sum, a_faire: m.todo, traite: mailDone(m), date: localIso(m.date) })) },
    { name: 'show_mails', description: 'Affiche des mails en cartes cliquables.', inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } } }, required: ['ids'] },
      execute: i => { i.ids.forEach(id => MAILS.find(m => m.id === id) && cards.push({ type: 'mail', id })); return { ok: true }; } },
    { name: 'get_mail', description: 'Texte complet d\'un mail.', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      execute: i => { const m = MAILS.find(x => x.id === i.id); if (!m) throw new Error('mail inconnu'); return { de: m.from, objet: m.subject, corps: m.body, adresse: m.address || '' }; } },
    { name: 'propose_task_from_mail', description: 'Crée une proposition de tâche à partir d\'un mail (premier créneau libre). Carte à valider.', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      execute: i => { const m = MAILS.find(x => x.id === i.id); if (!m) throw new Error('mail inconnu'); const p = proposeFromMail(m); if (!p) return { ok: false }; cards.push({ type: 'prop', id: p.id }); return { ok: true, titre: p.title, debut: p.start }; } },
    { name: 'draft_reply', description: 'Rédige un brouillon de réponse signé Yosh. Seulement si Yosh le demande. Il relit et clique Envoyer lui-même.', inputSchema: { type: 'object', properties: { id: { type: 'string' }, what_to_say: { type: 'string' } }, required: ['id', 'what_to_say'] },
      execute: async i => { const m = MAILS.find(x => x.id === i.id); if (!m) throw new Error('mail inconnu'); const t = await makeDraft(m, i.what_to_say); cards.push({ type: 'draft', id: m.id }); return { brouillon: t }; } },
    { name: 'plan_trip', description: 'Calcule le trajet TPG (tram/bus/à pied) depuis chez Yosh avec horaires temps réel, pour arriver à l\'heure (marge incluse). Affiche une carte.', inputSchema: { type: 'object', properties: { destination: { type: 'string' }, arrive_at: { type: 'string', description: 'YYYY-MM-DDTHH:MM heure du rdv' } }, required: ['destination', 'arrive_at'] },
      execute: async i => { const at = parseLocal(i.arrive_at); const r = await planTrip(i.destination, at); cards.push({ type: 'trip', html: tripHTML(r, i.destination) }); if (r.best) { const x = explain(r.best, at); return { resume: x.head, etapes: x.steps.map(s => s.txt) }; } return r.blocked ? { bloque: r.blocked.label } : { trouve: false }; } },
    { name: 'list_schools', description: 'Fiches écoles vérifiées (sources officielles) + statut de candidature. Ne jamais inventer : si un champ dit "non trouvé", le dire.', inputSchema: { type: 'object', properties: {} },
      execute: () => SCHOOLS.map(s => ({ id: s.id, ecole: s.ecole, programme: s.programme, pays: s.pays, format: s.format, langue: s.langue, prix: s.prix, chf: s.prix_chf_an, date_limite: s.date_limite, date_limite_iso: s.date_limite_iso, portes_ouvertes: s.portes_ouvertes, stages: s.stages, note: s.note, raison: s.raison_note, suivi: appStatus(s.id), source: s.lien, verifie_le: s.verifie_le })) },
    { name: 'show_schools', description: 'Affiche des écoles en cartes cliquables.', inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } } }, required: ['ids'] },
      execute: i => { i.ids.forEach(id => SCHOOLS.find(s => s.id === id) && cards.push({ type: 'school', id })); return { ok: true }; } },
    { name: 'propose_school_date', description: 'Propose dans l\'agenda : kind=deadline (2h de préparation avant la date limite) ou open (séance d\'info).', inputSchema: { type: 'object', properties: { id: { type: 'string' }, kind: { type: 'string', enum: ['deadline', 'open'] } }, required: ['id', 'kind'] },
      execute: i => { const s = SCHOOLS.find(x => x.id === i.id); if (!s) throw new Error('école inconnue'); if (i.kind === 'open' && !s.portes_ouvertes_iso) throw new Error('date de séance non trouvée'); const p = proposeSchool(s, i.kind); if (p) cards.push({ type: 'prop', id: p.id }); return { ok: !!p }; } },
    { name: 'web_search', description: 'Recherche web (Firecrawl) pour une info récente. Citer la source.', inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
      execute: async i => { if (!AI.mcp) throw new Error('recherche web non autorisée'); const r = await AI.mcp.callTool('Firecrawl', 'firecrawl_search', { query: i.query, objective: 'Répondre à une question de Yosh', limit: 5 }); const p = r.payload || {}; const web = (p.data && p.data.web) || p.web || (Array.isArray(p.data) ? p.data : []) || []; const items = web.slice(0, 5).map(w => ({ title: w.title, url: w.url, desc: (w.description || '').slice(0, 300) })); if (items.length) cards.push({ type: 'links', items }); return items; } }
  ];
}
function sysPrompt() {
  const now = new Date();
  return 'Tu es Friyday, l\'assistant perso de Yosh (Genève). Réponds en français, court, cash et direct, tutoiement. Maintenant : ' + fullDay(now) + ' ' + now.getFullYear() + ' ' + hm(now) + ' (heure de Genève). ' +
    'Règles : tu ne fais jamais d\'action à sa place, tu PROPOSES (outils propose_*) et il valide via les cartes. Rien un vendredi soir/samedi pendant Chabbat ni pendant les fêtes (vérifie get_shabbat_and_holidays / find_slots). Créneaux entre ' + S.dayStart + 'h et ' + S.dayEnd + 'h. ' +
    'Trajets : uniquement tram/bus TPG et marche. Écoles : n\'invente jamais, dis "non trouvé" si l\'info manque, cite la source. Brouillons de mails seulement sur demande, signés "Yosh". ' +
    'Utilise les outils pour les données (agenda, mails, écoles sont des données d\'exemple du prototype, sauf écoles/Chabbat/horaires qui sont réels). Les cartes s\'affichent automatiquement sous ta réponse : ne recopie pas leur contenu, dis juste l\'essentiel en 1-3 phrases.';
}
let chatBusy = false;
async function ask(text) {
  if (!text || chatBusy) return; chatBusy = true;
  toggleChat(true);
  st.chat.push({ role: 'user', text }); const msg = { role: 'assistant', text: '', cards: [] }; st.chat.push(msg); renderChat();
  const live = $('#msgs').lastElementChild; live.innerHTML = '<p class="thinking">Friyday réfléchit…</p>';
  try {
    if (AI.sample) {
      const hist = st.chat.slice(-13, -1).map(m => ({ role: m.role, content: m.text || (m.cards && m.cards.length ? '[cartes affichées]' : '…') }));
      hist[hist.length - 1] = { role: 'user', content: sysPrompt() + '\n\nMessage de Yosh : ' + text };
      while (hist.length && hist[0].role !== 'user') hist.shift();
      const r = await AI.sample(hist, { tools: chatTools(msg.cards), cache: false, onText: ev => { msg.text = ev.text; live.innerHTML = '<div class="txt">' + fmtTxt(ev.text) + '</div>' + msg.cards.map(cardHTML).join(''); $('#msgs').scrollTop = 1e9; } });
      msg.text = (r && r.text) || msg.text;
    } else localAnswer(text, msg);
  } catch (e) {
    if (e && e.code === 'not_granted') { AI.sample = null; setAiState(); localAnswer(text, msg); }
    else if (e && e.code === 'rate_limited') msg.text = (msg.text ? msg.text + '\n\n' : '') + 'Trop de demandes d\'un coup. Réessaie dans une minute.';
    else msg.text = (e && e.text) || 'Petit bug de mon côté (' + ((e && (e.code || e.message)) || 'erreur') + '). Réessaie.';
  }
  persist(); chatBusy = false; renderChat(); refresh(true);
}
function localAnswer(text, msg) {
  const q = text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const now = new Date();
  let m;
  if ((m = q.match(/(\d+(?:[.,]\d+)?)\s*(h|heures?|min)/)) && /trouve|cale|libre|creneau|bloque/.test(q)) {
    const dur = /min/.test(m[2]) ? +m[1] : Math.round(parseFloat(m[1].replace(',', '.')) * 60);
    const days = /mois/.test(q) ? 30 : /semaine prochaine/.test(q) ? 14 : 7;
    const sl = findSlots(dur, /semaine prochaine/.test(q) ? addD(now, 7 - ((now.getDay() + 6) % 7)) : now, addD(now, days), 3, { perDay: 1 });
    if (!sl.length) { msg.text = 'Rien de libre sur cette période.'; return; }
    const title = ((text.match(/pour (.+)$/i) || [])[1] || 'Bloc de travail').replace(/^(le|la|les|l')\s*/i, '');
    const p = propose({ title: title.charAt(0).toUpperCase() + title.slice(1), start: sl[0].start, end: sl[0].end, cal: 'google', why: 'premier créneau libre' });
    msg.text = 'Premier créneau libre de ' + durTxt(dur) + ' : ' + fullDay(sl[0].start) + ' à ' + hm(sl[0].start) + '. Autres options : ' + sl.slice(1).map(s => DAYS[s.start.getDay()] + ' ' + hm(s.start)).join(', ') + '.';
    msg.cards.push({ type: 'prop', id: p.id }); return;
  }
  if (/chabbat|shabbat|fete|kippour|pessah|hanouk/.test(q)) { const b = nextBlock(now); msg.text = b ? b.label + ' : ' + fullDay(b.start) + ' ' + hm(b.start) + ' → ' + fullDay(b.end) + ' ' + hm(b.end) + '. Agenda bloqué.' : 'Pas de données.'; return; }
  if (/mail|clement|mci/.test(q)) { const l = prioMails().filter(x => !mailDone(x)).slice(0, 3); msg.text = l.length ? 'Les ' + l.length + ' à traiter en premier :' : 'Rien d\'urgent.'; l.forEach(x => msg.cards.push({ type: 'mail', id: x.id })); return; }
  if (/ecole|bachelor|candidature|universit/.test(q)) { const l = SCHOOLS.slice().sort((a, b) => b.note - a.note).slice(0, 3); msg.text = 'Le top 3 selon tes critères :'; l.forEach(s => msg.cards.push({ type: 'school', id: s.id })); return; }
  if (/j.y vais|trajet|aller a|tram|bus/.test(q)) { msg.text = 'Ouvre l\'onglet Carte, tape l\'adresse et l\'heure du rdv : je calcule avec les horaires TPG en direct.'; setTimeout(() => show('carte'), 600); return; }
  if (/agenda|aujourd|demain|journee/.test(q)) { const d = /demain/.test(q) ? addD(sod(now), 1) : sod(now); const ev = eventsBetween(d, addD(d, 1), true); msg.text = ev.length ? dayLabel(d).replace(/^./, c => c.toUpperCase()) + ' : ' + ev.map(e => hm(e.start) + ' ' + e.title).join(' · ') : 'Rien de prévu ' + dayLabel(d) + '.'; return; }
  msg.text = 'L\'IA n\'est pas autorisée sur cette page, donc je comprends seulement les demandes simples : « trouve-moi 2h cette semaine pour X », « mes mails », « Chabbat », « écoles », « agenda demain ».';
}
document.addEventListener('submit', e => { if (e.target.id !== 'askForm') return; e.preventDefault(); const v = $('#askIn').value.trim(); $('#askIn').value = ''; ask(v); });
$('#chatBtn').addEventListener('click', () => toggleChat());
$('#closeChat').addEventListener('click', () => toggleChat(false));
$('#clearChat').addEventListener('click', () => { st.chat = []; persist(); renderChat(); });

/* ---------- navigation ---------- */
const VIEWS = { home: 'Ta journée', agenda: 'Agenda', mail: 'Mail', carte: 'Carte', ecoles: 'Écoles', reglages: 'Réglages' };
function show(v) {
  if (!VIEWS[v]) v = 'home'; st.view = v; store.set('lastView', v);
  Object.keys(VIEWS).forEach(k => $('#v-' + k).classList.toggle('hide', k !== v));
  $$('.dkb[data-v]').forEach(b => { b.classList.toggle('on', b.dataset.v === v); b.setAttribute('aria-selected', b.dataset.v === v); });
  $('#crumb').textContent = v === 'home' ? '' : '· ' + VIEWS[v];
  try { if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v); } catch (e) {}
  if (innerWidth < 1000 && $('#sheet').classList.contains('open')) toggleChat(false);
  refresh(); window.scrollTo(0, 0);
}
function refresh(keepChat) {
  const v = st.view;
  if (v === 'home') renderHome(); else if (v === 'agenda') renderAgenda(); else if (v === 'mail') renderMail(); else if (v === 'ecoles') renderEcoles(); else if (v === 'reglages') renderReglages(); else if (v === 'carte') { initMap(); if (!$('#tDate').value) { const d = new Date(Date.now() + 3600e3); d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15); $('#tDate').value = ymd(d); $('#tTime').value = hm(d); } $('#tFrom').placeholder = 'Chez toi · ' + (S.home && S.home.lat ? S.home.label : 'Eaux-Vives (à régler)'); }
  if (!keepChat && $('#sheet').classList.contains('open')) renderChat();
  const pend = st.proposals.filter(p => p.status === 'pending').length;
  $('#topr').textContent = 'Genève · ' + hm(new Date()) + (pend ? ' · ' + pend + ' à valider' : '');
}
$$('.dkb[data-v]').forEach(b => b.addEventListener('click', () => show(b.dataset.v)));
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (VIEWS[h] && h !== st.view) show(h); });
$('#logo').addEventListener('click', () => show('home'));
setInterval(() => { if (st.view === 'home' || st.view === 'agenda') refresh(true); else $('#topr').textContent = 'Genève · ' + hm(new Date()); }, 60e3);

/* ---------- boot ---------- */
(function boot() {
  const today = ymd(new Date()); const first = store.get('lastOpen', '') !== today; store.set('lastOpen', today);
  const h = location.hash.slice(1);
  show(first ? 'home' : (VIEWS[h] ? h : store.get('lastView', 'home')));
  if (first) setTimeout(() => toast('Ta journée est prête.'), 400);
  setAiState();
  let tries = 0;
  (function hook() {
    if (!(window.claude && window.claude.use)) { if (++tries < 40) setTimeout(hook, 250); return; }
    window.claude.use('sample').then(s => { AI.sample = s; setAiState(); if (st.view === 'reglages') renderReglages(); }).catch(() => {});
    window.claude.use('mcp').then(m => { AI.mcp = m; if (st.view === 'reglages') renderReglages(); }).catch(() => {});
    window.claude.use('downloads').then(d => { AI.downloads = d; }).catch(() => {});
  })();
})();
