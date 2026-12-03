/* ---------- AGENDA ---------- */
const HSTART = 7, HEND = 23, PXH = 52;
function calRange() {
  const r = sod(st.calRef);
  if (st.calMode === 'day') return [r, addD(r, 1), 1];
  if (st.calMode === 'week') { const m = addD(r, -((r.getDay() + 6) % 7)); return [m, addD(m, 7), 7]; }
  const f = new Date(r.getFullYear(), r.getMonth(), 1); const s = addD(f, -((f.getDay() + 6) % 7));
  return [s, addD(s, 42), 42];
}
function calTitle() {
  const [a, b] = calRange();
  if (st.calMode === 'day') return fullDay(a);
  if (st.calMode === 'month') { const r = st.calRef; return MONTHS[r.getMonth()].replace(/^./, c => c.toUpperCase()) + ' ' + r.getFullYear(); }
  const e = addD(b, -1); return a.getDate() + (a.getMonth() !== e.getMonth() ? ' ' + MONTHS[a.getMonth()] : '') + ' – ' + e.getDate() + ' ' + MONTHS[e.getMonth()] + ' ' + e.getFullYear();
}
function renderAgenda() {
  const [a, b, n] = calRange(); const now = new Date();
  const pend = st.proposals.filter(p => p.status === 'pending' && p.kind !== 'status');
  let html = '<div class="toolbar"><div class="seg" role="group" aria-label="Vue">' + [['day', 'Jour'], ['week', 'Semaine'], ['month', 'Mois']].map(m => '<button data-cm="' + m[0] + '"' + (st.calMode === m[0] ? ' class="on"' : '') + '>' + m[1] + '</button>').join('') + '</div>' +
    '<button class="btn sm" data-cn="-1" aria-label="Précédent">‹</button><button class="btn sm" data-cn="0">Aujourd\'hui</button><button class="btn sm" data-cn="1" aria-label="Suivant">›</button>' +
    '<b class="sg" style="font-size:20px;margin:0 6px">' + esc(calTitle()) + '</b><span style="flex:1"></span>' +
    Object.keys(CALS).map(k => '<button class="chip c-' + k + (st.srcOn[k] ? '' : ' off') + '" data-src="' + k + '" aria-pressed="' + st.srcOn[k] + '"><i></i>' + esc(CALS[k]) + '</button>').join('') +
    '<button class="btn ok sm" id="findBtn">Trouver un créneau</button></div>';
  if (pend.length) html += '<div class="tile" style="margin-bottom:12px;gap:8px"><div class="t"><span>À VALIDER · ' + pend.length + '</span></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:8px">' + pend.map(p => propHTML(p, true)).join('') + '</div></div>';
  if (st.calMode === 'month') {
    html += '<div class="cal"><div class="calh" style="grid-template-columns:repeat(7,minmax(0,1fr))">' + DAYS.slice(1).concat(DAYS[0]).map(d => '<div>' + esc(d) + '</div>').join('') + '</div><div class="month">';
    for (let i = 0; i < 42; i++) {
      const d = addD(a, i), de = addD(d, 1); const evs = eventsBetween(d, de);
      const sh = blocksBetween(d, de).find(x => x.start <= new Date(d.getTime() + 12 * 3600e3) && x.end >= new Date(d.getTime() + 12 * 3600e3));
      const pp = pend.filter(p => sameDay(parseLocal(p.start), d));
      html += '<button class="mc' + (d.getMonth() !== st.calRef.getMonth() ? ' out' : '') + (sameDay(d, now) ? ' today' : '') + (sh ? ' sh' : '') + '" data-day="' + ymd(d) + '"><span class="n">' + d.getDate() + '</span>' +
        (sh ? '<span class="small muted" style="font-weight:800;font-size:10.5px">' + esc(sh.label) + '</span>' : '') +
        evs.slice(0, 3).map(e => '<span class="mev c-' + e.cal + '">' + hm(e.start) + ' ' + esc(e.title) + '</span>').join('') + (evs.length > 3 ? '<span class="small muted">+' + (evs.length - 3) + '</span>' : '') +
        pp.map(p => '<span class="mev" style="background:var(--accsoft);color:var(--accsofti)">? ' + esc(p.title) + '</span>').join('') + '</button>';
    }
    html += '</div></div>';
  } else {
    const cols = '52px repeat(' + n + ',minmax(0,1fr))';
    html += '<div class="cal"><div class="calh" style="grid-template-columns:' + cols + '"><div></div>';
    for (let i = 0; i < n; i++) { const d = addD(a, i); html += '<div' + (sameDay(d, now) ? ' class="today"' : '') + '>' + esc(DAYS[d.getDay()]) + ' ' + d.getDate() + '</div>'; }
    html += '</div><div class="calb" id="calb" style="grid-template-columns:' + cols + ';height:' + ((HEND - HSTART) * PXH) + 'px"><div class="hcol">';
    for (let h = HSTART + 1; h < HEND; h++) html += '<div style="top:' + ((h - HSTART) * PXH) + 'px">' + pad(h) + 'h</div>';
    html += '</div>';
    const y = d => ((d.getHours() + d.getMinutes() / 60) - HSTART) * PXH;
    for (let i = 0; i < n; i++) {
      const d = addD(a, i), d0 = new Date(d), d1 = new Date(d); d0.setHours(HSTART, 0, 0, 0); d1.setHours(HEND, 0, 0, 0);
      html += '<div class="dcol' + (sameDay(d, now) ? ' today' : '') + '" data-dcol="' + ymd(d) + '">';
      for (let h = HSTART + 1; h < HEND; h++) html += '<div class="hl" style="top:' + ((h - HSTART) * PXH) + 'px"></div>';
      blocksBetween(d0, d1).forEach(bl => { const s = bl.start < d0 ? d0 : bl.start, e = bl.end > d1 ? d1 : bl.end; html += '<div class="blk" style="top:' + y(s) + 'px;height:' + (y(e) - y(s)) + 'px">' + esc(bl.label.toUpperCase()) + (bl.start >= d0 ? ' · DÈS ' + hm(bl.start) : '') + (bl.end <= d1 ? ' · FIN ' + hm(bl.end) : '') + '</div>'; });
      const evs = eventsBetween(d0, d1);
      // simple overlap columns
      const lanes = []; evs.forEach(e => { let l = lanes.findIndex(end => end <= e.start); if (l < 0) { l = lanes.length; lanes.push(e.end); } else lanes[l] = e.end; e._lane = l; });
      const L = Math.max(1, lanes.length);
      evs.forEach(e => { const s = e.start < d0 ? d0 : e.start, en = e.end > d1 ? d1 : e.end; html += '<button class="ev c-' + e.cal + '" data-ev="' + esc(e.id) + '" style="top:' + y(s) + 'px;height:' + Math.max(22, y(en) - y(s) - 2) + 'px;left:calc(' + (e._lane * 100 / L) + '% + 3px);right:auto;width:calc(' + (100 / L) + '% - 6px)"><b>' + esc(e.title) + '</b><span>' + hm(e.start) + '–' + hm(e.end) + (n === 1 && e.loc ? ' · ' + esc(e.loc) : '') + '</span></button>'; });
      pend.filter(p => sameDay(parseLocal(p.start), d)).forEach(p => { const s = parseLocal(p.start), en = parseLocal(p.end); html += '<button class="ev prop" data-pe="' + p.id + '" style="top:' + y(s) + 'px;height:' + Math.max(22, y(en) - y(s) - 2) + 'px"><b>? ' + esc(p.title) + '</b><span>' + hm(s) + '–' + hm(en) + ' · à valider</span></button>'; });
      if (sameDay(d, now) && now.getHours() >= HSTART && now.getHours() < HEND) html += '<div class="now" style="top:' + y(now) + 'px"></div>';
      html += '</div>';
    }
    html += '</div></div>';
  }
  html += '<p class="small muted" style="margin-top:10px">Zones hachurées : Chabbat et fêtes (Hebcal, Genève, havdala à la tombée de la nuit). Rien n\'y est proposé. Les créneaux proposés restent entre ' + S.dayStart + 'h et ' + S.dayEnd + 'h.</p>';
  $('#v-agenda').innerHTML = html;
  const cb = $('#calb'); if (cb) cb.scrollTop = Math.max(0, (Math.min(Math.max(now.getHours(), 8), 18) - HSTART - 1) * PXH);
}
document.addEventListener('click', e => {
  const t = e.target;
  const cm = t.closest('[data-cm]'); if (cm) { st.calMode = cm.dataset.cm; renderAgenda(); return; }
  const cn = t.closest('[data-cn]'); if (cn) { const k = +cn.dataset.cn; if (!k) st.calRef = sod(new Date()); else if (st.calMode === 'month') st.calRef = new Date(st.calRef.getFullYear(), st.calRef.getMonth() + k, 1); else st.calRef = addD(st.calRef, k * (st.calMode === 'day' ? 1 : 7)); renderAgenda(); return; }
  const sr = t.closest('[data-src]'); if (sr) { st.srcOn[sr.dataset.src] = !st.srcOn[sr.dataset.src]; renderAgenda(); return; }
  const dd = t.closest('[data-day]'); if (dd) { st.calRef = parseLocal(dd.dataset.day + 'T00:00'); st.calMode = 'day'; renderAgenda(); return; }
  const pe = t.closest('[data-pe]'); if (pe) { editProposal(pe.dataset.pe); return; }
  if (t.closest('#findBtn')) { findModal(); return; }
});
function findModal(pre) {
  pre = pre || {};
  modal('<h2 class="sg" style="margin:0">Trouver un créneau</h2>' +
    '<label class="l" for="fT">Pour quoi ?</label><input class="f" id="fT" value="' + esc(pre.title || '') + '" placeholder="ex. Préparer le dossier UNIL">' +
    '<div class="row"><div style="flex:1"><label class="l" for="fD">Durée</label><select class="f" id="fD">' + [30, 60, 90, 120, 180].map(m => '<option value="' + m + '"' + (m === (pre.dur || 120) ? ' selected' : '') + '>' + durTxt(m) + '</option>').join('') + '</select></div>' +
    '<div style="flex:1"><label class="l" for="fW">Quand</label><select class="f" id="fW"><option value="7">Cette semaine</option><option value="14">2 semaines</option><option value="30">Ce mois</option></select></div>' +
    '<div style="flex:1"><label class="l" for="fC">Calendrier</label><select class="f" id="fC">' + Object.keys(CALS).map(k => '<option value="' + k + '">' + CALS[k] + '</option>').join('') + '</select></div></div>' +
    '<div id="fOut" style="display:flex;flex-direction:column;gap:6px"></div><div class="row"><button class="btn ok" id="fGo">Chercher</button><button class="btn" data-close>Fermer</button></div>', box => {
      const go = () => {
        const dur = +$('#fD', box).value; const sl = findSlots(dur, new Date(), addD(new Date(), +$('#fW', box).value), 4, { perDay: 1 });
        $('#fOut', box).innerHTML = sl.length ? '<span class="k">LIBRE (HORS CHABBAT, ' + S.dayStart + 'H–' + S.dayEnd + 'H)</span>' + sl.map((s, i) => '<button class="btn" style="justify-content:space-between" data-si="' + i + '">' + esc(fullDay(s.start)) + '<b>' + hm(s.start) + '–' + hm(s.end) + '</b></button>').join('') : '<p class="empty">Rien de libre sur cette période.</p>';
        $$('[data-si]', box).forEach(bt => bt.onclick = () => { const s = sl[+bt.dataset.si]; closeModal(); const p = propose({ title: $('#fT', box).value.trim() || 'Bloc de travail', start: s.start, end: s.end, cal: $('#fC', box).value, why: 'créneau libre' }); toast('Proposé. Valide-le pour l\'ajouter.'); show('agenda'); });
      };
      $('#fGo', box).onclick = go; go();
    });
}
