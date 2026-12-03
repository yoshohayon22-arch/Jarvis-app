/* ---------- capabilities ---------- */
const AI = { sample: null, mcp: null, downloads: null };
function setAiState() { const s = $('#aiState'); if (s) s.textContent = AI.sample ? 'IA connectée' : 'mode hors IA'; }

/* Firecrawl relay: the page can't call APIs directly (sandbox), so it reads JSON through the Firecrawl connector */
const FC_CACHE = {};
function findRaw(o, depth) {
  if (o == null || (depth || 0) > 6) return null;
  if (typeof o === 'string') return o;
  if (Array.isArray(o)) { for (const x of o) { const r = findRaw(x, (depth || 0) + 1); if (r) return r; } return null; }
  if (typeof o === 'object') {
    for (const k of ['rawHtml', 'html', 'markdown', 'text', 'content']) if (typeof o[k] === 'string') return o[k];
    for (const k of Object.keys(o)) { const r = findRaw(o[k], (depth || 0) + 1); if (r) return r; }
  }
  return null;
}
function parseJsonLoose(s) {
  try { return JSON.parse(s); } catch (e) {}
  const t = s.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  try { return JSON.parse(t); } catch (e) {}
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch (e) {} }
  return null;
}
async function fcJson(url, objective, ttlMs) {
  const c = FC_CACHE[url]; if (c && Date.now() - c.t < (ttlMs || 60e3)) return c.v;
  if (!AI.mcp) { const e = new Error('no_mcp'); e.code = 'no_mcp'; throw e; }
  const res = await AI.mcp.callTool('Firecrawl', 'firecrawl_scrape', { url, formats: ['rawHtml'], maxAge: 0, objective });
  let p = res && res.payload; if (typeof p === 'string') { const j = parseJsonLoose(p); if (j && !j.connections && !j.stationboard && !j.results && !j.stations) p = j; else if (j) { FC_CACHE[url] = { t: Date.now(), v: j }; return j; } }
  const raw = findRaw(p); const v = raw ? parseJsonLoose(raw) : null;
  if (!v) { const e = new Error('bad_payload'); e.code = 'bad_payload'; throw e; }
  FC_CACHE[url] = { t: Date.now(), v }; return v;
}
function fcErrText(e) {
  const c = e && e.code;
  if (c === 'no_mcp' || c === 'not_granted') return 'Il faut autoriser le connecteur Firecrawl pour cette page (c\'est lui qui va chercher les horaires TPG en direct).';
  if (c === 'needs_reauth') return 'Le connecteur Firecrawl doit être reconnecté dans les réglages de Claude.';
  if (c === 'server_not_connected') return 'Le connecteur Firecrawl n\'est pas connecté à ton compte Claude.';
  if (c === 'approval_required') return 'Claude attend ton accord pour utiliser Firecrawl. Accepte et réessaie.';
  if (c === 'server_unavailable') return 'Firecrawl ne répond pas. Réessaie dans un instant.';
  return 'Pas réussi à lire les horaires (' + esc(c || (e && e.message) || 'erreur') + ').';
}

