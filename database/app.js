'use strict';
/* VIA Wildlife Database. Plain JavaScript, no libraries. Data lives in Supabase; see setup.sql for the access rules. */
const CFG = window.WHM_CONFIG, Y0 = 2020, Y1 = 2030;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = { get(k, d) { try { return JSON.parse(localStorage.getItem('whm.' + k)) ?? d } catch { return d } }, set(k, v) { try { localStorage.setItem('whm.' + k, JSON.stringify(v)); return true } catch { return false } }, del(k) { try { localStorage.removeItem('whm.' + k) } catch { } } };
const sum = a => a.reduce((x, y) => x + y, 0), fmt = (n, d = 0) => Number(n || 0).toLocaleString('en-GB', { maximumFractionDigits: d });
const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const dshow = d => d ? `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '';
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` };
const clock = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()) };

/* ---------- workbook reference ---------- */
const ZONES = [['RWY', 'RWY', 7, 'Runway Zone', '50 m from centreline, 3 km long, below 50 m'], ['IF', 'IF', 6, 'Inflight Zone', '108 m from runway centreline, 3 km long, below 50 m'], ['TXY', 'TXY', 5, 'Taxiway Zone', '40 m each side of the taxiway centreline'], ['GS', 'GS', 4, 'Grass / Strip Zone', 'Grass between the runway and the taxiways'], ['PA', 'PA', 3, 'Apron / Parking Bay Zone', 'Parking bays, aprons and hangar areas'], ['PZ', 'PZ', 2, 'Airside Perimeter Zone', 'Near the perimeter fence, away from the runway'], ['LS', 'LS1', 1, 'Landside', 'Outside the airside fence, seen from airside']];
const RS = Object.fromEntries(ZONES.map(z => [z[0], z[2]]));
const LV = { VH: 'VERY HIGH', H: 'HIGH', M: 'MODERATE', L: 'LOW' };
const RSHB = [[1, 'Non-hazardous', 'Not observed on or near the runway'], [1.5, 'Low', 'Flying over the runway above 50 m'], [2.5, 'Moderate', 'Flying over the runway below 50 m, or soaring and hovering above 50 m'], [5, 'High', 'Regularly standing or walking on the runway, or soaring over it below 50 m, but reacts early to aircraft'], [10, 'Very High', 'Remains on the runway and reacts late to approaching aircraft']];
const WATCH = { LOW: 'Normal bird activity on and above the airfield, with a low probability of hazard.', MODERATE: 'Concentrations of birds in locations that represent a probable hazard to safe flying operations.', SEVERE: 'Heavy concentration of birds on or immediately above the active runway or other specific locations, an immediate hazard to safe flying operations.', ALERT: 'Weather, time of day and seasonal conditions make an influx of birds onto the airfield likely.' };
const watchOf = n => n <= 10 ? 'LOW' : n < 20 ? 'MODERATE' : n <= 30 ? 'SEVERE' : 'ALERT';
/* same arithmetic as the workbook: SSBR = sum(zone x RS) x RSHB x BM; average zone risk = SSBR / zones with birds */
function risk(e) { let s = 0, n = 0, t = 0; for (const [k] of ZONES) { const v = +e.z?.[k] || 0; if (v) { s += v * RS[k]; n++; t += v } } const ssbr = s * (+e.rshb || 0) * (+e.bm || 0); return { t, n, ssbr, avg: n ? ssbr / n : 0 } }
const lvSp = a => a > 1000 ? 'VH' : a > 100 ? 'H' : a > 10 ? 'M' : 'L', lvForm = a => a >= 1000 ? 'VH' : lvSp(a);
function formRisk(c) { let t = 0, a = 0; for (const e of c.entries || []) { const r = risk(e); t += r.t; a += r.avg } return { t, a, l: lvForm(a) } }
const lvl = l => `<span class="lvl ${l}">${LV[l]}</span>`, sign = k => { const z = ZONES.find(z => z[0] === k); return `<span class="sign ${k}" title="${esc(z[3])}">${z[1]}</span>` };

/* ---------- forms ---------- */
const WIND = ['North', 'North North East', 'North East', 'East North East', 'East', 'East South East', 'South East', 'South South East', 'South', 'South South West', 'South West', 'West South West', 'West', 'West North West', 'North West', 'North North West'];
const SKY = ['Clear', 'Fine', 'Partly Cloudy', 'Mostly Cloudy', 'Cloudy', 'Overcast', 'Hazy', 'Slight Showers', 'Showers', 'Moderate Rain', 'Heavy Rain'];
const AREAS = ['RWY', 'TWY', 'GZ', 'APRON', 'PB', 'PZ', 'IZ'], ACTIONS = ['Laser', 'Vehicle', 'Horn', 'Clap', 'Scarecrow', 'Stones'];
const spNames = () => DB.species.map(s => s.name);
const past = (t, k) => () => [...new Set(DB[t].map(r => r[k]).filter(Boolean))].sort();
const people = () => [...new Set([...DB.counts.map(c => c.observer), ...DB.dispersals.flatMap(d => d.officers), ...DB.strikes.flatMap(s => [s.entered_by, s.notifier_name])].filter(Boolean))].sort();
const T = {
  counts: { one: 'Wildlife count', many: 'Wildlife counts', about: 'Birds and wildlife in each risk zone, with the risk score worked out as you type', req: ['date', 'observer'] },
  dispersals: { one: 'Wildlife dispersal', many: 'Wildlife dispersals', about: 'Species moved on, areas, and the methods used', req: ['date'] },
  hazards: {
    one: 'Hazard surveillance', many: 'Hazard surveillance', about: 'Carcasses, nests, cats, cages and other hazards found', req: ['date', 'location'],
    secs: [['', [['date', 'Date', 'date', 3], ['time', 'Time', 'time', 3], ['location', 'Location', 'list', 6, past('hazards', 'location')], ['control_method', 'Control method', 'chips', 6, () => [...new Set(['Carcass removed', 'Bird nest removed', 'Cat cage placement', 'Cat caught', "Cat dispersed to Hulhumale'", 'Cable tie spikes installation', 'Identified and requested for removal', ...DB.hazards.map(h => h.control_method).filter(Boolean)])].slice(0, 12)], ['species', 'Species', 'list', 3, spNames], ['number', 'Number', 'int', 3], ['remarks', 'Remarks', 'area', 6]]]]
  },
  strikes: {
    one: 'Bird strike', many: 'Bird strikes', about: 'Aircraft, species, phase of flight and what happened', req: ['date', 'species'],
    secs: [['The strike', [['strike_no', 'Strike no.', 'int', 2], ['date', 'Date', 'date', 2], ['time', 'Local time', 'time', 2], ['status', 'Status', 'chips', 3, () => ['Confirmed', 'Suspected']], ['runway', 'Runway used', 'chips', 3, () => ['18', '36']], ['phase', 'Phase of flight', 'chips', 6, () => ['Parked', 'Taxi', 'Take-off Run', 'Climb', 'En Route', 'Descent', 'Approach', 'Landing']]]],
    ['Aircraft', [['operator', 'Operator', 'list', 3, past('strikes', 'operator')], ['call_sign', 'Call sign / flight', 'text', 3], ['aircraft_type', 'Make / model', 'list', 3, past('strikes', 'aircraft_type')], ['registration', 'Registration', 'text', 3], ['parts_struck', 'Parts struck', 'int', 3], ['parts_damaged', 'Parts damaged', 'int', 3], ['effect', 'Effect on flight', 'list', 6, () => ['None', 'Aborted take-off', 'Precautionary landing', 'Engine shut down', 'Delay']]]],
    ['Birds and conditions', [['species', 'Bird name', 'list', 6, spNames], ['number_struck', 'Number struck', 'int', 3], ['number_seen', 'Number seen', 'int', 3], ['size', 'Size of bird', 'chips', 3, () => ['Small', 'Medium', 'Large']], ['sky', 'Sky condition', 'chips', 3, () => ['No cloud', 'Some cloud', 'Overcast']], ['pilot_warned', 'Pilot warned of birds', 'yn', 3]]],
    ['Report', [['reported_by', 'Reported by', 'list', 3, () => ['ATC', 'Ramp', 'Pilot', 'Engineer']], ['narrative', 'Narrative', 'area', 6], ['notifier_name', 'Person notifying', 'list', 2, people], ['notifier_date', 'Notified on', 'date', 2], ['notifier_contact', 'Contact', 'text', 2], ['entered_by', 'Entered by', 'list', 3, people], ['entered_date', 'Entered on', 'date', 3], ['remarks', 'Remarks', 'area', 6]]]]
  },
  watch_reports: {
    one: 'Bird watch report', many: 'Bird watch reports', about: 'Bird watch condition: low, moderate, severe or alert', req: ['date', 'condition'],
    secs: [['Condition', [['bird_number', 'Number of birds', 'int', 2], ['report_no', 'Report no.', 'text', 2], ['time', 'Time of day', 'time', 2], ['condition', 'Condition (set from the number of birds; change it if needed)', 'chips', 6, () => Object.keys(WATCH)], ['date', 'Issue date', 'date', 3], ['review_date', 'Review date', 'date', 3], ['location', 'Location', 'list', 6, past('watch_reports', 'location')], ['birds', 'Type and number of birds / wildlife', 'area', 6], ['strategies', 'Management strategies implemented', 'yn', 3], ['notam', 'NOTAM', 'yn', 3]]],
    ['Prepared by', [['prepared_by', 'Name', 'list', 3, people], ['designation', 'Designation', 'text', 3], ['department', 'Company / department', 'text', 3], ['mobile', 'Mobile', 'text', 3], ['phone', 'Phone', 'text', 3], ['fax', 'Fax', 'text', 3], ['email', 'Email', 'text', 6], ['remarks', 'Remarks', 'area', 6]]]]
  }
};
const TABLES = Object.keys(T);
let DB = blank(), me = null, session = ls.get('session', null), F = { y: null, m: '', s: '' }, loadedAt = null, loadErr = '';
function blank() { return { species: [], counts: [], dispersals: [], hazards: [], strikes: [], watch_reports: [] } }
const canEdit = () => me && ['officer', 'admin'].includes(me.role), isAdmin = () => me?.role === 'admin';

