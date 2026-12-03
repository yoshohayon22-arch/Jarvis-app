/* ---------- ÉCOLES ---------- */
const NF = 'non trouvé';
function schoolDeadlines() {
  const t = sod(new Date()); const out = [];
  SCHOOLS.forEach(s => {
    if (s.date_limite_iso) { const d = parseLocal(s.date_limite_iso); const n = Math.round((d - t) / 864e5); if (n >= 0) out.push({ days: n, date: d, label: short(s) + ' · dossier', s, kind: 'deadline' }); }
    if (s.portes_ouvertes_iso) { const d = parseLocal(s.portes_ouvertes_iso); const n = Math.round((d - t) / 864e5); if (n >= 0) out.push({ days: n, date: d, label: short(s) + ' · séance d\'info', s, kind: 'open' }); }
  });
  return out.sort((a, b) => a.days - b.days);
}
const appStatus = id => st.apps[id] || 'À envoyer';
const scoreCol = n => n >= 8 ? 'var(--e)' : n >= 6 ? 'var(--g)' : 'var(--mute)';
const fmtPrice = s => s.prix_chf_an != null ? (s.format === 'bachelor' || /an|year/i.test(s.duree || '') ? '≈ ' + Number(s.prix_chf_an).toLocaleString('fr-CH') + ' CHF/an' : Number(s.prix_chf_an).toLocaleString('fr-CH') + ' CHF') : NF;
const overBudget = s => s.prix_chf_an != null && s.prix_chf_an > (+S.crit.budget || 1e9);
const safeUrl = u => /^https:\/\//.test(u || '') ? u : null;
function renderEcoles() {
  const list = SCHOOLS.slice().sort((a, b) => (b.note || 0) - (a.note || 0));
  const dl = schoolDeadlines();
  $('#v-ecoles').innerHTML =
    '<div class="toolbar"><b class="sg" style="font-size:26px">Écoles · rentrée ' + esc(S.crit.rentree) + '</b><span style="flex:1"></span><button class="btn" id="sCmp">Comparer</button><button class="btn ok" id="sDeck">Slides</button></div>' +
    '<div class="tile" style="margin-bottom:14px"><div class="t"><span>CE QUE JE CHERCHE (MODIFIABLE DANS RÉGLAGES)</span></div><p class="small" style="margin:0;font-weight:600">' + esc(S.crit.domaines) + ' · ' + esc(S.crit.formats) + ' · ' + esc(S.crit.pays) + ' · ' + esc(S.crit.langues) + ' · budget max ' + Number(S.crit.budget).toLocaleString('fr-CH') + ' CHF/an</p>' +
    '<p class="small" style="margin:0;font-weight:700;color:var(--accink)">Franchement : aucun programme ne coche tout. Les bachelors suisses sont pas chers et en français mais surtout sport/management, peu de data. Le vrai sport + data, c\'est des certificats courts en ligne, ou Reichman (Israël) mais trop cher.</p></div>' +
    (dl.length ? '<div class="tile" style="margin-bottom:14px"><div class="t"><span>DATES À VENIR</span></div>' + dl.slice(0, 5).map(x => '<div class="row" style="justify-content:space-between"><span><b class="sg" style="color:var(--accink)">J-' + x.days + '</b> · ' + esc(x.label) + ' · ' + esc(fullDay(x.date)) + '</span><button class="btn sm" data-sdl="' + esc(x.s.id) + '" data-k="' + x.kind + '">Proposer dans l\'agenda</button></div>').join('') + '</div>' : '') +
    '<div class="sgrid">' + list.map(s => {
      const stt = appStatus(s.id);
      return '<div class="tile" style="gap:10px"><div class="row" style="justify-content:space-between;align-items:flex-start"><span class="pill p-' + (s.pays === 'Suisse' ? 'ecole' : s.pays === 'Israël' ? 'rdv' : 'admin') + '">' + esc(s.pays) + ' · ' + esc(s.format) + '</span><span class="note" style="color:' + scoreCol(s.note) + '">' + esc(s.note) + '<small>/10</small></span></div>' +
        '<b class="sg" style="font-size:19px;line-height:1.15">' + esc(s.programme) + '</b><span class="small muted" style="font-weight:700">' + esc(s.ecole) + ' · ' + esc(s.ville) + '</span>' +
        '<dl class="kv"><dt>Prix</dt><dd' + (overBudget(s) ? ' style="color:var(--accink)"' : '') + '>' + esc(fmtPrice(s)) + (overBudget(s) ? ' · hors budget' : '') + '</dd><dt>Langue</dt><dd>' + esc(s.langue) + '</dd><dt>Date limite</dt><dd>' + esc(s.date_limite) + '</dd></dl>' +
        '<p class="small" style="margin:0;font-weight:600">' + esc(s.raison_note) + '</p>' +
        '<div class="row"><label class="sr" for="as-' + esc(s.id) + '">Suivi</label><select class="f" style="min-height:40px;width:auto;flex:1" id="as-' + esc(s.id) + '" data-as="' + esc(s.id) + '">' + APP_STATUSES.map(x => '<option' + (x === stt ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select><button class="btn sm" data-sf="' + esc(s.id) + '">Fiche</button></div></div>';
    }).join('') + '</div>' +
    '<p class="small muted" style="margin-top:12px">Sources : sites et PDF officiels, vérifiés le ' + esc((SCHOOLS[0] || {}).verifie_le || '') + '. « non trouvé » = l\'info n\'est pas publiée, je n\'invente rien. Conversions en CHF approximatives (taux estimés).</p>';
}
function schoolSheet(s) {
  const row = (k, v) => '<dt>' + k + '</dt><dd>' + esc(v == null || v === '' ? NF : v) + '</dd>';
  const src = (s.sources || []).map(u => safeUrl(u) ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(u.replace(/^https:\/\/(www\.)?/, '').slice(0, 60)) + '</a>' : '').filter(Boolean).join('<br>');
  modal('<div class="row" style="justify-content:space-between"><span class="pill p-ecole">' + esc(s.pays) + ' · ' + esc(s.ville) + '</span><span class="note" style="font-size:36px;color:' + scoreCol(s.note) + '">' + esc(s.note) + '<small>/10</small></span></div>' +
    '<h2 class="sg" style="margin:0;line-height:1.1">' + esc(s.programme) + '</h2><b class="small muted">' + esc(s.ecole) + '</b>' +
    '<dl class="kv">' + row('Format', s.format) + row('Domaine', s.domaine) + row('Langue', s.langue) + row('Durée', s.duree) + row('Prix', s.prix) + row('≈ CHF', s.prix_chf_an != null ? s.prix_chf_an + ' CHF' : NF) + row('Admission', s.admission) + row('Stages', s.stages) + row('Débouchés', s.debouches) + row('Date limite', s.date_limite) + row('Portes ouvertes', s.portes_ouvertes) + row('Pourquoi cette note', s.raison_note) + '</dl>' +
    '<p class="small" style="margin:0"><b>Sources officielles</b> (vérifié le ' + esc(s.verifie_le) + ')<br>' + (src || NF) + '</p>' +
    '<div class="row">' + (safeUrl(s.lien) ? '<a class="btn" href="' + esc(s.lien) + '" target="_blank" rel="noopener">Site du programme</a>' : '') + '<button class="btn ok" id="ssPrep">Bloquer 2h pour le dossier</button><button class="btn" data-close>Fermer</button></div>', b => {
      $('#ssPrep', b).onclick = () => { closeModal(); proposeSchool(s, 'prep'); };
    });
}
function proposeSchool(s, kind) {
  if (kind === 'prep' || kind === 'deadline') {
    const lim = s.date_limite_iso ? parseLocal(s.date_limite_iso) : addD(new Date(), 30);
    const sl = findSlots(120, new Date(), addD(new Date(), Math.max(7, Math.min(21, Math.round((lim - new Date()) / 864e5) - 3))), 1, { perDay: 1 })[0];
    if (!sl) { toast('Pas de créneau libre de 2h avant la date limite.'); return null; }
    const p = propose({ title: 'Dossier ' + short(s), start: sl.start, end: sl.end, cal: 'google', schoolId: s.id, why: s.date_limite_iso ? 'date limite ' + fullDay(lim) : 'préparation' });
    toast('Proposé : ' + p.title + ' · ' + fullDay(sl.start) + ' ' + hm(sl.start) + '. À valider.'); return p;
  }
  const d = parseLocal(s.portes_ouvertes_iso); d.setHours(10, 0, 0, 0);
  const p = propose({ title: 'Séance d\'info · ' + short(s), start: d, end: new Date(d.getTime() + 2 * 3600e3), cal: 'google', schoolId: s.id, why: 'heure exacte : non trouvé, vérifie sur le site' });
  toast('Proposé, à valider (heure à confirmer).'); return p;
}
function compareModal() {
  const list = SCHOOLS.slice().sort((a, b) => (b.note || 0) - (a.note || 0));
  modal('<h2 class="sg" style="margin:0">Comparatif</h2><div class="scroll"><table class="cmp"><thead><tr><th>Note</th><th>Programme</th><th>Pays</th><th>Format</th><th>Langue</th><th>≈ CHF</th><th>Date limite</th><th>Suivi</th></tr></thead><tbody>' +
    list.map(s => '<tr><td class="sg" style="font-weight:700;font-size:20px;color:' + scoreCol(s.note) + '">' + esc(s.note) + '</td><td><b>' + esc(s.programme) + '</b><br><span class="small muted">' + esc(short(s)) + '</span></td><td>' + esc(s.pays) + '</td><td>' + esc(s.format) + '</td><td>' + esc(s.langue) + '</td><td' + (overBudget(s) ? ' style="color:var(--accink);font-weight:700"' : '') + '>' + esc(s.prix_chf_an != null ? s.prix_chf_an.toLocaleString('fr-CH') : NF) + '</td><td>' + esc(s.date_limite_iso || NF) + '</td><td>' + esc(appStatus(s.id)) + '</td></tr>').join('') +
    '</tbody></table></div><p class="small muted" style="margin:0">≈ CHF : par an pour les bachelors, prix total pour les cours courts.</p><div class="row"><button class="btn" data-close>Fermer</button></div>');
  $('.mbox').style.width = 'min(1000px,100%)';
}
/* slides */
function slidesData() {
  const list = SCHOOLS.slice().sort((a, b) => (b.note || 0) - (a.note || 0));
  return list.map(s => ({ s, title: s.programme, sub: s.ecole + ' · ' + s.ville + ', ' + s.pays, rows: [['Note', s.note + '/10 · ' + s.raison_note], ['Prix', s.prix], ['Langue', s.langue], ['Durée', s.duree], ['Admission', s.admission], ['Stages', s.stages], ['Date limite', s.date_limite], ['Source', (s.sources || [s.lien])[0] + ' (vérifié le ' + s.verifie_le + ')']] }));
}
function openDeck() {
  const data = slidesData();
  const el = document.createElement('div'); el.className = 'deck'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Slides écoles');
  el.innerHTML = '<div class="row" style="padding:12px 16px;justify-content:space-between"><b class="sg" style="color:#fff;font-size:18px">friyday<span style="color:var(--acc)">.</span> écoles</b><div class="row"><span id="dkN" class="small" style="color:#aaa"></span><button class="btn sm" id="dkP" aria-label="Slide précédente">‹</button><button class="btn sm" id="dkX" aria-label="Slide suivante">›</button><button class="btn ok sm" id="dkPdf">Exporter en PDF</button><button class="btn sm" id="dkC">Fermer</button></div></div><div class="slides" id="dkS">' +
    '<section class="slide"><span style="color:var(--acc);font-weight:800">COMPARATIF · RENTRÉE ' + esc(String(S.crit.rentree).toUpperCase()) + '</span><h2>' + data.length + ' programmes, aucun parfait.</h2><div class="scroll"><table class="cmp" style="color:#fff"><thead><tr><th style="color:#aaa">Note</th><th style="color:#aaa">Programme</th><th style="color:#aaa">Pays</th><th style="color:#aaa">≈ CHF</th><th style="color:#aaa">Langue</th><th style="color:#aaa">Date limite</th></tr></thead><tbody>' +
    data.map(d => '<tr><td class="sg" style="font-size:24px;font-weight:700">' + esc(d.s.note) + '</td><td><b>' + esc(d.title) + '</b><br><span style="color:#aaa">' + esc(short(d.s)) + '</span></td><td>' + esc(d.s.pays) + '</td><td>' + esc(d.s.prix_chf_an != null ? d.s.prix_chf_an.toLocaleString('fr-CH') : NF) + '</td><td>' + esc(d.s.langue) + '</td><td>' + esc(d.s.date_limite_iso || NF) + '</td></tr>').join('') + '</tbody></table></div></section>' +
    data.map((d, i) => '<section class="slide"><div class="row" style="justify-content:space-between"><span style="color:var(--acc);font-weight:800">' + (i + 1) + ' / ' + data.length + ' · ' + esc(d.s.pays.toUpperCase()) + '</span><span class="note" style="color:#fff">' + esc(d.s.note) + '<small style="color:#aaa">/10</small></span></div><h2>' + esc(d.title) + '</h2><b style="color:#aaa">' + esc(d.sub) + '</b><dl class="kv" style="font-size:16px">' + d.rows.slice(1).map(r => '<dt style="color:#aaa">' + esc(r[0]) + '</dt><dd>' + esc(r[1] || NF) + '</dd>').join('') + '</dl><p style="margin:0;font-weight:700;color:#FFD9CF">' + esc(d.s.raison_note) + '</p></section>').join('') + '</div>';
  document.body.appendChild(el);
  const sc = $('#dkS', el); const n = data.length + 1;
  const cur = () => Math.round(sc.scrollLeft / sc.clientWidth); const upd = () => { $('#dkN', el).textContent = (cur() + 1) + ' / ' + n; };
  const go = k => sc.scrollTo({ left: (cur() + k) * sc.clientWidth, behavior: 'smooth' });
  sc.addEventListener('scroll', upd); upd();
  $('#dkP', el).onclick = () => go(-1); $('#dkX', el).onclick = () => go(1);
  const close = () => { el.remove(); document.removeEventListener('keydown', kh); };
  const kh = e => { if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', kh);
  $('#dkC', el).onclick = close; $('#dkPdf', el).onclick = exportPdf; $('#dkC', el).focus();
}
async function exportPdf() {
  const J = window.jspdf && window.jspdf.jsPDF; if (!J) { toast('Le module PDF ne s\'est pas chargé.'); return; }
  const doc = new J({ orientation: 'landscape', unit: 'pt', format: 'a4' }); const W = 842, H = 595;
  const t = s => String(s == null ? NF : s).replace(/≈/g, 'env.').replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”«»]/g, '"').replace(/·/g, '-').replace(/[^\x00-\xFF]/g, '');
  const bg = () => { doc.setFillColor(17, 17, 17); doc.rect(0, 0, W, H, 'F'); };
  const data = slidesData();
  bg(); doc.setTextColor(255, 77, 46); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(t('COMPARATIF - RENTREE ' + String(S.crit.rentree).toUpperCase()), 40, 50);
  doc.setTextColor(255); doc.setFontSize(30); doc.text(t(data.length + ' programmes, aucun parfait.'), 40, 90);
  let y = 130; doc.setFontSize(10); doc.setTextColor(170); ['Note', 'Programme', 'Pays', 'CHF env.', 'Langue', 'Date limite'].forEach((h, i) => doc.text(h, [40, 90, 470, 560, 630, 730][i], y));
  data.forEach(d => { y += 52; doc.setTextColor(255); doc.setFontSize(18); doc.text(t(d.s.note), 40, y); doc.setFontSize(10); doc.text(doc.splitTextToSize(t(d.title), 360).slice(0, 2), 90, y - 6); doc.setTextColor(170); doc.text(t(short(d.s)), 90, y + 16); doc.setTextColor(255); doc.text(t(d.s.pays), 470, y); doc.text(t(d.s.prix_chf_an != null ? d.s.prix_chf_an : NF), 560, y); doc.text(doc.splitTextToSize(t(d.s.langue), 90).slice(0, 2), 630, y); doc.text(t(d.s.date_limite_iso || NF), 730, y); });
  data.forEach((d, i) => {
    doc.addPage(); bg(); doc.setFont('helvetica', 'bold'); doc.setTextColor(255, 77, 46); doc.setFontSize(11); doc.text(t((i + 1) + ' / ' + data.length + ' - ' + d.s.pays.toUpperCase()), 40, 50);
    doc.setTextColor(255); doc.setFontSize(40); doc.text(t(d.s.note + '/10'), W - 40, 60, { align: 'right' });
    doc.setFontSize(24); const tl = doc.splitTextToSize(t(d.title), 620); doc.text(tl, 40, 92); let yy = 92 + tl.length * 26;
    doc.setFontSize(12); doc.setTextColor(170); doc.text(t(d.sub), 40, yy); yy += 26;
    d.rows.forEach(r => { doc.setFont('helvetica', 'bold'); doc.setTextColor(170); doc.setFontSize(10); doc.text(t(r[0]), 40, yy); doc.setFont('helvetica', 'normal'); doc.setTextColor(255); const ls = doc.splitTextToSize(t(r[1]), 640).slice(0, 4); doc.text(ls, 150, yy); yy += ls.length * 13 + 9; });
  });
  const blob = doc.output('blob');
  if (AI.downloads) { try { await AI.downloads.save({ filename: 'friyday-ecoles.pdf', data: blob }); toast('PDF enregistré.'); return; } catch (e) { if (e && e.code === 'cancelled') return; } }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'friyday-ecoles.pdf'; document.body.appendChild(a); a.click(); a.remove(); toast('PDF prêt.'); } catch (e) { toast('Téléchargement bloqué ici.'); }
}
document.addEventListener('click', e => {
  const t = e.target;
  if (t.closest('#sCmp')) { compareModal(); return; }
  if (t.closest('#sDeck')) { openDeck(); return; }
  const sf = t.closest('[data-sf]'); if (sf) { schoolSheet(SCHOOLS.find(s => s.id === sf.dataset.sf)); return; }
  const sd = t.closest('[data-sdl]'); if (sd) { const s = SCHOOLS.find(x => x.id === sd.dataset.sdl); proposeSchool(s, sd.dataset.k === 'open' ? 'open' : 'deadline'); return; }
});
document.addEventListener('change', e => {
  const a = e.target.closest('[data-as]'); if (!a) return;
  const s = SCHOOLS.find(x => x.id === a.dataset.as); const want = a.value; a.value = appStatus(s.id);
  const p = propose({ kind: 'status', schoolId: s.id, newStatus: want, title: 'Suivi ' + short(s) + ' → ' + want, start: localIso(new Date()), end: localIso(new Date()) });
  toast('Changement de suivi proposé : valide-le dans « À valider ».');
});