/* ---------- polyline + map ---------- */
function decodePoly(str) {
  let i = 0, lat = 0, lng = 0; const out = [];
  while (i < str.length) {
    let b, s = 0, r = 0; do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << s; s += 5; } while (b >= 32); lat += (r & 1) ? ~(r >> 1) : (r >> 1);
    s = 0; r = 0; do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << s; s += 5; } while (b >= 32); lng += (r & 1) ? ~(r >> 1) : (r >> 1);
    out.push([lat / 1e5, lng / 1e5]);
  }
  return out;
}
const LINE_COLORS = { '12': '#F28C00', '14': '#7B3FA0', '15': '#8B5A2B', '17': '#00A6A6', '18': '#D1007A' };
const lineColor = (cat, num) => LINE_COLORS[num] || (cat === 'T' ? '#1E5BC6' : '#5B6470');
let MAP = null, tripLayer = null, homeMk = null;
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || null;
function initMap() {
  if (MAP || typeof L === 'undefined') { if (MAP) setTimeout(() => MAP.invalidateSize(), 50); return; }
  const OSM = JSON.parse($('#d-osm').textContent);
  MAP = L.map('map', { zoomControl: true, attributionControl: true, minZoom: 12, maxZoom: 17, maxBounds: [[46.15, 6.06], [46.26, 6.24]] }).setView([home().lat, home().lon], 14);
  MAP.attributionControl.setPrefix(false).addAttribution('© contributeurs <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
  const water = css('--water') || '#B9D6E8', road = css('--road') || '#FFFFFF';
  L.polygon(decodePoly(OSM.lake), { stroke: false, fillColor: water, fillOpacity: 1, interactive: false }).addTo(MAP);
  OSM.gva.riv.forEach(p => L.polyline(decodePoly(p), { color: water, weight: 9, interactive: false }).addTo(MAP));
  OSM.gva.s.forEach(p => L.polyline(decodePoly(p), { color: road, weight: 3, interactive: false }).addTo(MAP));
  OSM.gva.m.forEach(p => L.polyline(decodePoly(p), { color: road, weight: 6, interactive: false }).addTo(MAP));
  OSM.gva.tram.forEach(p => L.polyline(decodePoly(p), { color: '#9C968E', weight: 1.5, dashArray: '1 4', interactive: false }).addTo(MAP));
  [['EAUX-VIVES', 46.2025, 6.1595], ['PÂQUIS', 46.2135, 6.1485], ['CORNAVIN', 46.2105, 6.1405], ['VIEILLE-VILLE', 46.2005, 6.1482], ['PLAINPALAIS', 46.1965, 6.1405], ['CHAMPEL', 46.1905, 6.1555], ['CAROUGE', 46.1830, 6.1395], ['JONCTION', 46.2012, 6.1290], ['SERVETTE', 46.2150, 6.1290], ['ACACIAS', 46.1900, 6.1320], ['RIVE', 46.2018, 6.1535]].forEach(q =>
    L.marker([q[1], q[2]], { interactive: false, icon: L.divIcon({ className: '', html: '<span class="lbl-q">' + q[0] + '</span>', iconSize: [0, 0] }) }).addTo(MAP));
  tripLayer = L.layerGroup().addTo(MAP);
  drawHome();
}
function drawHome() {
  if (!MAP) return; if (homeMk) homeMk.remove();
  homeMk = L.marker([home().lat, home().lon], { title: 'Chez toi', icon: L.divIcon({ className: '', html: '<div class="pin" style="background:#111"></div>', iconSize: [20, 20], iconAnchor: [10, 10] }) }).addTo(MAP).bindTooltip(S.home && S.home.lat ? 'Chez toi' : 'Eaux-Vives (adresse pas encore saisie)');
}

/* ---------- trip ---------- */
function goTrip(to, at) {
  show('carte');
  $('#tTo').value = to || '';
  const d = at || new Date(Date.now() + 30 * 60000);
  $('#tDate').value = ymd(d); $('#tTime').value = hm(d);
  if (to) planTripUI();
}
function cDate(s) { return s ? new Date(s.replace(/([+-]\d\d)(\d\d)$/, '$1:$2')) : null; }
const secMin = (a, b) => Math.max(1, Math.round((b - a) / 60000));
function cleanTo(t) { t = t.trim(); return /gen[eè]v|carouge|lancy|chêne|onex|vernier|meyrin|thônex|cologny|\b12\d\d\b/i.test(t) ? t : t + ', Genève'; }
async function planTrip(to, arrive) {
  const marginMin = +S.margin || 0;
  const target = new Date(arrive.getTime() - marginMin * 60000);
  const bl = inBlock(new Date(target.getTime() - 90 * 60000), target);
  if (bl) return { blocked: bl };
  const from = $('#tFrom') && $('#tFrom').value.trim() ? $('#tFrom').value.trim() : home().lat.toFixed(5) + ',' + home().lon.toFixed(5);
  const url = 'https://transport.opendata.ch/v1/connections?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(cleanTo(to)) + '&date=' + ymd(target) + '&time=' + hm(target) + '&isArrivalTime=1&limit=4&transportations[]=tram&transportations[]=bus';
  const j = await fcJson(url, 'Horaires TPG en temps réel pour un trajet à Genève', 60e3);
  const cons = (j.connections || []).map(c => ({ c, dep: cDate(c.from.departure), arr: cDate(c.to.arrival) })).filter(x => x.arr && x.arr <= target).sort((a, b) => b.arr - a.arr);
  if (!cons.length) return { none: true, raw: j };
  return { best: cons[0].c, target, arrive, from };
}
function explain(c, arrive) {
  const steps = []; const secs = c.sections || [];
  const dep = cDate(c.from.departure), arr = cDate(c.to.arrival);
  secs.forEach((s, i) => {
    const sd = cDate(s.departure.departure), sa = cDate(s.arrival.arrival);
    const toName = (s.arrival.station && s.arrival.station.name) || s.arrival.location && s.arrival.location.name || 'l\'arrivée';
    if (s.walk || !s.journey) {
      let mins = sd && sa ? secMin(sd, sa) : (s.walk && s.walk.duration ? (s.walk.duration > 90 ? Math.round(s.walk.duration / 60) : s.walk.duration) : null);
      const last = i === secs.length - 1;
      steps.push({ walk: true, txt: last ? 'Finis à pied' + (mins ? ' : ' + mins + ' min' : '') + ' jusqu\'au rdv.' : 'Marche' + (mins ? ' ' + mins + ' min' : '') + ' jusqu\'à l\'arrêt ' + toName.replace(/^Genève,\s*/, '') + '.', s });
    } else {
      const jn = s.journey; const n = (jn.passList || []).length - 1; const isTram = jn.category === 'T';
      steps.push({ walk: false, num: jn.number, cat: jn.category, txt: 'Prends le ' + (isTram ? 'tram ' : 'bus ') + jn.number + ' direction ' + (jn.to || '').replace(/^Genève,\s*/, '') + ' à ' + (sd ? hm(sd) : '?') + (s.departure.platform ? ' (quai ' + s.departure.platform + ')' : '') + '. Descends à ' + toName.replace(/^Genève,\s*/, '') + (n > 0 ? ' (' + n + ' arrêt' + (n > 1 ? 's' : '') + ')' : '') + '.', s });
    }
  });
  const first = steps[0] && steps[0].walk ? cDate(c.sections[0].departure.departure) || dep : dep;
  const ahead = Math.round((arrive - arr) / 60000);
  const head = 'Sors à ' + hm(first || dep) + '. Tu arrives à ' + hm(arr) + ', ' + ahead + ' min avant ton rdv. ' + (steps.filter(x => !x.walk).length === 0 ? 'Le plus simple, c\'est à pied.' : steps.filter(x => !x.walk).length === 1 ? 'Direct, sans changement.' : 'Un changement.');
  return { head, steps, dep: first || dep, arr };
}
function drawTrip(c) {
  if (!MAP) return; tripLayer.clearLayers(); const pts = [];
  (c.sections || []).forEach(s => {
    const co = x => x && x.coordinate && x.coordinate.x ? [x.coordinate.x, x.coordinate.y] : null;
    const a = co(s.departure.station || s.departure.location), b = co(s.arrival.station || s.arrival.location);
    if (s.journey) {
      const line = (s.journey.passList || []).map(p => co(p.station)).filter(Boolean);
      const col = lineColor(s.journey.category, s.journey.number);
      if (line.length > 1) { L.polyline(line, { color: '#fff', weight: 9 }).addTo(tripLayer); L.polyline(line, { color: col, weight: 5 }).addTo(tripLayer); pts.push(...line); }
      if (a) L.circleMarker(a, { radius: 6, color: col, weight: 3, fillColor: '#fff', fillOpacity: 1 }).addTo(tripLayer).bindTooltip((s.departure.station.name || '').replace(/^Genève,\s*/, ''));
      if (b) L.circleMarker(b, { radius: 6, color: col, weight: 3, fillColor: '#fff', fillOpacity: 1 }).addTo(tripLayer).bindTooltip((s.arrival.station.name || '').replace(/^Genève,\s*/, ''));
    } else if (a && b) { L.polyline([a, b], { color: '#111', weight: 3, dashArray: '2 8', lineCap: 'round' }).addTo(tripLayer); pts.push(a, b); }
  });
  const last = (c.sections || []).slice(-1)[0]; const dst = last && (last.arrival.station || last.arrival.location);
  if (dst && dst.coordinate && dst.coordinate.x) { L.marker([dst.coordinate.x, dst.coordinate.y], { icon: L.divIcon({ className: '', html: '<div class="pin" style="background:var(--acc)"></div>', iconSize: [20, 20], iconAnchor: [10, 10] }) }).addTo(tripLayer); pts.push([dst.coordinate.x, dst.coordinate.y]); }
  if (pts.length) MAP.fitBounds(L.latLngBounds(pts).pad(0.25), { maxZoom: 16 });
}
function tripHTML(r, toLabel) {
  if (r.blocked) return '<div class="card"><b>' + esc(r.blocked.label) + '</b><span>Ça tombe pendant ' + esc(r.blocked.label) + ' (fin ' + esc(dayLabel(r.blocked.end)) + ' ' + hm(r.blocked.end) + '). Je ne calcule pas de trajet en transports à ce moment-là.</span></div>';
  if (r.none) return '<div class="card"><b>Pas de trajet tram/bus trouvé</b><span class="small">Vérifie l\'adresse (ajoute la rue et le numéro) ou essaie un nom d\'arrêt.</span></div>';
  const x = explain(r.best, r.arrive);
  return '<div class="card" style="gap:10px"><span class="k">TRAJET · ' + esc(toLabel.toUpperCase()) + '</span><b class="sg" style="font-size:22px;line-height:1.15">' + esc(x.head) + '</b>' +
    x.steps.map(s => '<div class="step">' + (s.walk ? '<span class="sd w" title="à pied"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="13" cy="4" r="2"/><path d="m9 21 2-6 3 3v4M7 12l3-4 4 1 2 3 3 1M10 8l-1 6"/></svg></span>' : '<span class="ln" style="background:' + lineColor(s.cat, s.num) + '">' + esc(s.num) + '</span>') + '<span style="font-weight:600;padding-top:4px">' + esc(s.txt) + '</span></div>').join('') +
    '<span class="small muted">Horaires TPG en direct (transport.opendata.ch) · marge ' + S.margin + ' min · à pied tracé en pointillé (approximatif)</span></div>';
}
async function planTripUI() {
  const to = $('#tTo').value.trim(); if (!to) { $('#tTo').focus(); return; }
  const arrive = parseLocal(($('#tDate').value || ymd(new Date())) + 'T' + ($('#tTime').value || hm(new Date(Date.now() + 3600e3))));
  $('#tripOut').innerHTML = '<p class="thinking">Je regarde les horaires TPG…</p>';
  initMap();
  try { const r = await planTrip(to, arrive); $('#tripOut').innerHTML = tripHTML(r, to); if (r.best) drawTrip(r.best); return r; }
  catch (e) { $('#tripOut').innerHTML = '<div class="card"><b>Horaires indisponibles</b><span class="small">' + fcErrText(e) + '</span></div>'; return { error: e }; }
}
document.addEventListener('submit', e => { if (e.target.id === 'tripForm') { e.preventDefault(); planTripUI(); } });
document.addEventListener('click', async e => {
  if (!e.target.closest('#tDeps')) return;
  $('#tripOut').innerHTML = '<p class="thinking">Je cherche l\'arrêt le plus proche…</p>';
  try {
    let station = $('#tFrom').value.trim();
    if (!station) { const j = await fcJson('https://transport.opendata.ch/v1/locations?x=' + home().lat.toFixed(5) + '&y=' + home().lon.toFixed(5) + '&type=station', 'Arrêts TPG proches du domicile', 864e5); const s = (j.stations || []).find(z => z.id); station = s ? s.name : 'Genève, Rive'; }
    const j = await fcJson('https://transport.opendata.ch/v1/stationboard?station=' + encodeURIComponent(station) + '&limit=12&transportations[]=tram&transportations[]=bus', 'Prochains départs TPG en temps réel', 30e3);
    const rows = (j.stationboard || []).slice(0, 10);
    $('#tripOut').innerHTML = '<div class="card"><span class="k">PROCHAINS DÉPARTS · ' + esc(((j.station && j.station.name) || station).replace(/^Genève,\s*/, '').toUpperCase()) + '</span>' +
      (rows.length ? rows.map(r => { const d = cDate(r.stop.departure); const dl = r.stop.delay ? ' <span style="color:var(--accink)">+' + r.stop.delay + '</span>' : ''; return '<div class="dep"><span class="ln" style="background:' + lineColor(r.category, r.number) + '">' + esc(r.number) + '</span><span style="flex:1">' + esc((r.to || '').replace(/^Genève,\s*/, '')) + '</span><span class="sg">' + (d ? hm(d) : '') + dl + '</span><span class="small muted">' + (d ? Math.max(0, Math.round((d - new Date()) / 60000)) + ' min' : '') + '</span></div>'; }).join('') : '<p class="empty">Aucun départ trouvé.</p>') + '</div>';
  } catch (err) { $('#tripOut').innerHTML = '<div class="card"><b>Départs indisponibles</b><span class="small">' + fcErrText(err) + '</span></div>'; }
});