/* ---------- Supabase ---------- */
class ApiErr extends Error { constructor(m, st) { super(m); this.st = st } }
async function call(path, o = {}, auth = true) {
  const h = { apikey: CFG.key, 'Content-Type': 'application/json', ...o.headers };
  if (auth) { await fresh(); h.Authorization = 'Bearer ' + session.access_token }
  let r; try { r = await fetch(CFG.url + path, { ...o, headers: h, body: o.body === undefined ? undefined : JSON.stringify(o.body) }) } catch { throw new ApiErr('No connection to the database', 0) }
  const tx = await r.text(); let d = null; try { d = tx ? JSON.parse(tx) : null } catch { }
  if (!r.ok) throw new ApiErr(d?.msg || d?.error_description || d?.message || 'The database returned error ' + r.status, r.status);
  return d;
}
function keep(s) { session = { access_token: s.access_token, refresh_token: s.refresh_token, exp: Date.now() + (s.expires_in || 3600) * 1000, uid: s.user.id, email: s.user.email }; ls.set('session', session) }
let refreshing = null;
async function fresh() {
  if (!session) throw new ApiErr('Please sign in again', 401);
  if (session.exp - Date.now() > 60000) return;
  refreshing ||= call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh_token } }, false).then(keep).finally(() => refreshing = null);
  try { await refreshing } catch (e) { if (e.st >= 400 && e.st < 500 && e.st !== 429) { session = null; ls.del('session'); render() } throw e }
}
const getAll = async (t, q) => { let a = [], p; do { p = await call(`/rest/v1/${t}?${q}&limit=1000&offset=${a.length}`); a = a.concat(p) } while (p.length === 1000); return a };
const boxKey = () => 'outbox.' + session?.uid, outbox = () => ls.get(boxKey(), []);
const cols = { species: 'id,name,local_name,scientific_name,body_mass,rshb,length,wingspan,weight,sort,on_form'.split(','), counts: 'id,date,time,observer,rain_24h,wind_direction,wind_speed,temperature,weather,remarks,entries'.split(','), dispersals: 'id,form_no,date,start_time,end_time,actions,officers,mndf,remarks,lines'.split(',') };
for (const t of ['hazards', 'strikes', 'watch_reports']) cols[t] = ['id', ...T[t].secs.flatMap(s => s[1].map(f => f[0]))];
const strip = (t, r) => Object.fromEntries(cols[t].map(k => [k, r[k] === '' || r[k] === undefined ? null : r[k]]));
const put = (t, rows, dup = 'merge') => call(`/rest/v1/${t}?on_conflict=id`, { method: 'POST', body: rows, headers: { Prefer: `resolution=${dup}-duplicates,return=minimal` } });
function local(t, r) { const i = DB[t].findIndex(x => x.id === r.id); if (i < 0) DB[t].push(r); else DB[t][i] = { ...DB[t][i], ...r } }
async function load() {
  if (!session) return;
  try {
    const s = await call('/rest/v1/staff?select=*&user_id=eq.' + session.uid); me = s[0] || { role: 'pending' }; ls.set('me', { ...me, uid: session.uid }); loadErr = '';
    if (me.role !== 'pending') {
      const [sp, ...rest] = await Promise.all([getAll('species', 'select=*&order=sort.asc.nullslast,name'), ...TABLES.map(t => getAll(t, 'select=*&order=date.desc,id'))]);
      DB = { species: sp }; TABLES.forEach((t, i) => DB[t] = rest[i]); loadedAt = new Date(); ls.set('cache', { uid: session.uid, db: DB });
    }
  } catch (e) {
    if (e.st === 401) return; loadErr = e.message;
    const c = ls.get('cache'), m = ls.get('me'); if (!loadedAt && c?.uid === session?.uid) { DB = c.db; if (m?.uid === session.uid) me = m }
  }
  if (session) for (const o of outbox()) local(o.t, o.r);
}
async function flush() {
  if (!session || flush.on) return; flush.on = true; let sent = 0;
  try { while (outbox().length) { const o = outbox()[0]; try { await put(o.t, [o.r]) } catch (e) { if (!(e.st >= 400 && e.st < 500) || e.st === 401 || e.st === 429) break; toast(`One saved ${T[o.t].one.toLowerCase()} was refused: ${e.message}`); const b = ls.get('refused', []); b.push(o); ls.set('refused', b) } ls.set(boxKey(), outbox().filter(x => x.k !== o.k)); sent++ } } finally { flush.on = false }
  if (sent) { await load(); if (!location.hash.startsWith('#/new') && !location.hash.startsWith('#/edit')) render(); toast('Saved records are now in the cloud') }
}
async function save(t, r) {
  r = strip(t, r);
  try { await put(t, [r]); local(t, r); ls.set('cache', { uid: session.uid, db: DB }); toast('Saved to the cloud') }
  catch (e) {
    if (e.st !== 0 && e.st < 500) throw e;
    if (!ls.set(boxKey(), [...outbox().filter(x => x.r.id !== r.id), { k: crypto.randomUUID(), t, r }])) throw new Error('No connection, and this device has no space to keep the record. Leave this page open and try again.');
    local(t, r); toast('No signal. Kept on this device and sent when you are back online');
  }
}