/* ---------- RÉGLAGES ---------- */
function renderReglages() {
  const h = S.home && S.home.lat ? S.home : null;
  $('#v-reglages').innerHTML = '<div class="set">' +
    '<div class="tile"><div class="t"><span>ADRESSE DE DÉPART (CHEZ TOI)</span></div><p class="small" style="margin:0;font-weight:600">' + (h ? 'Enregistrée : <b>' + esc(h.label) + '</b>' : 'Pas encore saisie. Je pars du centre des Eaux-Vives en attendant.') + '</p>' +
      '<form id="homeForm" class="row" style="flex-wrap:nowrap"><label class="sr" for="hAddr">Adresse</label><input class="f" id="hAddr" placeholder="Rue et numéro, Eaux-Vives" value="' + esc(h ? h.label : '') + '"><button class="btn ok" type="submit">Chercher</button></form><div id="hOut"></div>' +
      '<p class="small muted" style="margin:0">Stockée seulement sur cet appareil, jamais dans le code.</p></div>' +
    '<div class="tile"><div class="t"><span>TRAJETS & AGENDA</span></div>' +
      '<label class="l" for="rMg">Marge avant un rdv (min)</label><input class="f" type="number" min="0" max="30" id="rMg" value="' + S.margin + '">' +
      '<div class="row"><div style="flex:1"><label class="l" for="rDs">Journée de</label><input class="f" type="number" min="5" max="12" id="rDs" value="' + S.dayStart + '"></div><div style="flex:1"><label class="l" for="rDe">à</label><input class="f" type="number" min="16" max="24" id="rDe" value="' + S.dayEnd + '"></div></div></div>' +
    '<div class="tile span2" style="grid-column:1 / -1"><div class="t"><span>CRITÈRES ÉCOLES</span></div>' +
      [['domaines', 'Domaines'], ['formats', 'Formats'], ['pays', 'Pays'], ['langues', 'Langues'], ['rentree', 'Rentrée']].map(k => '<label class="l" for="c-' + k[0] + '">' + k[1] + '</label><input class="f" id="c-' + k[0] + '" data-crit="' + k[0] + '" value="' + esc(S.crit[k[0]]) + '">').join('') +
      '<label class="l" for="c-budget">Budget max (CHF/an)</label><input class="f" type="number" id="c-budget" data-crit="budget" value="' + esc(S.crit.budget) + '"></div>' +
    '<div class="tile"><div class="t"><span>CONNEXIONS</span></div>' +
      [['Google Agenda + Gmail', 'phase 5–6 (OAuth Google)'], ['Outlook MCI Sport', 'phase 5–6 (OAuth Microsoft, si MCI l\'autorise)'], ['iCloud', 'phase 5 (mot de passe d\'app Apple)'], ['Horaires TPG', AI.mcp ? 'en direct via Firecrawl' : 'Firecrawl non autorisé'], ['IA (chat)', AI.sample ? 'connectée' : 'non autorisée : mode simple']].map(r => '<div class="row" style="justify-content:space-between;border-bottom:1px solid var(--line);padding:6px 0"><b>' + r[0] + '</b><span class="small muted" style="font-weight:700">' + esc(r[1]) + '</span></div>').join('') + '</div>' +
    '<div class="tile"><div class="t"><span>DONNÉES DU PROTOTYPE</span></div><p class="small" style="margin:0">Effacer propositions, tâches créées, suivis, chat et réglages de cet appareil.</p><button class="btn" id="rReset">Tout remettre à zéro</button></div></div>';
}
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'rMg') { S.margin = Math.max(0, Math.min(30, +t.value || 0)); saveSettings(); toast('Marge : ' + S.margin + ' min'); }
  else if (t.id === 'rDs' || t.id === 'rDe') { const a = +$('#rDs').value, b = +$('#rDe').value; if (a < b) { S.dayStart = a; S.dayEnd = b; saveSettings(); toast('Plage : ' + a + 'h–' + b + 'h'); } }
  else if (t.dataset && t.dataset.crit) { S.crit[t.dataset.crit] = t.dataset.crit === 'budget' ? +t.value || 0 : t.value; saveSettings(); toast('Critère enregistré.'); }
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'homeForm') return; e.preventDefault();
  const q = $('#hAddr').value.trim(); if (!q) return;
  $('#hOut').innerHTML = '<p class="thinking">Je cherche l\'adresse (geo.admin.ch)…</p>';
  try {
    const j = await fcJson('https://api3.geo.admin.ch/rest/services/api/SearchServer?searchText=' + encodeURIComponent(/gen[eè]v|120\d/i.test(q) ? q : q + ' Genève') + '&type=locations&limit=5&sr=4326', 'Géocoder une adresse à Genève', 864e5);
    const res = (j.results || []).filter(r => r.attrs && r.attrs.lat);
    $('#hOut').innerHTML = res.length ? '<span class="k">C\'EST LAQUELLE ?</span>' + res.map((r, i) => '<button class="btn" style="width:100%;justify-content:flex-start;margin-top:6px" data-hi="' + i + '">' + esc(r.attrs.label.replace(/<[^>]+>/g, '')) + '</button>').join('') : '<p class="empty">Rien trouvé. Essaie « Rue X 12, 1207 Genève ».</p>';
    $$('[data-hi]').forEach(b => b.onclick = () => { const a = res[+b.dataset.hi].attrs; S.home = { label: a.label.replace(/<[^>]+>/g, ''), lat: a.lat, lon: a.lon }; saveSettings(); drawHome(); toast('Adresse enregistrée.'); renderReglages(); });
  } catch (err) { $('#hOut').innerHTML = '<p class="small">' + fcErrText(err) + '</p>'; }
});
document.addEventListener('click', e => {
  if (!e.target.closest('#rReset')) return;
  modal('<h2 class="sg" style="margin:0">Tout effacer ?</h2><p style="margin:0">Propositions, tâches, suivis, chat et réglages de cet appareil.</p><div class="row"><button class="btn ok" id="rrOk">Oui, effacer</button><button class="btn" data-close>Annuler</button></div>', b => {
    $('#rrOk', b).onclick = () => { try { Object.keys(localStorage).filter(k => k.startsWith('friyday:')).forEach(k => localStorage.removeItem(k)); } catch (x) {} location.reload(); };
  });
});