/* ---------- helpers ---------- */
let tt; function toast(m) { $('#toast').textContent = m; clearTimeout(tt); tt = setTimeout(() => $('#toast').textContent = '', 4500) }
const inF = (r, y = F.y, m = F.m) => r.date.slice(0, 4) === String(y) && (!m || r.date.slice(5, 7) === m);
const years = () => Array.from({ length: Y1 - Y0 + 1 }, (_, i) => Y1 - i);
const opts = (a, v) => a.map(o => { const [k, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}"${String(k) === String(v ?? '') ? ' selected' : ''}>${esc(l)}</option>` }).join('');
/* "3 Cattle Egret & 1 Bat" is two species */
const spOf = s => String(s || 'Unknown').split(/&|,|\+/).map(x => x.replace(/^\s*\d+\s*/, '').trim()).filter(Boolean);
const tally = a => { const m = new Map(); for (const [k, v] of a) if (k) m.set(k, (m.get(k) || 0) + v); return [...m].sort((x, y) => y[1] - x[1]) };
const byMonth = (rows, f) => MON.map((_, i) => f(rows.filter(r => +r.date.slice(5, 7) === i + 1)));

/* ---------- charts (SVG, so they print cleanly) ---------- */
function nice(m) { if (m <= 4) return 4; const p = 10 ** Math.floor(Math.log10(m)); return [1, 2, 4, 6, 8, 10].find(k => k * p >= m) * p }
function bars(labels, sets, { w = innerWidth < 700 ? 400 : 560, h = 210, act } = {}) {
  const L = 42, B = 24, Tp = 16, mx = nice(Math.max(0, ...sets.flatMap(s => s.v))), iw = w - L, ih = h - B - Tp, st = iw / labels.length, n = sets.length, bw = Math.min(26, st * .72 / n), y = v => Tp + ih - v / mx * ih;
  let o = [0, .5, 1].map(k => `<line x1="${L}" x2="${w}" y1="${y(mx * k)}" y2="${y(mx * k)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(mx * k) + 4}" text-anchor="end">${fmt(mx * k, 1)}</text>`).join('');
  const top = Math.max(...sets[0].v);
  labels.forEach((l, i) => {
    const x = L + st * i + st / 2 - n * (bw + 2) / 2 + 1;
    [...sets].reverse().forEach((s, j) => { const v = s.v[i]; if (v > 0) { const hh = Math.max(2, v / mx * ih), r = Math.min(4, hh), X = x + j * (bw + 2), Y = Tp + ih; o += `<path fill="${s.c}" d="M${X},${Y}v${-(hh - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${hh - r}z"/>` } });
    if (top && sets[0].v[i] === top) o += `<text class="v" x="${x + (n - 1) * (bw + 2) + bw / 2}" y="${y(top) - 5}" text-anchor="middle">${fmt(top, 1)}</text>`;
    o += `<text x="${L + st * i + st / 2}" y="${h - 6}" text-anchor="middle">${esc(l)}</text><rect class="hit${act ? ' go' : ''}" ${act ? `data-act="${act}" data-v="${i}"` : ''} x="${L + st * i}" y="0" width="${st}" height="${h}" data-tip="${esc(l + '\n' + sets.map(s => s.n + ': ' + fmt(s.v[i], 1)).join('\n'))}"/>`;
  });
  const lg = n > 1 ? `<div class="row small mute">${sets.map(s => `<span class="row" style="gap:.35rem"><i style="width:12px;height:12px;border-radius:3px;background:${s.c}"></i>${esc(s.n)}</span>`).join('')}</div>` : '';
  return lg + `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(sets.map(s => s.n).join(' and '))} by ${labels.length === 12 ? 'month' : 'group'}">${o}</svg>`;
}
/* every count on a log scale, against the workbook's 10 / 100 / 1000 limits */
function riskDots(cs, { w = 980, h = 270, link = true } = {}) {
  const L = 78, B = 24, y = v => { const k = Math.log10(Math.min(10000, Math.max(1, v))); return h - B - k / 4 * (h - B - 10) };
  const m0 = F.m ? +F.m - 1 : 0, a = Date.UTC(F.y, m0, 1), b = F.m ? Date.UTC(F.y, m0 + 1, 1) : Date.UTC(F.y + 1, 0, 1), x = d => L + 10 + (Date.parse(d) - a) / (b - a) * (w - L - 20);
  let o = [['VH', 1000, 10000], ['H', 100, 1000], ['M', 10, 100], ['L', 1, 10]].map(([l, p, q]) => `<rect x="${L}" y="${y(q)}" width="${w - L}" height="${y(p) - y(q)}" fill="var(--${l.toLowerCase()})" opacity=".09"/><text x="${L - 6}" y="${(y(p) + y(q)) / 2 + 4}" text-anchor="end">${LV[l]}</text>${p > 1 ? `<line x1="${L}" x2="${w}" y1="${y(p)}" y2="${y(p)}" stroke="var(--line)"/><text x="${w - 3}" y="${y(p) - 3}" text-anchor="end">${p}</text>` : ''}`).join('');
  if (F.m) { const n = new Date(b - 1).getUTCDate(); for (let d = 1; d <= n; d += 5) o += `<text x="${x(`${F.y}-${F.m}-${pad(d)}`)}" y="${h - 6}" text-anchor="middle">${d}</text>` } else MON.forEach((m, i) => o += `<text x="${x(`${F.y}-${pad(i + 1)}-15`)}" y="${h - 6}" text-anchor="middle">${m}</text>`);
  for (const c of cs) { const r = formRisk(c); o += `<g class="go" ${link ? `data-act="open" data-v="counts/${c.id}"` : ''} data-tip="${esc(`${dshow(c.date)} ${(c.time || '').slice(0, 5)}\nScore ${fmt(r.a, 1)}: ${LV[r.l]}\n${fmt(r.t)} counted by ${c.observer}`)}"><circle cx="${x(c.date)}" cy="${y(r.a)}" r="12" fill="transparent"/><circle cx="${x(c.date)}" cy="${y(r.a)}" r="5.5" fill="var(--${r.l.toLowerCase()})" stroke="var(--card)" stroke-width="2"/></g>` }
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Risk score of each wildlife count">${o}</svg>`;
}
const hbars = (rows, { act, sel, d = 0, color } = {}) => { const m = Math.max(...rows.map(r => r[1]), 1), t = act ? 'button' : 'div'; return rows.map(([k, v, l]) => `<${t} class="hb" ${act ? `type="button" data-act="${act}" data-v="${esc(k)}" aria-pressed="${sel === k}"` : ''}><span>${esc(k)}</span><i style="width:${v / m * 100}%${color ? ';background:' + color(v) : ''}"></i><b>${l || fmt(v, d)}</b></${t}>`).join('') };
const none = (t, m) => `<p class="empty">${m || 'Nothing recorded for this period yet.'}${canEdit() && t ? `<br><a href="#/new/${t}">Add a ${T[t].one.toLowerCase()}</a>` : ''}</p>`;

/* ---------- pages ---------- */
function sets(y = F.y, m = F.m) {
  const cs = DB.counts.filter(c => inF(c, y, m)).map(c => F.s ? { ...c, entries: c.entries.filter(e => e.sp === F.s) } : c);
  const ds = DB.dispersals.filter(c => inF(c, y, m)).map(d => F.s ? { ...d, lines: d.lines.filter(l => l.sp === F.s) } : d).filter(d => !F.s || d.lines.length);
  return { cs, ds, st: DB.strikes.filter(s => inF(s, y, m) && (!F.s || spOf(s.species).includes(F.s))), hz: DB.hazards.filter(h => inF(h, y, m) && (!F.s || h.species === F.s)) };
}
function kpis({ cs, ds, st, hz }) {
  const tot = sum(cs.map(c => formRisk(c).t)), ln = ds.flatMap(d => d.lines), avg = cs.length ? sum(cs.map(c => formRisk(c).a)) / cs.length : 0;
  const k = (l, v, s) => `<div class="kpi"><span class="small mute">${l}</span><b>${v}</b><span class="small mute">${s}</span></div>`;
  return `<div class="kpis">${k('Wildlife counted', fmt(tot), `${fmt(cs.length)} counts`)}${k('Average per count', cs.length ? fmt(tot / cs.length, 1) : '–', 'animals')}${k('Average risk score', cs.length ? fmt(avg) : '–', cs.length ? lvl(lvForm(avg)) : 'no counts')}${k('Bird strikes', fmt(st.length), `${st.filter(s => s.status === 'Confirmed').length} confirmed`)}${k('Dispersals', fmt(ds.length), ln.length ? `${fmt(ln.filter(l => l.ok).length / ln.length * 100)}% moved on` : 'none')}${k('Hazards found', fmt(hz.length), 'surveillance entries')}</div>`;
}
function heat(cs) {
  const m = {}; for (const c of cs) for (const e of c.entries) { const o = m[e.sp] ||= { t: 0 }; for (const [k] of ZONES) { const v = +e.z[k] || 0; o[k] = (o[k] || 0) + v; o.t += v } }
  const r = Object.entries(m).filter(x => x[1].t).sort((a, b) => b[1].t - a[1].t).slice(0, 10), mx = Math.max(1, ...r.flatMap(([, o]) => ZONES.map(z => o[z[0]])));
  return r.length ? `<div class="tw"><table class="heat"><thead><tr><th>Species</th>${ZONES.map(z => `<th>${sign(z[0])}</th>`).join('')}<th>Total</th></tr></thead><tbody>${r.map(([n, o]) => `<tr><td>${esc(n)}</td>${ZONES.map(([k]) => { const p = o[k] ? .12 + .78 * Math.sqrt(o[k] / mx) : 0; return `<td class="z" style="background:rgba(var(--seq),${p.toFixed(2)})${p > .6 ? ';color:#fff' : ''}">${o[k] ? fmt(o[k]) : ''}</td>` }).join('')}<td class="n"><b>${fmt(o.t)}</b></td></tr>`).join('')}</tbody></table></div>` : '';
}
function dash() {
  const d = sets(), { cs, ds, st } = d, all = sets(F.y, ''), prev = sets(F.y - 1, '');
  const sp = tally(cs.flatMap(c => c.entries.map(e => [e.sp, risk(e).t]))).filter(x => x[1]).slice(0, 10);
  const rk = tally(cs.flatMap(c => c.entries.map(e => [e.sp, risk(e).avg / cs.length]))).filter(x => x[1] >= .05).slice(0, 10);
  const avgBy = s => byMonth(s.cs, r => r.length ? sum(r.map(c => formRisk(c).t)) / r.length : 0), hasP = prev.cs.length > 0;
  const yc = String(F.y), yp = String(F.y - 1), cmp = (a, b, has) => [{ n: yc, v: a, c: 'var(--bar)' }, ...(has ? [{ n: yp, v: b, c: 'var(--bar2)' }] : [])];
  const hrs = [6, 8, 10, 12, 14, 16, 18], hc = hrs.map(h => { const r = cs.filter(c => c.time && +c.time.slice(0, 2) >= h && +c.time.slice(0, 2) < h + 2); return r.length ? sum(r.map(c => formRisk(c).t)) / r.length : 0 });
  const card = (c, t, s, b) => `<section class="card c${c}"><h2>${t}</h2><p class="small mute">${s}</p>${b}</section>`;
  const yrs = years().reverse(), ys = yrs.map(y => DB.strikes.filter(s => inF(s, y, '') && (!F.s || spOf(s.species).includes(F.s))).length);
  const latest = TABLES.flatMap(t => DB[t].filter(r => inF(r)).map(r => ({ t, r }))).sort((a, b) => (b.r.date + (b.r.time || b.r.start_time || '')).localeCompare(a.r.date + (a.r.time || a.r.start_time || ''))).slice(0, 7);
  const spAll = [...new Set([...spNames(), ...DB.counts.flatMap(c => c.entries.map(e => e.sp))])].sort();
  return `<div class="head"><h1>Dashboard</h1><span class="sp"></span>${canEdit() ? '<a class="btn pri" href="#/new">New record</a>' : ''}</div>
  <div class="filters"><select data-f="y" aria-label="Year">${opts(years(), F.y)}</select><select data-f="m" aria-label="Month">${opts([['', 'All months'], ...MON.map((m, i) => [pad(i + 1), m])], F.m)}</select><select data-f="s" aria-label="Species">${opts([['', 'All species'], ...spAll], F.s)}</select></div>
  ${kpis(d)}<div class="grid">
  ${card(12, 'Risk score of each count', 'Total average zone risk score per count form. Select a dot to open the form.', cs.length ? riskDots(cs, innerWidth < 700 ? { w: 420, h: 290 } : {}) : none('counts'))}
  ${card(6, 'Average wildlife per count', 'Select a month to focus on it.', all.cs.length ? bars(MON, cmp(avgBy(all), avgBy(prev), hasP), { act: 'month' }) : none('counts'))}
  ${card(6, 'Bird strikes by month', 'Select a month to focus on it.', all.st.length || prev.st.length ? bars(MON, cmp(byMonth(all.st, r => r.length), byMonth(prev.st, r => r.length), prev.st.length > 0), { act: 'month' }) : none('strikes'))}
  ${card(12, 'Where wildlife was counted', 'Totals by risk zone, ten most counted species.', heat(cs) || none('counts'))}
  ${card(6, 'Species carrying the most risk', 'Average zone risk added per count. Select one to filter.', rk.length ? hbars(rk, { act: 'species', sel: F.s, d: 1, color: v => `var(--${lvSp(v).toLowerCase()})` }) + `<p class="row small" style="margin-top:.6rem">${['VH', 'H', 'M', 'L'].map(lvl).join(' ')}</p>` : none('counts'))}
  ${card(6, 'Most counted species', 'Select one to filter.', sp.length ? hbars(sp, { act: 'species', sel: F.s }) : none('counts'))}
  ${card(6, 'Strikes by species', 'A strike with two species counts under both.', st.length ? hbars(tally(st.flatMap(s => spOf(s.species).map(x => [x, 1]))).slice(0, 8)) : none('strikes'))}
  ${card(6, 'Strikes by phase of flight', 'All strikes in this period.', st.length ? hbars(tally(st.map(s => [s.phase || 'Not stated', 1]))) : none('strikes'))}
  ${card(6, 'Time of day', 'Average wildlife per count, by start time.', cs.length ? bars(hrs.map(h => `${pad(h)}–${pad(h + 2)}`), [{ n: 'Average per count', v: hc, c: 'var(--bar)' }]) : none('counts'))}
  ${card(6, 'Dispersals by month', 'Select a month to focus on it.', all.ds.length || prev.ds.length ? bars(MON, cmp(byMonth(all.ds, r => r.length), byMonth(prev.ds, r => r.length), prev.ds.length > 0), { act: 'month' }) : none('dispersals'))}
  ${card(6, `Bird strikes ${Y0} to ${Y1}`, 'Select a year to open it.', sum(ys) ? bars(yrs.map(String), [{ n: 'Strikes', v: ys, c: 'var(--bar)' }], { act: 'year' }) : none('strikes', 'No bird strikes recorded yet.'))}
  ${card(6, 'Latest records', 'Newest first.', latest.length ? `<table><tbody>${latest.map(({ t, r }) => `<tr class="go" data-act="open" data-v="${t}/${r.id}"><td>${dshow(r.date)}</td><td><a href="#/edit/${t}/${r.id}">${T[t].one}</a></td><td>${brief(t, r)}</td></tr>`).join('')}</tbody></table>` : none('counts'))}
  </div>`;
}
const brief = (t, r) => t === 'counts' ? lvl(formRisk(r).l) : t === 'dispersals' ? esc([...new Set(r.lines.map(l => l.sp))].slice(0, 3).join(', ')) : t === 'hazards' ? esc(r.location) : t === 'strikes' ? esc([r.species, r.operator].filter(Boolean).join(', ')) : esc(r.condition);

const LIST = {
  counts: [['Observer', r => esc(r.observer)], ['Wildlife', r => fmt(formRisk(r).t), 1], ['Score', r => fmt(formRisk(r).a, 1), 1], ['Risk level', r => lvl(formRisk(r).l)]],
  dispersals: [['Form', r => esc(r.form_no), 1], ['Species', r => esc([...new Set(r.lines.map(l => l.sp))].join(', '))], ['Moved on', r => `${r.lines.filter(l => l.ok).length} of ${r.lines.length}`], ['Officers', r => esc(r.officers.join(', '))]],
  hazards: [['Location', r => esc(r.location)], ['Species', r => esc([r.species, r.number].filter(Boolean).join(' × '))], ['Control method', r => esc(r.control_method)]],
  strikes: [['No.', r => esc(r.strike_no), 1], ['Species', r => esc(r.species)], ['Operator', r => esc(r.operator)], ['Registration', r => esc(r.registration)], ['Phase', r => esc(r.phase)], ['Status', r => esc(r.status)]],
  watch_reports: [['Condition', r => `<b>${esc(r.condition)}</b>`], ['Birds', r => esc(r.bird_number), 1], ['Location', r => esc(r.location)], ['Prepared by', r => esc(r.prepared_by)]]
};
let LQ = { q: '', n: 50 };
function list(t) {
  const q = LQ.q.toLowerCase(), rows = DB[t].filter(r => inF(r) && (!q || JSON.stringify(r).toLowerCase().includes(q))).sort((a, b) => (b.date + (b.time || b.start_time || '')).localeCompare(a.date + (a.time || a.start_time || ''))), wait = new Set(session ? outbox().map(o => o.r.id) : []);
  return `<div class="head"><h1>${T[t].many}</h1><span class="sp"></span>${canEdit() ? `<a class="btn pri" href="#/new/${t}">New ${T[t].one.toLowerCase()}</a>` : ''}</div>
  <div class="filters"><select data-f="y" aria-label="Year">${opts(years(), F.y)}</select><select data-f="m" aria-label="Month">${opts([['', 'All months'], ...MON.map((m, i) => [pad(i + 1), m])], F.m)}</select><input type="search" id="q" placeholder="Search" aria-label="Search records" value="${esc(LQ.q)}"></div>
  <div class="card" id="rows">${rows.length ? `<div class="tw"><table><thead><tr><th>Date</th><th>Time</th>${LIST[t].map(c => `<th${c[2] ? ' class="n"' : ''}>${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.slice(0, LQ.n).map(r => `<tr class="go" data-act="open" data-v="${t}/${r.id}"><td style="white-space:nowrap"><a href="#/edit/${t}/${r.id}">${dshow(r.date)}</a>${wait.has(r.id) ? '<br><span class="small mute">waiting to send</span>' : ''}</td><td>${esc((r.time || r.start_time || '').slice(0, 5))}</td>${LIST[t].map(c => `<td${c[2] ? ' class="n"' : ''}>${c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="small mute" style="margin-top:.7rem">${fmt(rows.length)} record${rows.length === 1 ? '' : 's'}</p>${rows.length > LQ.n ? '<button class="btn" data-act="more">Show 50 more</button>' : ''}` : none(t, q ? 'No records match that search.' : '')}</div>`;
}
const newPage = () => `<div class="head"><h1>New record</h1></div><div class="ng">${TABLES.map(t => `<a class="card" href="#/new/${t}"><b>${T[t].one}</b><span class="small mute">${T[t].about}</span></a>`).join('')}</div>`;
const morePage = () => `<div class="head"><h1>Records and settings</h1></div><div class="ng">${TABLES.map(t => `<a class="card" href="#/list/${t}"><b>${T[t].many}</b><span class="small mute">${fmt(DB[t].length)} records</span></a>`).join('')}<a class="card" href="#/species"><b>Species and risk</b><span class="small mute">Body mass, RSHB, zones and risk levels</span></a><a class="card" href="#/reports"><b>Reports and export</b><span class="small mute">Print, Excel and backup</span></a><a class="card" href="#/settings"><b>Settings</b><span class="small mute">Password${isAdmin() ? ', people and change log' : ''}</span></a></div>`;

/* ---------- record editor ---------- */
let R = null; // { t, r, isNew, zone, q }
function field([k, l, ty, w = 6, o], r) {
  const v = r[k] ?? '', id = 'f_' + k, req = T[R.t].req.includes(k) ? ' *' : '', cls = w === 6 ? '' : ` class="w${w}"`, dl = o && ty === 'list' ? `<datalist id="${id}_l">${opts(o())}</datalist>` : '';
  if (ty === 'chips' || ty === 'yn') { const a = ty === 'yn' ? [[true, 'Yes'], [false, 'No']] : o().map(x => [x, x]); if (ty === 'chips' && v && !a.some(x => x[0] === v)) a.push([v, v]); return `<div${cls} role="group" aria-label="${esc(l)}"><span class="lab">${esc(l)}${req}</span><div class="chips">${a.map(([x, y]) => `<button type="button" class="chip" data-act="chip" data-k="${k}" data-v="${esc(x)}" aria-pressed="${r[k] === x}">${esc(y)}</button>`).join('')}</div></div>` }
  if (ty === 'area') return `<label${cls}><span>${esc(l)}${req}</span><textarea id="${id}" data-k="${k}">${esc(v)}</textarea></label>`;
  if (ty === 'sel') return `<label${cls}><span>${esc(l)}${req}</span><select id="${id}" data-k="${k}">${opts([['', 'Choose'], ...(v && !o.includes(v) ? [v] : []), ...o], v)}</select></label>`;
  const a = { date: `type="date"${k === 'date' ? ` min="${Y0}-01-01" max="${Y1}-12-31"` : ''}`, time: 'type="time"', int: 'type="text" inputmode="numeric" data-n="1"', num: 'type="text" inputmode="decimal" data-n="1"', list: `type="text" list="${id}_l" autocomplete="off"`, text: 'type="text" autocomplete="off"' }[ty];
  return `<label${cls}><span>${esc(l)}${req}</span><input id="${id}" data-k="${k}" ${a} value="${esc(ty === 'time' ? String(v).slice(0, 5) : v)}"></label>${dl}`;
}
function start(t, id) {
  const same = R && R.key === t + '/' + (id || ''); if (same) return true;
  let r; if (id) { r = DB[t].find(x => x.id === id); if (!r) return false; r = structuredClone(r) }
  else {
    r = ls.get('draft.' + t); if (r) setTimeout(() => toast('Your unfinished form was kept'), 50);
    else {
      r = { id: crypto.randomUUID(), date: today() }; const nm = me.full_name?.includes('@') ? '' : me.full_name || '';
      if (t === 'counts') Object.assign(r, { time: clock(), entries: [], observer: nm });
      if (t === 'dispersals') Object.assign(r, { start_time: clock(), actions: [], officers: nm ? [nm] : [], lines: [{ area: 'GZ', sp: '', ok: true }], form_no: 1 + Math.max(0, ...DB.dispersals.filter(d => d.date.slice(0, 4) === today().slice(0, 4)).map(d => d.form_no || 0)) });
      if (t === 'hazards') r.time = clock();
      if (t === 'strikes') Object.assign(r, { time: clock(), status: 'Confirmed', entered_by: nm, entered_date: today(), strike_no: 1 + Math.max(0, ...DB.strikes.filter(d => d.date.slice(0, 4) === today().slice(0, 4)).map(d => d.strike_no || 0)) });
      if (t === 'watch_reports') Object.assign(r, { time: clock(), prepared_by: nm });
    }
  }
  R = { key: t + '/' + (id || ''), t, r, isNew: !id, zone: 'RWY', q: '' }; return true;
}
const entry = sp => R.r.entries.find(e => e.sp === sp);
function setZ(sp, k, v) { let e = entry(sp); v = Math.max(0, Math.min(99999, parseInt(v) || 0)); if (!e) { if (!v) return; const s = DB.species.find(s => s.name === sp) || {}; e = { sp, z: {}, rshb: s.rshb ?? null, bm: s.body_mass ?? null }; R.r.entries.push(e) } if (v) e.z[k] = v; else delete e.z[k]; if (!Object.keys(e.z).length) R.r.entries = R.r.entries.filter(x => x !== e); R.dirty = true; draft() }
function draft() { if (R?.isNew) ls.set('draft.' + R.t, R.r) }
function rowsFor() { const extra = R.r.entries.map(e => e.sp).concat(R.added || []), a = DB.species.filter(s => s.on_form || extra.includes(s.name)).map(s => s.name); for (const x of extra) if (!a.includes(x)) a.push(x); return a }
let freqC; function freq() { if (freqC?.n !== DB.counts.length) { freqC = { n: DB.counts.length, m: {} }; for (const c of DB.counts) for (const e of c.entries) freqC.m[e.sp] = (freqC.m[e.sp] || 0) + 1 } return freqC.m }
function countBody() {
  const ed = canEdit(), wide = innerWidth > 900, names = rowsFor();
  const add = ed ? `<div class="row" style="margin-top:.8rem"><input id="addsp" list="allsp" placeholder="Another species" aria-label="Another species" style="flex:1 1 180px;width:auto"><datalist id="allsp">${opts(spNames().filter(n => !names.includes(n)))}</datalist><button type="button" class="btn" data-act="addsp">Add species</button></div>` : '';
  if (wide) return `<div class="tw"><table class="mx"><thead><tr><th>No</th><th>Species</th><th>Flock</th>${ZONES.map(z => `<th style="text-align:center">${sign(z[0])}<br>${z[2]}</th>`).join('')}<th class="n">Total</th><th class="n">SSBR</th><th class="n">Average</th><th>Risk level</th></tr></thead><tbody>${names.map((n, i) => { const e = entry(n) || { z: {} }; return `<tr data-sp="${esc(n)}" class="${entry(n) ? 'has' : ''}"><td class="mute">${i + 1}</td><td>${esc(n)}</td><td><input type="checkbox" data-flock aria-label="${esc(n)} in flocks" ${e.flock ? 'checked' : ''}></td>${ZONES.map(([k, l]) => `<td><input type="text" inputmode="numeric" data-z="${k}" aria-label="${esc(n)}, ${l}" value="${e.z[k] || ''}"></td>`).join('')}<td class="n r1"></td><td class="n r2"></td><td class="n r3"></td><td class="r4"></td></tr>` }).join('')}</tbody></table></div>${add}`;
  const q = R.q.toLowerCase(), fr = freq(), s = names.filter(n => !q || n.toLowerCase().includes(q) || (DB.species.find(x => x.name === n)?.local_name || '').toLowerCase().includes(q)).sort((a, b) => (fr[b] || 0) - (fr[a] || 0)), z = ZONES.find(z => z[0] === R.zone);
  return `<p class="small mute" style="margin-bottom:.5rem">Choose a zone, then enter what you see there.</p><div class="ztabs">${ZONES.map(([k]) => `<button type="button" class="ztab" data-act="zone" data-v="${k}" aria-pressed="${R.zone === k}">${sign(k)}<small>${sum(R.r.entries.map(e => e.z[k] || 0)) || '–'}</small></button>`).join('')}</div>
  <p style="margin:.7rem 0"><b>${z[3]}</b> <span class="small mute">risk score ${z[2]}. ${z[4]}.</span></p><input type="search" id="spq" placeholder="Find a species, English or Dhivehi name" aria-label="Find a species" value="${esc(R.q)}">
  ${s.map(n => { const e = entry(n), t = e ? risk(e).t : 0, ln = DB.species.find(x => x.name === n)?.local_name; return `<div class="srow ${t ? 'has' : ''}" data-sp="${esc(n)}"><div><b>${esc(n)}</b><div class="small mute r0">${esc(ln || '')}${t ? `${ln ? ', ' : ''}${t} in all zones` : ''}</div>${t ? `<label class="small row" style="gap:.4rem"><input type="checkbox" data-flock ${e.flock ? 'checked' : ''}>In flocks</label>` : ''}</div><div class="step"><button type="button" data-act="dec" aria-label="One fewer ${esc(n)}">−</button><input type="text" inputmode="numeric" data-z="${R.zone}" aria-label="${esc(n)}, ${z[1]}" value="${e?.z[R.zone] || ''}" placeholder="0"><button type="button" data-act="inc" aria-label="One more ${esc(n)}">+</button></div></div>` }).join('') || '<p class="empty">No species match.</p>'}${add}`;
}
function live() { // refresh totals without rebuilding inputs
  if (R?.t !== 'counts') return; const f = formRisk(R.r); $('#live').innerHTML = `<b>${fmt(f.t)}</b> counted <span class="mute small">score ${fmt(f.a, 1)}</span> ${lvl(f.l)}`;
  $$('tr[data-sp]').forEach(tr => { const e = entry(tr.dataset.sp), r = e && risk(e); tr.className = e ? 'has' : ''; $('.r1', tr).textContent = r ? fmt(r.t) : ''; $('.r2', tr).textContent = r ? fmt(r.ssbr, 1) : ''; $('.r3', tr).textContent = r ? fmt(r.avg, 1) : ''; $('.r4', tr).innerHTML = r ? (e.rshb == null || e.bm == null ? '<span class="small mute">No body mass or RSHB</span>' : lvl(lvSp(r.avg))) : '' });
  $$('.ztab').forEach(b => $('small', b).textContent = sum(R.r.entries.map(e => e.z[b.dataset.v] || 0)) || '–');
  $$('.srow').forEach(d => { const e = entry(d.dataset.sp), t = e ? risk(e).t : 0, ln = DB.species.find(x => x.name === d.dataset.sp)?.local_name; d.classList.toggle('has', !!t); $('.r0', d).textContent = [ln, t && t + ' in all zones'].filter(Boolean).join(', ') });
}
function dispBody() {
  const r = R.r, pe = people(), acts = [...new Set([...ACTIONS, ...r.actions])];
  return `<section class="card"><div class="f">${[['form_no', 'Form no.', 'int', 2], ['date', 'Date', 'date', 2], ['start_time', 'Start', 'time', 2], ['end_time', 'End', 'time', 2]].map(f => field(f, r)).join('')}<div><span class="lab">Actions taken</span><div class="chips">${acts.map(a => `<button type="button" class="chip" data-act="multi" data-v="${esc(a)}" aria-pressed="${r.actions.includes(a)}">${esc(a)}</button>`).join('')}</div></div><label><span>Officers (separate names with a comma)</span><input id="off" list="offl" value="${esc(r.officers.join(', '))}"><datalist id="offl">${opts(pe)}</datalist></label></div></section>
  <section class="card sect"><h2>Species dispersed</h2><datalist id="dsp">${opts(spNames())}</datalist>${r.lines.map((l, i) => `<div class="line" data-i="${i}"><select data-l="area" aria-label="Area">${opts(AREAS.includes(l.area) || !l.area ? AREAS : [...AREAS, l.area], l.area)}</select><input list="dsp" data-l="sp" aria-label="Species" placeholder="Species" value="${esc(l.sp)}"><label class="row small" style="gap:.4rem;flex-wrap:nowrap"><input type="checkbox" data-l="ok" ${l.ok ? 'checked' : ''}>Dispersed</label><button type="button" class="btn" data-act="rmline" data-v="${i}">Remove</button></div>`).join('')}<button type="button" class="btn" data-act="addline" style="margin-top:.8rem">Add another species</button></section>
  <section class="card sect"><div class="f">${field(['mndf', 'From MNDF (name and designation)', 'text'], r)}${field(['remarks', 'Comments, including any culled', 'area'], r)}</div></section>`;
}
function editor() {
  const { t, r, isNew } = R, ed = canEdit(); let b;
  if (t === 'counts') b = `<section class="card"><div class="f">${[['date', 'Date', 'date', 3], ['time', 'Time', 'time', 3], ['observer', 'Observer', 'list', 6, people], ['weather', 'Weather', 'sel', 3, SKY], ['wind_direction', 'Wind direction', 'sel', 3, WIND], ['wind_speed', 'Wind speed (knots)', 'num', 2], ['temperature', 'Temperature (°C)', 'num', 2], ['rain_24h', 'Rain in last 24 hours', 'yn', 2]].map(f => field(f, r)).join('')}</div></section><section class="card sect" id="cb">${countBody()}</section><section class="card sect">${field(['remarks', 'Remarks', 'area'], r)}</section>`;
  else if (t === 'dispersals') b = dispBody();
  else b = T[t].secs.map(([h, fs], i) => `<section class="card ${i ? 'sect' : ''}">${h ? `<h2 style="margin-bottom:.8rem">${h}</h2>` : ''}<div class="f">${fs.map(f => field(f, r)).join('')}</div>${t === 'watch_reports' && !i ? `<p class="note" id="wd" style="margin:.9rem 0 0">${esc(WATCH[r.condition] || 'LOW up to 10 birds, MODERATE 11 to 19, SEVERE 20 to 30, ALERT 31 or more.')}</p>` : ''}</section>`).join('');
  return `<form id="ed" novalidate><div class="head"><h1>${isNew ? 'New ' + T[t].one.toLowerCase() : T[t].one}</h1><span class="sp"></span>${r.created_by ? `<span class="small mute">Added by ${esc(r.created_by)}${r.updated_by && r.updated_at !== r.created_at ? `, last changed by ${esc(r.updated_by)}` : ''}</span>` : ''}</div>
  <fieldset ${ed ? '' : 'disabled'}>${b}</fieldset><div class="save"><div>${t === 'counts' ? '<div id="live" class="row" style="gap:.2rem .6rem"></div>' : ''}<div id="ferr" class="err small" role="alert"></div></div><span class="sp"></span>${!isNew && isAdmin() ? '<button type="button" class="btn dang" data-act="del">Delete</button>' : ''}${isNew ? '<button type="button" class="btn" data-act="clear">Clear</button>' : `<a class="btn" href="#/list/${t}">Close</a>`}${ed ? '<button class="btn pri" id="sv">Save</button>' : ''}</div></form>`;
}
async function submit() {
  const { t, r } = R, miss = T[t].req.filter(k => !r[k]), er = $('#ferr'), lab = { date: 'the date', observer: 'the observer', location: 'the location', species: 'the bird name', condition: 'the condition' };
  if (miss.length) { er.textContent = 'Please add ' + miss.map(k => lab[k]).join(' and '); $('#f_' + miss[0])?.focus(); return }
  if (r.date < Y0 + '-01-01' || r.date > Y1 + '-12-31') { er.textContent = `The date must be between ${Y0} and ${Y1}`; return }
  if (t === 'counts' && !r.entries.length && !confirm('No wildlife entered. Save this as a nil count?')) return;
  if (t === 'dispersals') { const l = r.lines.filter(l => l.sp); if (!l.length) { er.textContent = 'Please add at least one species'; return } r.lines = l }
  const b = $('#sv'); b.disabled = true; b.textContent = 'Saving'; er.textContent = '';
  try { await save(t, r); ls.del('draft.' + t); const y = r.date.slice(0, 4); F.y = +y; F.m = ''; LQ = { q: '', n: 50 }; R = null; location.hash = '#/list/' + t } catch (e) { er.textContent = 'Not saved: ' + e.message; b.disabled = false; b.textContent = 'Save' }
}

/* ---------- species, reports, settings ---------- */
let spEdit = null;
function speciesPage() {
  const a = isAdmin();
  return `<div class="head"><h1>Species and risk</h1><span class="sp"></span>${a ? '<button class="btn pri" data-act="spnew">Add species</button>' : ''}</div>
  ${spEdit ? `<form id="spf" class="card" style="margin-bottom:.9rem"><div class="f">${[['name', 'Name on the form *', 3], ['local_name', 'Dhivehi name', 3], ['scientific_name', 'Scientific name', 6], ['body_mass', 'Body mass (kg)', 3], ['rshb', 'RSHB', 3]].map(([k, l, w]) => k === 'rshb' ? `<label class="w3"><span>RSHB</span><select name="rshb">${opts([['', 'Not set'], ...RSHB.map(x => [x[0], x[0] + ' ' + x[1]])], spEdit.rshb)}</select></label>` : `<label class="w${w}"><span>${l}</span><input name="${k}" value="${esc(spEdit[k])}" ${k === 'body_mass' ? 'inputmode="decimal"' : ''}></label>`).join('')}<label class="row"><input type="checkbox" name="on_form" ${spEdit.on_form ? 'checked' : ''}>Show on the count form</label></div><p class="small mute" style="margin:.8rem 0">New counts use the new values. Counts already saved keep the values they were scored with.</p><p class="err" id="sperr" role="alert"></p><div class="row"><button class="btn pri">Save</button><button type="button" class="btn" data-act="spcancel">Cancel</button></div></form>` : ''}
  <div class="card"><p class="small mute">A species with no body mass or RSHB always scores 0.${a ? ' Select a row to change it.' : ''}</p><div class="tw"><table><thead><tr><th>Species</th><th>Dhivehi name</th><th>Scientific name</th><th class="n">Body mass (kg)</th><th class="n">RSHB</th><th>Weight range (g)</th></tr></thead><tbody>${DB.species.map(s => `<tr ${a ? `class="go" data-act="spedit" data-v="${s.id}"` : ''}><td>${a ? `<button type="button" style="border:0;background:none;padding:0;text-align:left;text-decoration:underline;cursor:pointer">${esc(s.name)}</button>` : esc(s.name)}${s.on_form ? '' : '<br><span class="small mute">not on form</span>'}</td><td>${esc(s.local_name)}</td><td><i>${esc(s.scientific_name)}</i></td><td class="n">${s.body_mass == null ? '<span class="mute">not set</span>' : esc(s.body_mass)}</td><td class="n">${s.rshb == null ? '<span class="mute">not set</span>' : esc(s.rshb)}</td><td>${esc(s.weight)}</td></tr>`).join('')}</tbody></table></div></div>
  <div class="grid" style="margin-top:.9rem"><section class="card c6"><h2>Risk zones</h2><table><tbody>${ZONES.map(z => `<tr><td>${sign(z[0])}</td><td><b>${z[3]}</b><br><span class="small mute">${z[4]}</span></td><td class="n">${z[2]}</td></tr>`).join('')}</tbody></table></section>
  <section class="card c6"><h2>Hazard behaviour (RSHB)</h2><table><tbody>${RSHB.map(x => `<tr><td class="n">${x[0]}</td><td><b>${x[1]}</b><br><span class="small mute">${x[2]}</span></td></tr>`).join('')}</tbody></table><h2 style="margin-top:1rem">Risk levels</h2><table><tbody><tr><td>${lvl('VH')}</td><td>above 1000</td></tr><tr><td>${lvl('H')}</td><td>100 to 1000</td></tr><tr><td>${lvl('M')}</td><td>10 to 100</td></tr><tr><td>${lvl('L')}</td><td>below 10</td></tr></tbody></table><p class="small mute" style="margin-top:.6rem">SSBR = sum of (birds in zone × zone score) × RSHB × body mass. The level uses SSBR divided by the number of zones the species was seen in.</p></section></div>`;
}
const reportsPage = () => `<div class="head"><h1>Reports and export</h1></div><div class="filters"><select data-f="y" aria-label="Year">${opts(years(), F.y)}</select><select data-f="m" aria-label="Month">${opts([['', 'Whole year'], ...MON.map((m, i) => [pad(i + 1), m])], F.m)}</select></div>${kpis(sets())}<div class="grid"><section class="card c4"><h2>Printed report</h2><p class="small mute">Charts, monthly totals, strikes and signature blocks. Choose "Save as PDF" in the print window to get a file.</p><button class="btn pri" data-act="print">Print report</button></section><section class="card c4"><h2>Excel</h2><p class="small mute">One sheet for each form, plus monthly totals by species.</p><button class="btn pri" data-act="xlsx">Download Excel</button></section><section class="card c4"><h2>Full backup</h2><p class="small mute">Every record from ${Y0} to ${Y1} in one file.</p><div class="row"><button class="btn" data-act="backup">Download backup</button>${isAdmin() ? '<button class="btn" data-act="pickrestore">Restore backup</button><input type="file" id="rst" accept=".json,application/json" hidden>' : ''}</div></section></div>`;
const monthly = cs => { const m = {}; for (const c of cs) for (const e of c.entries) (m[e.sp] ||= Array(12).fill(0))[+c.date.slice(5, 7) - 1] += risk(e).t; return Object.entries(m).filter(x => sum(x[1])).sort((a, b) => sum(b[1]) - sum(a[1])) };
function printReport() {
  F.s = ''; const d = sets(), { cs, ds, st, hz } = d, per = (F.m ? MON[+F.m - 1] + ' ' : '') + F.y, tb = (h, r) => `<table><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${r.map(x => `<tr>${x.map(y => `<td>${y}</td>`).join('')}</tr>`).join('')}</tbody></table>`, mt = monthly(cs);
  $('#print').innerHTML = `<p>Velana International Airport, Wildlife Hazard Management</p><h1>Wildlife hazard report, ${per}</h1><p class="small mute" style="margin-bottom:1rem">Printed ${dshow(today())}</p>${kpis(d)}
  ${cs.length ? `<figure><h2>Risk score of each count</h2>${riskDots(cs, { w: 720, h: 230, link: false })}</figure><figure><h2>Average wildlife per count</h2>${bars(MON, [{ n: 'Average', v: byMonth(cs, r => r.length ? sum(r.map(c => formRisk(c).t)) / r.length : 0), c: 'var(--bar)' }], { w: 720, h: 190 })}</figure><h2>Wildlife counted by month</h2>${tb(['Species', ...MON, 'Total'], mt.map(([n, v]) => [esc(n), ...v.map(x => x || ''), `<b>${fmt(sum(v))}</b>`]))}<h2>Wildlife counted by zone</h2>${heat(cs)}` : '<p>No wildlife counts in this period.</p>'}
  <h2>Bird strikes</h2>${st.length ? tb(['No.', 'Date', 'Operator', 'Aircraft', 'Species', 'Runway', 'Phase', 'Status'], st.sort((a, b) => a.date.localeCompare(b.date)).map(s => [s.strike_no, dshow(s.date), s.operator, [s.aircraft_type, s.registration].filter(Boolean).join(' '), s.species, s.runway, s.phase, s.status].map(esc))) : '<p>None recorded.</p>'}
  <h2>Dispersals</h2>${ds.length ? tb(['Species', 'Attempts', 'Dispersed'], tally(ds.flatMap(x => x.lines.map(l => [l.sp, 1]))).map(([n, v]) => [esc(n), v, ds.flatMap(x => x.lines).filter(l => l.sp === n && l.ok).length])) : '<p>None recorded.</p>'}
  <h2>Hazard surveillance</h2>${hz.length ? tb(['Control method', 'Entries'], tally(hz.map(h => [h.control_method || 'Not stated', 1])).map(x => [esc(x[0]), x[1]])) : '<p>None recorded.</p>'}
  <div class="sg"><div>Prepared by<br>Name and date</div><div>Reviewed by<br>Name and date</div><div>Approved by<br>Name and date</div></div>`;
  window.print();
}
/* minimal .xlsx writer: plain XML files in an uncompressed zip */
function xlsx(sheets) {
  const te = new TextEncoder(), tab = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 }), crc = b => { let c = ~0; for (const x of b) c = tab[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0 };
  const col = i => (i > 25 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + i % 26), X = v => esc(v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ''), H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', O = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006/';
  const cell = (v, r, c) => v === null || v === undefined || v === '' ? '' : typeof v === 'number' ? `<c r="${col(c)}${r}"><v>${v}</v></c>` : `<c r="${col(c)}${r}" t="inlineStr"${r === 1 ? ' s="1"' : ''}><is><t xml:space="preserve">${X(v)}</t></is></c>`;
  const fs = [['[Content_Types].xml', `${H}<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
  ['_rels/.rels', `${H}<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${O}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
  ['xl/workbook.xml', `${H}<workbook xmlns="${M}" xmlns:r="${O}"><sheets>${sheets.map((s, i) => `<sheet name="${X(s.n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
  ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${P}relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${O}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${O}/styles" Target="styles.xml"/></Relationships>`],
  ['xl/styles.xml', `${H}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`],
  ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, `${H}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="${s.r[0].length}" width="16" customWidth="1"/></cols><sheetData>${s.r.map((r, j) => `<row r="${j + 1}">${r.map((v, c) => cell(v, j + 1, c)).join('')}</row>`).join('')}</sheetData></worksheet>`])];
  const out = [], cd = []; let off = 0; const u = (n, b) => Array.from({ length: b }, (_, i) => n >>> 8 * i & 255);
  for (const [n, s] of fs) { const N = te.encode(n), D = te.encode(s), m = [...u(20, 2), 0, 8, 0, 0, 0, 0, 33, 0, ...u(crc(D), 4), ...u(D.length, 4), ...u(D.length, 4), ...u(N.length, 2), 0, 0]; out.push(new Uint8Array([80, 75, 3, 4, ...m]), N, D); cd.push(new Uint8Array([80, 75, 1, 2, 20, 0, ...m, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u(off, 4)]), N); off += 30 + N.length + D.length }
  const cl = sum(cd.map(x => x.length)); return new Blob([...out, ...cd, new Uint8Array([80, 75, 5, 6, 0, 0, 0, 0, ...u(fs.length, 2), ...u(fs.length, 2), ...u(cl, 4), ...u(off, 4), 0, 0])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function down(b, n) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000) }
function excel() {
  F.s = ''; const { cs, ds, st, hz } = sets(), s = (a, b) => (a.date + (a.time || a.start_time || '')).localeCompare(b.date + (b.time || b.start_time || '')), yn = v => v == null ? '' : v ? 'Yes' : 'No', num = v => v == null || v === '' ? null : +v;
  const gen = (t, rows) => { const fs = T[t].secs.flatMap(x => x[1]); return [fs.map(f => f[1].split(' (set')[0]), ...rows.sort(s).map(r => fs.map(f => f[2] === 'yn' ? yn(r[f[0]]) : f[2] === 'int' ? num(r[f[0]]) : r[f[0]]))] };
  down(xlsx([
    { n: 'Wildlife Count', r: [['Date', 'Time', 'Observer', 'Rain last 24 hrs', 'Wind direction', 'Wind speed (kt)', 'Temperature (C)', 'Weather', 'Species', 'Flocks', ...ZONES.map(z => z[1]), 'Total', 'RSHB', 'Body mass (kg)', 'SSBR', 'Zones', 'Average zone risk', 'Risk level', 'Remarks'], ...cs.sort(s).flatMap(c => (c.entries.length ? c.entries : [{ sp: 'Nil count', z: {} }]).map(e => { const r = risk(e); return [c.date, c.time, c.observer, yn(c.rain_24h), c.wind_direction, num(c.wind_speed), num(c.temperature), c.weather, e.sp, e.flock ? 'Y' : '', ...ZONES.map(z => e.z[z[0]] || 0), r.t, num(e.rshb), num(e.bm), r.ssbr, r.n, r.avg, LV[lvSp(r.avg)], c.remarks] }))] },
    { n: 'Monthly Totals', r: [['Species', ...MON, 'Total'], ...monthly(cs).map(([n, v]) => [n, ...v, sum(v)])] },
    { n: 'Wildlife Dispersal', r: [['Form No', 'Date', 'Start', 'End', 'Area', 'Target species', 'Actions taken', 'Dispersed', 'Number culled', 'From AGA', 'MNDF', 'Comments'], ...ds.sort(s).flatMap(d => d.lines.map(l => [num(d.form_no), d.date, d.start_time, d.end_time, l.area, l.sp, d.actions.join(' / '), l.ok ? 'Y' : 'N', num(l.culled), d.officers.join(', '), d.mndf, l.note || d.remarks]))] },
    { n: 'Hazard Surveillance', r: gen('hazards', hz) }, { n: 'Bird Strike Data', r: gen('strikes', st) }, { n: 'Bird Watch Report', r: gen('watch_reports', DB.watch_reports.filter(r => inF(r))) },
    { n: 'Species', r: [['Species', 'Local name', 'Scientific name', 'Body mass (kg)', 'RSHB', 'Weight (g)'], ...DB.species.map(x => [x.name, x.local_name, x.scientific_name, num(x.body_mass), num(x.rshb), x.weight])] }
  ]), `VIA_Wildlife_Database_${F.y}${F.m ? '-' + F.m : ''}.xlsx`);
}
async function restore(file) {
  let j; try { j = JSON.parse(await file.text()) } catch { } if (j?.format !== 'via-whm-1') return toast('That is not a backup from this database');
  const n = sum(TABLES.map(t => (j[t] || []).length)); if (!confirm(`Add ${fmt(n)} records from this backup? Records already in the database are left as they are.`)) return;
  toast('Restoring'); try { for (const t of TABLES) { const a = (j[t] || []).map(r => strip(t, r)); for (let i = 0; i < a.length; i += 200) await put(t, a.slice(i, i + 200), 'ignore') } await load(); render(); toast('Backup restored') } catch (e) { toast('Restore stopped: ' + e.message) }
}
let staff = null, log = null;
function settingsPage() {
  const q = outbox(), rl = [['pending', 'No access yet'], ['viewer', 'Can view'], ['officer', 'Can add and edit'], ['admin', 'Administrator']];
  return `<div class="head"><h1>Settings</h1></div><div class="grid"><section class="card c6"><h2>Your account</h2><p class="small mute">${esc(session.email)}, ${rl.find(r => r[0] === me.role)[1].toLowerCase()}</p><form id="pw"><div class="f"><label><span>New password (at least 10 characters)</span><input type="password" id="np" autocomplete="new-password" minlength="10"></label></div><p id="pwm" class="err small" role="alert" style="margin:.5rem 0"></p><div class="row"><button class="btn">Change password</button><button type="button" class="btn" data-act="out">Sign out</button></div></form></section>
  <section class="card c6"><h2>Cloud storage</h2><p>${loadErr ? `<span class="err">${esc(loadErr)}</span>` : 'Connected to Supabase.'}</p><p class="small mute">${q.length ? `${q.length} records on this device are waiting to be sent.` : 'Everything on this device has been sent.'}${loadedAt ? ` Last updated ${pad(loadedAt.getHours())}:${pad(loadedAt.getMinutes())}.` : ''}</p><button class="btn" data-act="sync">Update now</button></section>
  ${isAdmin() ? `<section class="card c12"><h2>People</h2><p class="small mute">Add a login in Supabase under Authentication, Users, Add user. It then appears here for you to give access.</p>${staff ? `<div class="tw"><table><thead><tr><th>Name</th><th>Email</th><th>Access</th></tr></thead><tbody>${staff.map(s => `<tr><td><input data-sn="${s.user_id}" aria-label="Name" value="${esc(s.full_name)}" ${s.user_id === session.uid ? 'disabled' : ''} style="min-width:150px"></td><td>${esc(s.email)}</td><td>${s.user_id === session.uid ? 'Administrator (you)' : `<select data-sr="${s.user_id}" aria-label="Access for ${esc(s.email)}" style="min-width:160px">${opts(rl, s.role)}</select>`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mute">Loading</p>'}</section>
  <section class="card c12"><h2>Change log</h2><p class="small mute">The last 50 edits and deletions.</p>${log ? log.length ? `<div class="tw"><table><thead><tr><th>When</th><th>Who</th><th>What</th><th>Record before the change</th></tr></thead><tbody>${log.map(l => `<tr><td style="white-space:nowrap">${new Date(l.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</td><td>${esc(l.who)}</td><td>${l.action === 'DELETE' ? 'Deleted' : 'Changed'} ${esc((T[l.table_name]?.one || l.table_name).toLowerCase())}</td><td class="small">${esc([l.old_row.date, l.old_row.observer || l.old_row.location || l.old_row.species || l.old_row.name || l.old_row.email].filter(x => typeof x === 'string').join(', '))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mute">No changes yet.</p>' : '<p class="mute">Loading</p>'}</section>` : ''}</div>`;
}
async function adminLoad() { try { [staff, log] = await Promise.all([call('/rest/v1/staff?select=*&order=created_at'), call('/rest/v1/change_log?select=*&order=id.desc&limit=50')]); if (location.hash === '#/settings') render(false) } catch (e) { toast(e.message) } }

/* ---------- shell ---------- */
const bird = '<img src="icon.svg" width="40" height="40" alt="">';
function login(msg = '') { $('#app').innerHTML = `<div class="login"><form class="card" id="lg"><div class="brand">${bird}<span>Wildlife Database<br><span class="small mute" style="font-weight:400">Velana International Airport</span></span></div><label><span>Email</span><input type="email" id="em" autocomplete="username" required></label><label><span>Password</span><input type="password" id="pwd" autocomplete="current-password" required></label><p class="err small" id="lm" role="alert">${esc(msg)}</p><button class="btn pri" id="lb">Sign in</button><p class="small mute">No login, or forgotten your password? Ask the WHM Manager.</p></form></div>` }
function render(scroll = true) {
  if (!session) return login();
  if (!me) return $('#app').innerHTML = `<div class="login"><div class="card"><div class="brand">${bird}<span>Wildlife Database</span></div><p>${loadErr ? esc(loadErr) : 'Opening the database'}</p>${loadErr ? '<button class="btn pri" data-act="sync">Try again</button><button class="btn" data-act="out">Sign out</button>' : ''}</div></div>`;
  if (me.role === 'pending') return $('#app').innerHTML = `<div class="login"><div class="card"><div class="brand">${bird}<span>Wildlife Database</span></div><p>Your login works, but it has not been given access yet. Ask the WHM Manager to approve ${esc(session.email)}.</p><button class="btn pri" data-act="sync">Check again</button><button class="btn" data-act="out">Sign out</button></div></div>`;
  F.y ||= Math.min(Y1, Math.max(Y0, new Date().getFullYear()));
  const [, p = 'dash', t, id] = (location.hash || '#/dash').split('/'); let h;
  if (p !== 'new' && p !== 'edit' || !t) R = null;
  if (p === 'list' && T[t]) h = list(t); else if (p === 'new' && canEdit()) { if (T[t]) { start(t); h = editor() } else h = newPage() }
  else if (p === 'edit' && T[t]) h = start(t, id) ? editor() : none('', 'That record is no longer in the database.');
  else if (p === 'more') h = morePage(); else if (p === 'species') h = speciesPage(); else if (p === 'reports') h = reportsPage(); else if (p === 'settings') { h = settingsPage(); if (isAdmin() && scroll) adminLoad() } else h = dash();
  const on = x => '#/' + [p, p === 'list' || p === 'edit' ? t : ''].filter(Boolean).join('/').replace('edit', 'list') === x ? ' class="on" aria-current="page"' : '', a = (u, l) => `<a href="${u}"${on(u)}>${l}</a>`, w = outbox().length;
  const st = w || loadErr ? `<div class="note small" role="status">${w ? `${w} record${w > 1 ? 's' : ''} kept on this device, waiting to be sent.` : ''} ${loadErr ? `${esc(loadErr)}. Showing the last copy on this device.` : ''}</div>` : '';
  $('#app').innerHTML = `<div class="shell"><nav class="rail" aria-label="Main"><div class="brand">${bird}<span>Wildlife Database</span></div>${a('#/dash', 'Dashboard')}${canEdit() ? a('#/new', 'New record') : ''}<span class="lab">Records</span>${TABLES.map(t => a('#/list/' + t, T[t].many)).join('')}<span class="lab">Manage</span>${a('#/species', 'Species and risk')}${a('#/reports', 'Reports and export')}${a('#/settings', 'Settings')}</nav><main>${st}${h}</main><nav class="tabs" aria-label="Main">${a('#/dash', 'Dashboard')}${canEdit() ? `<a class="new" href="#/new">New</a>` : a('#/species', 'Species')}${a('#/more', 'Records')}${a('#/reports', 'Reports')}</nav></div>`;
  live(); if (scroll) scrollTo(0, 0);
}
const recount = () => { $('#cb').innerHTML = countBody(); live() };
const ACT = {
  open: v => location.hash = '#/edit/' + v, month: v => { v = pad(+v + 1); F.m = F.m === v ? '' : v; render(false) }, year: v => { F.y = Y0 + +v; F.m = ''; render(false) }, species: v => { F.s = F.s === v ? '' : v; render(false) },
  more: () => { LQ.n += 50; render(false) }, zone: v => { R.zone = v; recount() },
  inc: (v, b) => bump(b, 1), dec: (v, b) => bump(b, -1),
  addsp: () => { const n = $('#addsp').value.trim().slice(0, 80); if (!n) return; (R.added ||= []).push(DB.species.find(s => s.name.toLowerCase() === n.toLowerCase())?.name || n); R.q = ''; recount() },
  chip: (v, b) => { const k = b.dataset.k; v = v === 'true' ? true : v === 'false' ? false : v; R.r[k] = R.r[k] === v ? null : v; $$(`[data-act=chip][data-k=${k}]`).forEach(x => x.setAttribute('aria-pressed', String(R.r[k]) === x.dataset.v)); if (k === 'condition') $('#wd').textContent = WATCH[R.r[k]] || ''; R.dirty = true; draft() },
  multi: (v, b) => { const a = R.r.actions, i = a.indexOf(v); i < 0 ? a.push(v) : a.splice(i, 1); b.setAttribute('aria-pressed', i < 0); R.dirty = true; draft() },
  addline: () => { const l = R.r.lines; l.push({ area: l.at(-1)?.area || 'GZ', sp: '', ok: true }); draft(); render(false); $$('[data-l=sp]').at(-1).focus() }, rmline: v => { R.r.lines.splice(+v, 1); R.dirty = true; draft(); render(false) },
  clear: () => { if (confirm('Clear this form?')) { ls.del('draft.' + R.t); R = null; render() } },
  del: async () => { const { t, r } = R; if (!confirm(`Delete this ${T[t].one.toLowerCase()} for everyone? This cannot be undone from the app.`)) return; try { await call(`/rest/v1/${t}?id=eq.${r.id}`, { method: 'DELETE' }); DB[t] = DB[t].filter(x => x.id !== r.id); ls.set('cache', { uid: session.uid, db: DB }); R = null; location.hash = '#/list/' + t; toast('Deleted') } catch (e) { $('#ferr').textContent = 'Not deleted: ' + e.message } },
  spnew: () => { spEdit = { id: crypto.randomUUID(), on_form: true, sort: DB.species.length + 1 }; render() }, spedit: v => { spEdit = { ...DB.species.find(s => s.id === v) }; render() }, spcancel: () => { spEdit = null; render(false) },
  print: printReport, xlsx: excel, backup: () => down(new Blob([JSON.stringify({ format: 'via-whm-1', saved: new Date().toISOString(), ...DB })], { type: 'application/json' }), `VIA_Wildlife_backup_${today()}.json`), pickrestore: () => $('#rst').click(),
  sync: async () => { toast('Updating'); await flush(); await load(); render(); if (!loadErr) toast('Up to date') },
  out: async () => { const n = outbox().length; if (n && !confirm(`${n} records have not been sent yet. They stay on this device until you sign in here again. Sign out anyway?`)) return; try { await call('/auth/v1/logout?scope=local', { method: 'POST' }) } catch { } session = me = staff = log = loadedAt = null; DB = blank(); ['session', 'cache', 'me', ...TABLES.map(t => 'draft.' + t)].forEach(ls.del); location.hash = ''; render() }
};
function bump(b, d) { const i = $('input[data-z]', b.parentNode), sp = b.closest('[data-sp]').dataset.sp, v = Math.max(0, (parseInt(i.value) || 0) + d); i.value = v || ''; setZ(sp, i.dataset.z, v); live() }
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) { if (e.target.closest('a') && b.dataset.act === 'open') return; $('#tip').hidden = true; ACT[b.dataset.act](b.dataset.v, b) } });
document.addEventListener('input', e => {
  const x = e.target;
  if (x.dataset.z) { const c = x.value.replace(/\D/g, ''); if (c !== x.value) x.value = c; setZ(x.closest('[data-sp]').dataset.sp, x.dataset.z, c); live() }
  else if (x.dataset.k && R) { let v = x.value; if (x.dataset.n) { const c = v.replace(x.inputMode === 'numeric' ? /\D/g : /[^\d.]/g, ''); if (c !== v) x.value = c; v = c === '' || isNaN(+c) ? null : +c } R.r[x.dataset.k] = v || v === 0 ? v : null; R.dirty = true; if (x.dataset.k === 'bird_number' && v !== null) { const w = watchOf(v); R.r.condition = w; $$('[data-k=condition]').forEach(c => c.setAttribute('aria-pressed', c.dataset.v === w)); $('#wd').textContent = WATCH[w] } draft() }
  else if (x.dataset.l && x.type !== 'checkbox') { R.r.lines[+x.closest('.line').dataset.i][x.dataset.l] = x.value; R.dirty = true; draft() }
  else if (x.id === 'off') { R.r.officers = x.value.split(',').map(s => s.trim()).filter(Boolean); R.dirty = true; draft() }
  else if (x.id === 'q' || x.id === 'spq') { const id = x.id, p = x.selectionStart; if (id === 'q') { LQ.q = x.value; LQ.n = 50; const d = document.createElement('div'); d.innerHTML = list(location.hash.split('/')[2]); $('#rows').replaceWith($('#rows', d)) } else { R.q = x.value; recount(); const n = $('#' + id); n.focus(); n.setSelectionRange(p, p) } }
});
document.addEventListener('change', async e => {
  const x = e.target;
  if (x.dataset.f) { F[x.dataset.f] = x.dataset.f === 'y' ? +x.value : x.value; render(false) }
  else if ('flock' in x.dataset) { const en = entry(x.closest('[data-sp]').dataset.sp); if (en) { en.flock = x.checked; R.dirty = true; draft() } else x.checked = false }
  else if (x.dataset.l === 'ok') { R.r.lines[+x.closest('.line').dataset.i].ok = x.checked; R.dirty = true; draft() }
  else if (x.id === 'rst' && x.files[0]) { await restore(x.files[0]); if ($('#rst')) $('#rst').value = '' }
  else if (x.dataset.sr || x.dataset.sn) { try { await call('/rest/v1/staff?user_id=eq.' + (x.dataset.sr || x.dataset.sn), { method: 'PATCH', body: x.dataset.sr ? { role: x.value } : { full_name: x.value.trim().slice(0, 120) } }); toast('Saved') } catch (er) { toast(er.message) } adminLoad() }
});
document.addEventListener('submit', async e => {
  e.preventDefault(); const id = e.target.id;
  if (id === 'ed') submit();
  if (id === 'lg') { const b = $('#lb'); b.disabled = true; b.textContent = 'Signing in'; try { keep(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: $('#em').value.trim(), password: $('#pwd').value } }, false)); render(); await load(); await flush(); render() } catch (er) { session = null; login(er.st === 400 ? 'That email and password do not match.' : er.message) } }
  if (id === 'pw') { const p = $('#np').value; if (p.length < 10) return $('#pwm').textContent = 'Use at least 10 characters'; try { await call('/auth/v1/user', { method: 'PUT', body: { password: p } }); $('#np').value = ''; $('#pwm').textContent = ''; toast('Password changed') } catch (er) { $('#pwm').textContent = er.message } }
  if (id === 'spf') { const f = new FormData(e.target), r = { ...spEdit, on_form: f.has('on_form') }; for (const k of ['name', 'local_name', 'scientific_name']) r[k] = f.get(k).trim() || null; const bm = f.get('body_mass').trim(); if (!r.name) return $('#sperr').textContent = 'Please add a name'; if (bm && !(+bm >= 0)) return $('#sperr').textContent = 'Body mass must be a number in kilograms'; r.body_mass = bm ? +bm : null; r.rshb = f.get('rshb') ? +f.get('rshb') : null; const c = strip('species', r); try { await put('species', [c]); local('species', c); spEdit = null; render(false); toast('Saved') } catch (er) { $('#sperr').textContent = er.message } }
});
const tip = e => { const g = e.target.closest?.('[data-tip]'), t = $('#tip'); if (!g) return t.hidden = true; t.textContent = g.dataset.tip; t.hidden = false; t.style.left = Math.min(innerWidth - t.offsetWidth - 8, Math.max(8, e.clientX + 12)) + 'px'; t.style.top = Math.max(8, e.clientY - t.offsetHeight - 12) + 'px' };
document.addEventListener('pointermove', tip); document.addEventListener('scroll', () => $('#tip').hidden = true, true);
let skip = false; addEventListener('hashchange', e => { if (skip) return skip = false; if (R && !R.isNew && R.dirty && canEdit() && !confirm('Leave without saving your changes?')) { skip = true; location.hash = new URL(e.oldURL).hash; return } R = null; LQ = { q: '', n: 50 }; spEdit = null; render() });
addEventListener('beforeunload', e => { if (R && !R.isNew && R.dirty) e.preventDefault() });
let wide = innerWidth > 900; addEventListener('resize', () => { if (wide !== innerWidth > 900) { wide = !wide; if (R?.t === 'counts') recount() } });
addEventListener('online', flush); setInterval(flush, 60000);
document.addEventListener('visibilitychange', async () => { if (!document.hidden && session && !R && Date.now() - (loadedAt || 0) > 300000) { await load(); if (!R) render(false) } });
(async () => { if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js'); if (session) { const c = ls.get('cache'), m = ls.get('me'); if (c?.uid === session.uid && m?.uid === session.uid) { DB = c.db; me = m } } render(); if (session) { await load(); await flush(); if (!R) render(false) } })();
