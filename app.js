'use strict';
/* ============ Helfer ============ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EUR = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const eur = n => EUR.format(n);
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const dateOf = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const lsGet = (k, f) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; } catch (e) { return f; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ohne Speicher weiter */ } };
const short = s => String(s || '').replace(/ \(.*\)/, '');
const pick = a => a[Math.floor(Math.random() * a.length)];
const dayLabel = ds => { const t = ymd(new Date()); if (ds === t) return 'Heute'; if (ds === ymd(new Date(Date.now() + 864e5))) return 'Morgen'; const d = dateOf(ds); return `${WD[d.getDay()].slice(0, 2)}, ${d.getDate()}.${d.getMonth() + 1}.`; };
const fmtTime = ts => new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

/* Öffnungszeiten (restaurantroma.de): Mo-Fr 11:30-14:30 und 17:00-22:30, Sa-So 11:30-22:30 */
const ranges = d => { const w = d.getDay(); return (w === 0 || w === 6) ? [[690, 1350]] : [[690, 870], [1020, 1350]]; };
const DEMO_OPEN = !!(window.ROMA_CONFIG && window.ROMA_CONFIG.demoJederzeit);
/* Abholzeiten im 15-Minuten-Raster: im Demo-Modus rund um die Uhr, sonst nur innerhalb der Öffnungszeiten */
const slotsFor = d => { const o = []; if (DEMO_OPEN) { for (let m = 0; m <= 1425; m += 15) o.push(m); return o; } for (const [a, b] of ranges(d)) for (let m = a; m <= b - 15; m += 15) o.push(m); return o; };
function openState() {
  const d = new Date(), n = nowMin(), r = ranges(d);
  const cur = r.find(([a, b]) => n >= a && n < b);
  if (cur) return { open: true, txt: `Geöffnet bis ${hm(cur[1])} Uhr` };
  const nx = r.find(([a]) => n < a);
  if (nx) return { open: false, txt: `Geschlossen, öffnet um ${hm(nx[0])} Uhr` };
  return { open: false, txt: `Geschlossen, öffnet morgen ${hm(ranges(new Date(d.getTime() + 864e5))[0][0])} Uhr` };
}

/* ============ Speicher: Supabase (live, alle Geräte) oder lokal ============ */
const DEF = { cap: 10, oven: 16, lead: 25, paused: false };
const Store = (() => {
  const LO = 'roma.orders.v1', LC = 'roma.config.v1', T_O = 'roma_orders', T_C = 'roma_config';
  let orders = new Map(), cfg = { ...DEF }, sb = null, mode = 'lokal', ready = false;
  const subs = new Set();
  const emit = () => subs.forEach(f => { try { f(); } catch (e) { console.error(e); } });
  const saveLocal = () => { lsSet(LO, Array.from(orders.values())); lsSet(LC, cfg); };
  const chk = ({ error }) => { if (error) throw error; };
  const bg = p => Promise.resolve(p).then(chk).catch(e => { console.error(e); toast('Verbindung zur Datenbank gestört. Bitte Seite neu laden.'); });
  async function init() {
    const C = window.ROMA_CONFIG || {};
    if (!(C.supabaseUrl && C.supabaseAnonKey && window.supabase)) {
      lsGet(LO, []).forEach(o => orders.set(o.id, o));
      cfg = { ...DEF, ...lsGet(LC, {}) };
      ready = true; emit(); return;
    }
    sb = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: true, storageKey: 'roma.auth.v1', autoRefreshToken: true } });
    mode = 'geteilt';
    sb.channel('roma-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: T_O }, p => {
        if (p.eventType === 'DELETE') { if (p.old && p.old.id) orders.delete(p.old.id); }
        else if (p.new && p.new.data) orders.set(p.new.id, p.new.data);
        emit();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: T_C }, p => {
        if (p.new && p.new.id === 'main' && p.new.data) { cfg = { ...DEF, ...p.new.data }; emit(); }
      })
      .subscribe(st => { if (st === 'SUBSCRIBED') reload(); });
    await reload();
    // Nach dem Aufwachen des Handys (Bildschirm aus) neu laden, damit nichts verpasst wird
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reload(); });
  }
  async function reload() {
    try {
      const since = ymd(new Date(Date.now() - 2 * 864e5));
      const [o, c] = await Promise.all([sb.from(T_O).select('id,data').gte('data->>date', since), sb.from(T_C).select('id,data').eq('id', 'main').maybeSingle()]);
      chk(o); chk(c);
      orders = new Map(o.data.map(r => [r.id, r.data]));
      if (c.data && c.data.data) cfg = { ...DEF, ...c.data.data };
    } catch (e) { console.error(e); toast('Datenbank nicht erreichbar. Bitte Internetverbindung prüfen.'); }
    ready = true; emit();
  }
  function putMany(list) {
    list.forEach(o => orders.set(o.id, o));
    if (sb) { for (let i = 0; i < list.length; i += 200) bg(sb.from(T_O).upsert(list.slice(i, i + 200).map(o => ({ id: o.id, data: o })))); }
    else saveLocal();
    emit();
  }
  function put(o) {
    orders.set(o.id, o); emit();
    if (!sb) { saveLocal(); return Promise.resolve(o); }
    return sb.from(T_O).insert({ id: o.id, data: o }).then(chk).then(() => o);
  }
  function dropLocal(id) { orders.delete(id); emit(); }
  function patch(id, f) {
    const o = orders.get(id); if (!o) return;
    const n = { ...o, ...f }; orders.set(id, n);
    if (sb) bg(sb.from(T_O).update({ data: n, updated_at: new Date().toISOString() }).eq('id', id)); else saveLocal();
    emit();
  }
  function dropMany(ids) {
    ids.forEach(id => orders.delete(id));
    if (sb) { for (let i = 0; i < ids.length; i += 200) bg(sb.from(T_O).delete().in('id', ids.slice(i, i + 200))); } else saveLocal();
    emit();
  }
  function setCfg(f) {
    cfg = { ...cfg, ...f }; emit();
    if (sb) return sb.from(T_C).upsert({ id: 'main', data: cfg }).then(chk);
    saveLocal(); return Promise.resolve();
  }
  return {
    auth: () => (sb ? sb.auth : null),
    init, put, putMany, patch, dropMany, setCfg, dropLocal,
    orders: () => Array.from(orders.values()), get: id => orders.get(id), cfg: () => cfg, mode: () => mode, ready: () => ready,
    subscribe: f => { subs.add(f); return () => subs.delete(f); }
  };
})();

/* PIN wird nur als SHA-256-Hash gespeichert. Ohne gespeicherte PIN gilt die Start-PIN 1234. */
async function sha256(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('roma:' + t));
  return Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
}
async function pinOk(v) { const h = Store.cfg().pinHash; return h ? (await sha256(v)) === h : v === '1234'; }

/* ============ Fachlogik ============ */
function rnd4() {
  const b = new Uint32Array(1);
  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b); else b[0] = Math.random() * 4294967295;
  return String(1000 + (b[0] % 9000));
}
function newIds(date, taken) {
  const used = new Set(Store.orders().filter(o => o.date === date).map(codeOf));
  let c;
  do { c = rnd4(); } while (used.has(c) || (taken && taken.has(c)));
  if (taken) taken.add(c);
  return { id: date.replace(/-/g, '') + '-' + c, code: c };
}
const codeOf = o => o.code || o.id;
const nextNo = date => Store.orders().filter(o => o.date === date).reduce((m, o) => Math.max(m, o.no || 0), 0) + 1;
/* Abholzeit legt das Team fest. Ohne Zeit = "offen". Auslastung wird je 15-Minuten-Fenster gezählt. */
/* Alle Kanäle in einer Liste. Reihenfolge: nach Abholzeit, vom Team per Pfeil verschiebbar (rank). */
const CH = { online: 'Online', theke: 'Theke', telefon: 'Telefon', tisch: 'Tisch', lieferando: 'Lieferando' };
const chOf = o => o.ch || 'online';
const CH_ICON = (() => {
  const svg = d => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  return {
    online: svg('<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18h2"/>'),
    telefon: svg('<path d="M5 4h3.2l1.8 4.6-2.3 1.5a11.5 11.5 0 0 0 6.2 6.2l1.5-2.3L20 15.8V19a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 3 6.2 2 2 0 0 1 5 4z"/>'),
    theke: svg('<path d="M5.5 8.5h13l-1.2 12h-10.6z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>'),
    tisch: svg('<path d="M7 3v18"/><path d="M4.5 3v5a2.5 2.5 0 0 0 5 0V3"/><path d="M17.5 3c-2.2 2.2-2.2 6.5 0 8.5V21"/>'),
    lieferando: svg('<circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="17" r="2.5"/><path d="M8.5 17h7l2-6.5H21"/><path d="M3 7.5h7v5H3z"/><path d="M12 10.5h5.5"/>')
  };
})();
const qKey = o => (o.rank != null ? o.rank : (o.slot ? toMin(o.slot) : -1));
const qSort = (a, b) => qKey(a) - qKey(b) || a.created - b.created;
const slotKey = t => hm(Math.floor(toMin(t) / 15) * 15);
const when = o => o.slot ? dayLabel(o.date) + ', ' + o.slot + ' Uhr' : 'wird ermittelt';
function loadMap(date) {
  const L = {};
  Store.orders().forEach(o => { if (o.date === date && o.status !== 'storniert' && o.slot) { const k = slotKey(o.slot), s = L[k] || (L[k] = { n: 0, oven: 0 }); s.n++; s.oven += o.oven || 0; } });
  return L;
}
const fits = (l, ov) => { const c = Store.cfg(); return l.n < c.cap && (l.oven + ov <= c.oven || l.oven === 0); };
function slotList(date, ov) {
  const d = dateOf(date), c = Store.cfg(), L = loadMap(date), today = ymd(new Date());
  return slotsFor(d).filter(m => date !== today || m >= nowMin() + c.lead).map(m => {
    const l = L[hm(m)] || { n: 0, oven: 0 };
    const left = c.cap - l.n;
    return { m, t: hm(m), left, state: !fits(l, ov) ? 'full' : left <= 2 ? 'few' : 'free' };
  });
}
const STATUS = { neu: 'Eingegangen', ofen: 'Wird zubereitet', bereit: 'Bereit zur Abholung', abgeholt: 'Abgeholt', storniert: 'Storniert' };
const STEPS = ['neu', 'ofen', 'bereit', 'abgeholt'];
function parseCode(s) {
  const t = String(s || '').trim();
  let m = t.match(/bestellung-(\d{8}-\d{4})/i);
  if (m) return { id: m[1] };
  m = t.match(/Bestellung\s+(\d{4})\b/i);
  if (m) { const d = t.match(/(\d{2})\.(\d{2})\.(\d{4})/); return d ? { id: `${d[3]}${d[2]}${d[1]}-${m[1]}`, code: m[1] } : { code: m[1] }; }
  m = t.match(/^\s*(\d{4})\s*$/);
  return m ? { code: m[1] } : null;
}
const isStaff = () => lsGet('roma.staff.v1', false) === true;

/* ============ Bilder ============ */
const IMG = { hero: 'img/hero.webp', margherita: 'img/margherita.webp', chef: 'img/chef.webp', interior: 'img/interior.webp', pasta: 'img/pasta.webp', forno: 'img/forno.webp', bruschetta: 'img/bruschetta.webp', steak: 'img/steak.webp', caprese: 'img/caprese.webp', garnelen: 'img/garnelen.webp', tiramisu: 'img/tiramisu.webp', suppe: 'img/suppe.webp', kinder: 'img/kinder.webp', getraenke: 'img/getraenke.webp' };
const CATIMG = { vor: 'bruschetta', suppe: 'suppe', pizza: 'margherita', nudeln: 'pasta', forno: 'forno', fleisch: 'steak', fisch: 'garnelen', kinder: 'kinder', salat: 'caprese', dessert: 'tiramisu', drinks: 'getraenke' };

/* ============ Warenkorb ============ */
let cart = lsGet('roma.cart.v1', []).filter(l => BYID[l.id]);
const saveCart = () => lsSet('roma.cart.v1', cart);
const keyOf = l => l.id + '|' + l.vi + '|' + l.o.join(',');
function unit(l) {
  const it = BYID[l.id]; let p = it.prices[Math.min(l.vi, it.prices.length - 1)];
  it.opts.forEach(g => g.c.forEach(([lab, pr]) => { if (l.o.includes(lab)) p += pr; }));
  return p;
}
const cartTotal = () => cart.reduce((s, l) => s + unit(l) * l.q, 0);
const cartCount = () => cart.reduce((s, l) => s + l.q, 0);
const cartOven = () => cart.reduce((s, l) => s + (BYID[l.id].oven ? l.q : 0), 0);
function addLine(id, vi, o, q) {
  const l = { id, vi, o: o.slice().sort(), q };
  const ex = cart.find(x => keyOf(x) === keyOf(l));
  if (ex) ex.q += q; else cart.push(l);
  saveCart();
}

/* ============ UI-Zustand ============ */
const ui = { cat: 'pizza', q: '', sheet: null, drawer: false, step: 'cart', day: null, slot: null, form: { name: '', phone: '', note: '' } };

/* ============ Telefonnummer per SMS-Code bestätigen (Supabase Auth, SMS über Twilio) ============ */
/* Demo-Modus: Es geht keine echte SMS raus, der Code erscheint als "Demo-SMS" auf dem Bildschirm. */
const SMS_DEMO = () => (window.ROMA_CONFIG || {}).smsOtp === 'demo';
const SMS_ON = () => SMS_DEMO() || !!(Store.auth() && (window.ROMA_CONFIG || {}).smsOtp !== false);
const DEMO_PH = 'roma.demophone.v1';
const e164 = v => {
  let d = String(v || '').replace(/[^\d+]/g, '');
  if (d.startsWith('00')) d = '+' + d.slice(2); else if (d.startsWith('0')) d = '+49' + d.slice(1); else if (d && !d.startsWith('+')) d = '+49' + d;
  return /^\+[1-9]\d{7,14}$/.test(d) ? d : null;
};
const digits = v => String(v || '').replace(/\D/g, '');
const otp = { sentTo: null, verified: null, busy: false, wait: 0, msg: '', bad: false, timer: null };
async function otpSession() {
  if (SMS_DEMO()) { const v = lsGet(DEMO_PH, null); if (v) otp.verified = v; return; }
  if (!SMS_ON()) return;
  try { const { data } = await Store.auth().getSession(); const ph = data && data.session && data.session.user && data.session.user.phone; if (ph) otp.verified = '+' + digits(ph); } catch (e) { /* ohne Sitzung */ }
}
const otpMsg = (m, bad) => { otp.msg = m; otp.bad = !!bad; renderOtp(); };
function otpError(e) {
  const t = String((e && (e.message || e.msg)) || '').toLowerCase(), st = e && e.status;
  if (st === 429 || /rate|too many|seconds/.test(t)) return 'Zu viele Versuche. Bitte warte eine Minute und versuch es erneut.';
  if (/expired|invalid|token/.test(t)) return 'Der Code stimmt nicht oder ist abgelaufen.';
  if (/provider|disabled|not enabled|unsupported/.test(t)) return 'Der SMS-Versand ist noch nicht eingerichtet. Bitte ruf uns an: 06032 / 92818 85.';
  if (/phone/.test(t)) return 'Diese Telefonnummer können wir nicht prüfen. Bitte im Format 0151 2345678 eingeben.';
  return 'Das hat nicht geklappt. Bitte versuch es erneut.';
}
async function sendOtp() {
  const ph = e164(ui.form.phone);
  if (!ph) return otpMsg('Bitte gib eine gültige Handynummer ein, zum Beispiel 0151 2345678.', true);
  if (otp.busy || otp.wait) return;
  otp.busy = true; otpMsg('SMS wird gesendet …');
  let error = null;
  if (SMS_DEMO()) {
    await new Promise(r => setTimeout(r, 700));
    const b = new Uint32Array(1); crypto.getRandomValues(b); otp.demoCode = String(100000 + (b[0] % 900000));
  } else ({ error } = await Store.auth().signInWithOtp({ phone: ph }));
  otp.busy = false;
  if (error) return otpMsg(otpError(error), true);
  otp.sentTo = ph; otp.wait = 30;
  clearInterval(otp.timer); otp.timer = setInterval(() => { otp.wait = Math.max(0, otp.wait - 1); if (!otp.wait) clearInterval(otp.timer); const b = $('[data-act=otpsend]'); if (b) b.textContent = otp.wait ? `Erneut senden (${otp.wait} s)` : 'Code erneut senden'; if (b) b.disabled = !!otp.wait; }, 1000);
  otpMsg(SMS_DEMO() ? 'Demo: Es wurde keine echte SMS verschickt. Gib den Code oben ein.' : `Wir haben dir einen 6-stelligen Code an ${ph} geschickt.`);
  const c = $('#f-code'); if (c) c.focus();
}
async function verifyOtp(code) {
  if (otp.busy || !otp.sentTo) return;
  otp.busy = true; otpMsg('Code wird geprüft …');
  let data = null, error = null;
  if (SMS_DEMO()) { await new Promise(r => setTimeout(r, 300)); if (code === otp.demoCode) { data = { session: true }; lsSet(DEMO_PH, otp.sentTo); } else error = { message: 'invalid' }; }
  else ({ data, error } = await Store.auth().verifyOtp({ phone: otp.sentTo, token: code, type: 'sms' }));
  otp.busy = false;
  if (error || !data || !data.session) { const c = $('#f-code'); if (c) c.value = ''; return otpMsg(otpError(error || { message: 'invalid' }), true); }
  otp.verified = otp.sentTo; otp.sentTo = null; clearInterval(otp.timer); otp.wait = 0;
  ui.form.phone = otp.verified; otpMsg('');
  const f = $('#f-phone'); if (f) f.value = otp.verified;
  const sb = $('[data-act=submit]'); if (sb) sb.disabled = false;
}
function otpOk() { return !SMS_ON() || (otp.verified && otp.verified === e164(ui.form.phone)); }
function renderOtp() {
  const box = $('#otpbox'); if (!box) return;
  const sub = $('[data-act=submit]'); if (sub && !otp.busy) sub.disabled = !otpOk();
  if (!SMS_ON()) { box.innerHTML = ''; return; }
  if (otpOk()) { box.innerHTML = `<p class="otpok">✓ Telefonnummer bestätigt</p>`; return; }
  const sent = otp.sentTo && otp.sentTo === e164(ui.form.phone);
  const demoSms = sent && SMS_DEMO() && otp.demoCode ? `<div class="demosms" role="status"><small>Demo-SMS an ${esc(otp.sentTo)}</small>Ristorante Roma: Dein Bestätigungscode lautet <b class="num">${otp.demoCode}</b></div>` : '';
  box.innerHTML = `${demoSms}${sent ? `<div class="field otpcode"><label for="f-code">Code aus der SMS</label><input id="f-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" placeholder="6 Ziffern"></div>` : ''}
    <button class="btn ghost small" type="button" data-act="otpsend" ${otp.busy || otp.wait ? 'disabled' : ''}>${sent ? (otp.wait ? `Erneut senden (${otp.wait} s)` : 'Code erneut senden') : 'Code per SMS senden'}</button>
    ${otp.msg ? `<p class="hint ${otp.bad ? 'err' : ''}" role="status">${esc(otp.msg)}</p>` : ''}`;
}
const mine = () => lsGet('roma.mine.v1', []);
const remember = id => lsSet('roma.mine.v1', [id].concat(mine().filter(x => x !== id)).slice(0, 12));
let toastTimer;
function toast(t, ms) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), ms || 1800); }

/* ============ QR ============ */
/* Der QR-Code trägt die Bestellung selbst als Text (UTF-8). Erste Zeile enthält den Code, damit Handscanner ihn sofort lesen. */
const utf8 = s => unescape(encodeURIComponent(s));
const longDate = ds => { const d = dateOf(ds); return `${WD[d.getDay()].slice(0, 2)} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`; };
function qrText(o) {
  const lines = [`ROMA Bestellung ${codeOf(o)}`, `Abholung ${longDate(o.date)}, ${o.slot ? o.slot + ' Uhr' : 'Zeit legt das Restaurant fest'}`, `Name: ${o.name}`, '--------'];
  const items = o.items.slice(0, 12);
  items.forEach(i => lines.push(`${i.q}x ${i.nr ? i.nr + ' ' : ''}${i.n}${i.v ? ' (' + short(i.v) + ')' : ''}${i.o && i.o.length ? ', ' + i.o.join(', ') : ''}: ${eur(i.p * i.q)}`));
  if (o.items.length > items.length) lines.push(`+ ${o.items.length - items.length} weitere Positionen`);
  if (o.note) lines.push(`Anmerkung: ${o.note}`);
  lines.push('--------', `Summe: ${eur(o.total)}`, 'Zahlung bei Abholung');
  return lines.join('\n');
}
function qrSvg(text, label) {
  if (!window.qrcode) return `<div style="padding:30px 10px">QR-Code nicht verfügbar.<br>Bitte den Code unten nennen.</div>`;
  const q = window.qrcode(0, text.length > 300 ? 'L' : 'M'); q.addData(utf8(text)); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 2} ${r + 2}h1v1h-1z`;
  const s = n + 4;
  return `<svg viewBox="0 0 ${s} ${s}" shape-rendering="crispEdges" role="img" aria-label="${esc(label || 'QR-Code')}"><rect width="${s}" height="${s}" fill="#fff"/><path d="${d}" fill="#1F1A16"/></svg>`;
}

/* ============ Gast: Startseite ============ */
const DEMO_TICKET = { id: 'beispiel', code: '4821', date: ymd(new Date()), slot: '18:30', name: 'Beispiel', note: '', total: 31.4, items: [{ nr: '33', n: 'Pizza Margherita', v: 'Groß (ca. 40 cm)', o: [], q: 1, p: 15.9 }, { nr: '109', n: 'Rigatoni Napoli', v: '', o: [], q: 1, p: 15.5 }] };
const SIG = [['pizza33', 'margherita', 'Pizza'], ['nudeln100', 'pasta', 'Nudeln'], ['forno125', 'forno', 'Aus dem Holzofen'], ['dessertd1', 'tiramisu', 'Dessert']];
function priceFrom(it) { return it.prices.length > 1 ? 'ab ' + eur(Math.min(...it.prices)) : eur(it.prices[0]); }
function headerHTML() {
  return `<div class="demostrip">Demo-Version zur Vorführung · <span id="livestat">Verbindung wird geprüft …</span></div><header class="top"><div class="wrap topin">
  <a class="brand" href="#" data-act="home" aria-label="Ristorante Roma, Startseite"><b>Rom<i>a</i></b><small>Ristorante · Pizzeria</small></a>
  <nav class="nav" aria-label="Hauptnavigation"><button data-act="scroll" data-to="menu">Speisekarte</button><button data-act="scroll" data-to="abholung">Abholung</button><button data-act="scroll" data-to="kontakt">Kontakt</button></nav>
  <div class="topact"><span class="status"><span class="dot" id="hdot"></span><span id="htxt"></span></span><button class="btn ghost small" id="btnTicket" data-act="myorder" hidden><span class="l-long">Meine Bestellung</span><span class="l-short">Bestellung</span></button><button class="btn small cartbtn" data-act="cart" aria-label="Warenkorb"><svg class="l-short" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 7h12l-1 13H7L6 7z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/></svg><span class="l-long">Warenkorb</span> <span class="badge num" id="cartN">0</span></button></div>
</div></header>`;
}
function guestHTML() {
  return headerHTML() + `
<main>
<section class="hero" id="top"><img src="${IMG.hero}" alt="Pizzen im brennenden Holzofen" fetchpriority="high">
  <div class="wrap">
    <div>
      <span class="eyebrow">Holzofen · Bad Nauheim</span>
      <h1>Willkommen im <em>Pizza-Himmel</em></h1>
      <p class="lead">Ehrlich und geschmackvoll: Pizza direkt auf Stein aus dem Holzofen gebacken. Online bestellen, wir sagen dir die Abholzeit, und vor Ort zeigst du einfach den QR-Code.</p>
      <div class="cta"><button class="btn big" data-act="scroll" data-to="menu">Jetzt bestellen</button><button class="btn line-light big" data-act="scroll" data-to="abholung">So funktioniert’s</button></div>
    </div>
    <aside class="hcard" aria-label="Heute">
      <div class="row"><span class="dot" id="odot" style="margin-top:7px"></span><div><small>Heute</small><b id="openTxt"></b></div></div>
      <hr><div><small>Abholzeit</small><b>Legen wir nach deiner Bestellung fest</b></div>
      <hr><div><small>Abholung</small><b>Hauptstraße 6, Bad Nauheim</b></div>
    </aside>
  </div>
</section>

<section class="sec"><div class="wrap">
  <div class="sec-h"><div><span class="eyebrow">Beliebt</span><h2>Frisch aus Küche und Holzofen</h2></div><p>Ein Auszug aus unserer Karte. Mit einem Tipp landet das Gericht im Warenkorb.</p></div>
  <div class="sig">${SIG.map(([id, img, cat]) => { const it = BYID[id]; return `<article class="dish"><figure><img src="${IMG[img]}" alt="${esc(it.name)}" loading="lazy"></figure><div class="b"><span class="hint">${esc(cat)}</span><h3>${esc(it.name)}</h3><p>${esc(it.desc || '')}</p><div class="f"><b class="num">${priceFrom(it)}</b><button class="btn small" data-act="pickitem" data-id="${id}">Hinzufügen</button></div></div></article>`; }).join('')}</div>
</div></section>

<section class="sec" id="abholung"><div class="wrap pick">
  <div class="pickimg"><img src="${IMG.chef}" alt="Pizzabäcker holt Pizza aus dem Ofen" loading="lazy">
    <div class="phone" aria-label="Beispiel-QR-Code">${qrSvg(qrText(DEMO_TICKET), 'Beispiel-QR-Code mit Bestelldaten')}<b>${DEMO_TICKET.code}</b><small>Beispiel: Scannen zeigt die Bestellung</small></div></div>
  <div>
    <span class="eyebrow">Abholung</span>
    <h2 style="font-size:clamp(2.1rem,4.4vw,3.4rem);margin-top:12px">Bestellen, kommen, QR-Code zeigen</h2>
    <ol class="steps">
      <li><span class="n">1</span><div><h3>Gerichte wählen</h3><p>Die komplette Speisekarte mit Größen und Extras, alle Speisen auch zum Mitnehmen.</p></div></li>
      <li><span class="n">2</span><div><h3>Abholzeit von uns</h3><p>Wir nehmen deine Bestellung an und legen die Abholzeit fest. Du siehst sie sofort auf deiner Bestellseite.</p></div></li>
      <li><span class="n">3</span><div><h3>QR-Code zeigen</h3><p>Dein QR-Code enthält deine komplette Bestellung: Name, Abholzeit, Gerichte und Betrag. Wir scannen ihn mit dem Handy, sehen sofort, was du bestellt hast, und geben dir deine Bestellung.</p></div></li>
    </ol>
  </div>
</div></section>

<section class="sec" id="menu"><div class="wrap">
  <div class="sec-h"><div><span class="eyebrow">Speisekarte</span><h2>Bestellen &amp; abholen</h2></div><p>Alle Preise in Euro. Bezahlt wird bei Abholung. Bier, Wein und Aperitifs gibt es vor Ort.</p></div>
  <div class="menuhead">
    <div class="cats" id="cats" role="group" aria-label="Kategorien"></div>
    <div class="searchrow"><input class="search" id="q" type="search" placeholder="Gericht, Zutat oder Nummer suchen" aria-label="Speisekarte durchsuchen" autocomplete="off"><button class="linkbtn" data-act="legend">Allergene &amp; Zusatzstoffe</button></div>
  </div>
  <div id="menubody"></div>
  <details class="onsite"><summary>Weitere Getränke (nur vor Ort)</summary><div class="grid">${DRINKS_ONSITE.map(g => `<div><h4>${esc(g.t)}</h4>${g.r.map(r => `<div class="row"><span>${esc(r[0])}</span><span>${esc(r[1])}</span></div>`).join('')}</div>`).join('')}</div></details>
</div></section>

<section class="sec"><div class="wrap"><div class="amb">
  <figure><img src="${IMG.interior}" alt="Gedeckte Tische in einem italienischen Restaurant" loading="lazy"></figure>
  <div class="t"><span class="eyebrow">Ristorante Roma</span><h2>Ehrlich und geschmackvoll</h2>
    <p>Mitten in Bad Nauheim, an der Hauptstraße. Bei uns kommt die Pizza aus dem Holzofen und wird direkt auf Stein gebacken.</p>
    <ul><li>43 Pizza-Spezialitäten aus dem Holzofen</li><li>Kurze Wartezeiten dank Steinofen</li><li>Portionen auch klein, für Kinder und Senioren</li><li>Tischreservierung telefonisch: 06032 / 92818 85</li></ul></div>
</div></div></section>

<section class="sec" id="kontakt"><div class="wrap">
  <div class="sec-h"><div><span class="eyebrow">Besuch</span><h2>So findest du uns</h2></div></div>
  <div class="contact">
    <div class="card"><h3>Adresse</h3><ul><li>Ristorante Roma<br>Hauptstraße 6<br>61231 Bad Nauheim</li><li><a href="https://www.google.com/maps/search/?api=1&query=Hauptstra%C3%9Fe+6+61231+Bad+Nauheim" target="_blank" rel="noopener">Route in Google Maps</a></li></ul></div>
    <div class="card"><h3>Öffnungszeiten</h3><ul class="hours"><li><span>Montag bis Freitag</span><b>11:30–14:30<br>17:00–22:30</b></li><li><span>Samstag, Sonntag, Feiertage</span><b>11:30–22:30</b></li></ul></div>
    <div class="card"><h3>Kontakt</h3><ul><li>Telefon: 06032 / 92818 85</li><li>Mobil: 0162 / 8702152</li><li>info@restaurantroma.de</li><li><a href="https://www.instagram.com/romabadnauheim/" target="_blank" rel="noopener">Instagram</a> · <a href="https://www.facebook.com/pg/romabadnauheim/community/" target="_blank" rel="noopener">Facebook</a></li></ul></div>
  </div>
</div></section>
</main>
<footer class="foot"><div class="wrap"><span>© Ristorante Roma, Bad Nauheim · Fotos: Pexels</span><span><a href="https://restaurantroma.de/?page_id=1101" target="_blank" rel="noopener">Impressum</a> · <a href="https://restaurantroma.de/?page_id=1107" target="_blank" rel="noopener">Datenschutz</a></span></div></footer>
<button class="cartbar" id="cartbar" data-act="cart" hidden><span id="cbTxt"></span><span class="go">Zur Kasse</span></button>`;
}

function renderCats() {
  $('#cats').innerHTML = CATS.map(c => { const im = CATIMG[c.id]; return `<button class="chip ${im ? '' : 'noimg'}" data-act="cat" data-id="${c.id}" aria-pressed="${!ui.q && ui.cat === c.id}">${im ? `<img src="${IMG[im]}" alt="">` : ''}${esc(c.name)}</button>`; }).join('');
}
function itemRow(it, showCat) {
  const codes = [...it.allergens, ...it.additives];
  const label = it.name + (it.nr ? ' Nummer ' + it.nr : '');
  const btns = it.prices.length > 1
    ? it.prices.map((p, i) => `<button class="addbtn" data-act="add" data-id="${it.id}" data-vi="${i}" aria-label="${esc(label)}, ${esc(it.sizes[i])}, ${eur(p)}, hinzufügen"><small>${esc(short(it.sizes[i]))}</small><b class="num">${eur(p)}</b></button>`).join('')
    : `<button class="addbtn solo" data-act="add" data-id="${it.id}" data-vi="0" aria-label="${esc(label)}, ${eur(it.prices[0])}, hinzufügen"><b class="num">${eur(it.prices[0])}</b><span class="plus" aria-hidden="true">+</span></button>`;
  return `<article class="item"><h4>${it.nr ? `<span class="nr">${it.nr}</span>` : ''}${esc(it.name)}${codes.length ? `<span class="codes">(${codes.join(', ')})</span>` : ''}${showCat ? `<span class="tag">${esc(CATS.find(c => c.id === it.cat).name)}</span>` : ''}</h4>${it.desc ? `<p class="desc">${esc(it.desc)}</p>` : ''}<div class="buy">${btns}</div></article>`;
}
function renderMenu() {
  const q = ui.q.trim().toLowerCase(); let html;
  if (q) {
    const hits = MENU.filter(i => (i.name + ' ' + i.desc + ' ' + i.nr).toLowerCase().includes(q));
    html = hits.length ? `<div class="cattitle"><h3>${hits.length} Treffer</h3></div><div class="items">${hits.map(i => itemRow(i, true)).join('')}</div>` : `<p class="empty">Nichts gefunden für „${esc(ui.q)}“. Versuche es mit einer Zutat wie Salami oder einer Nummer.</p>`;
  } else {
    const c = CATS.find(x => x.id === ui.cat), im = CATIMG[c.id];
    const head = im
      ? `<div class="catbanner"><img src="${IMG[im]}" alt=""><div><h3>${esc(c.full || c.name)}</h3>${c.note ? `<p>${esc(c.note)}</p>` : ''}</div></div>`
      : `<div class="cattitle"><h3>${esc(c.full || c.name)}</h3>${c.note ? `<p>${esc(c.note)}</p>` : ''}</div>`;
    html = head + `<div class="items">${MENU.filter(i => i.cat === c.id).map(i => itemRow(i)).join('')}</div>`;
  }
  $('#menubody').innerHTML = html;
}

/* ----- Optionen-Sheet ----- */
const sheetValid = s => BYID[s.id].opts.every(g => !g.req || g.c.some(([lab]) => s.o.has(lab)));
function renderSheet() {
  const root = $('#sheet'), s = ui.sheet;
  syncScrim();
  if (!s) { root.classList.remove('on'); return; }
  let html;
  if (s.type === 'legend') {
    html = `<div class="in"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><h3>Allergene &amp; Zusatzstoffe</h3><button class="x" data-act="sclose" aria-label="Schließen">✕</button></div>
    <div class="grp"><h4>Allergene</h4><div class="legend">${Object.entries(LEGEND_ALLERG).map(([k, v]) => `<span><b>${k})</b>${esc(v)}</span>`).join('')}</div></div>
    <div class="grp"><h4>Zusatzstoffe</h4><div class="legend">${Object.entries(LEGEND_ZUSATZ).map(([k, v]) => `<span><b>${k})</b>${esc(v)}</span>`).join('')}</div></div>
    <p class="hint" style="margin-top:16px">Bei Fragen zu Allergenen sprich uns gern vor der Bestellung an.</p></div>`;
  } else {
    const it = BYID[s.id], ok = sheetValid(s), total = unit({ id: s.id, vi: s.vi, o: Array.from(s.o) }) * s.q;
    html = `<div class="in"><div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start"><h3>${it.nr ? it.nr + '. ' : ''}${esc(it.name)}</h3><button class="x" data-act="sclose" aria-label="Schließen">✕</button></div>
    ${it.desc ? `<p class="desc">${esc(it.desc)}</p>` : ''}
    ${it.prices.length > 1 ? `<div class="grp"><h4>Größe <em>Pflicht</em></h4><div class="opts">${it.sizes.map((z, i) => `<button class="opt" data-act="sv" data-i="${i}" aria-pressed="${s.vi === i}">${esc(z)} · ${eur(it.prices[i])}</button>`).join('')}</div></div>` : ''}
    ${it.opts.map((g, gi) => `<div class="grp"><h4>${esc(g.l)} ${g.req ? '<em>Pflicht</em>' : '(optional)'}</h4><div class="opts">${g.c.map(([lab, pr], ci) => `<button class="opt" data-act="so" data-g="${gi}" data-c="${ci}" aria-pressed="${s.o.has(lab)}">${esc(lab)}${pr ? ' +' + eur(pr) : ''}</button>`).join('')}</div></div>`).join('')}
    <div class="sheetf"><div class="qty"><button data-act="sq" data-d="-1" aria-label="Weniger">−</button><span class="num" aria-live="polite">${s.q}</span><button data-act="sq" data-d="1" aria-label="Mehr">+</button></div>
    <button class="btn" data-act="sadd" ${ok ? '' : 'disabled'}>${ok ? `Hinzufügen · ${eur(total)}` : 'Bitte auswählen'}</button></div></div>`;
  }
  root.innerHTML = html; root.classList.add('on'); root.scrollTop = 0;
}
function syncScrim() { $('#scrim').classList.toggle('on', !!(ui.sheet || ui.drawer)); }

/* ----- Warenkorb-Drawer ----- */
function openDrawer(step) { ui.drawer = true; ui.step = step || 'cart'; renderDrawer(); $('#drawer').classList.add('on'); syncScrim(); Guest.update(); }
function closeDrawer() { ui.drawer = false; $('#drawer').classList.remove('on'); syncScrim(); }
function defaultDay() {
  for (let i = 0; i < 3; i++) { const ds = ymd(new Date(Date.now() + i * 864e5)); if (slotList(ds, 0).length) return ds; }
  return ymd(new Date());
}
function renderDrawer() {
  const dh = $('#dtitle'), db = $('#dbody'), df = $('#dfoot'), c = Store.cfg();
  if (ui.step === 'cart') {
    dh.textContent = 'Dein Warenkorb';
    if (!cart.length) { db.innerHTML = `<p class="empty">Dein Warenkorb ist leer. Wähle Gerichte aus der Speisekarte.</p>`; df.innerHTML = `<button class="btn block" data-act="dclose">Zur Speisekarte</button>`; return; }
    db.innerHTML = (c.paused ? `<div class="notice">Online-Bestellungen sind gerade pausiert, weil die Küche voll ausgelastet ist. Bitte versuche es später noch einmal oder ruf an: 06032 / 92818 85.</div>` : '') +
      cart.map((l, i) => {
        const it = BYID[l.id], sub = [short(it.sizes[l.vi]), ...l.o].filter(Boolean).join(' · ');
        return `<div class="line"><b>${it.nr ? it.nr + '. ' : ''}${esc(it.name)}</b><span class="lt num">${eur(unit(l) * l.q)}</span><small>${esc(sub)}</small><span></span><div class="qty"><button data-act="qty" data-i="${i}" data-d="-1" aria-label="Weniger">−</button><span class="num">${l.q}</span><button data-act="qty" data-i="${i}" data-d="1" aria-label="Mehr">+</button></div><button class="rm" data-act="rm" data-i="${i}">Entfernen</button></div>`;
      }).join('');
    df.innerHTML = `<div class="tot"><span>Zwischensumme</span><b class="num">${eur(cartTotal())}</b></div><button class="btn block big" data-act="next" ${c.paused ? 'disabled' : ''}>Weiter</button>`;
  } else {
    dh.textContent = 'Deine Angaben';
    db.innerHTML = `<div class="notice" style="background:var(--bg);border-color:var(--line);color:var(--ink)">Die Abholzeit legen wir fest, sobald wir deine Bestellung annehmen. Du siehst sie sofort auf deiner Bestellseite.</div>
      <div class="field"><label for="f-name">Name (optional)</label><input id="f-name" data-f="name" autocomplete="name" maxlength="60" value="${esc(ui.form.name)}"></div>
      <div class="field"><label for="f-phone">Handynummer${SMS_ON() ? ', wird per SMS-Code bestätigt' : ''}</label><input id="f-phone" data-f="phone" type="tel" autocomplete="tel" maxlength="30" placeholder="0151 2345678" value="${esc(ui.form.phone)}"></div>
      <div id="otpbox" class="otpbox"></div>
      <div class="field"><label for="f-note">Anmerkung (optional)</label><textarea id="f-note" data-f="note" rows="2" maxlength="300">${esc(ui.form.note)}</textarea></div>
      <p class="hint">Bezahlt wird bei Abholung vor Ort. Mit der Bestellung stimmst du der <a href="https://restaurantroma.de/?page_id=1107" target="_blank" rel="noopener">Datenschutzerklärung</a> zu.</p>`;
    df.innerHTML = `<p class="err" id="ferr" role="alert"></p><div class="tot"><span>Gesamt</span><b class="num">${eur(cartTotal())}</b></div><div style="display:flex;gap:10px"><button class="btn ghost" data-act="back">Zurück</button><button class="btn" style="flex:1" data-act="submit">Verbindlich bestellen</button></div>`;
    renderOtp(); otpSession().then(renderOtp);
  }
}
function renderDays() {
  const el = $('#days'); if (!el) return;
  el.innerHTML = [0, 1, 2].map(i => {
    const ds = ymd(new Date(Date.now() + i * 864e5)), n = slotList(ds, 0).length;
    return `<button class="chip noimg" data-act="day" data-d="${ds}" aria-pressed="${ui.day === ds}" ${n ? '' : 'disabled'}>${dayLabel(ds)}</button>`;
  }).join('');
}
function renderSlots() {
  const g = $('#slotgrid'); if (!g) return;
  const list = slotList(ui.day, cartOven());
  if (ui.slot && !list.some(s => s.t === ui.slot && s.state !== 'full')) ui.slot = null;
  g.innerHTML = list.length ? list.map(s => `<button class="slot ${s.state}" data-act="slot" data-t="${s.t}" aria-pressed="${ui.slot === s.t}" ${s.state === 'full' ? 'disabled' : ''}><b class="num">${s.t}</b><small>${s.state === 'full' ? 'belegt' : s.state === 'few' ? `noch ${s.left}` : 'frei'}</small></button>`).join('') : `<p class="empty">Für diesen Tag gibt es keine Abholzeiten mehr.</p>`;
  $('#slothint').textContent = DEMO_OPEN ? `Demo: Bestellung rund um die Uhr möglich, frühestens ${Store.cfg().lead} Minuten nach der Bestellung.` : `Frühestens ${Store.cfg().lead} Minuten nach der Bestellung. Letzte Abholung 15 Minuten vor Küchenschluss.`;
}
function submitOrder() {
  const f = ui.form, err = m => { $('#ferr').textContent = m; };
  if (SMS_ON() ? !otpOk() : digits(f.phone).length < 6) return err(SMS_ON() ? 'Bitte bestätige zuerst deine Handynummer mit dem SMS-Code.' : 'Bitte gib eine Telefonnummer an, unter der wir dich erreichen.');
  if (!DEMO_OPEN && !slotList(ymd(new Date()), 0).length) return err('Wir haben gerade geschlossen. Online-Bestellungen sind während der Öffnungszeiten möglich.');
  if (Store.cfg().paused) return err('Online-Bestellungen sind gerade pausiert. Bitte ruf uns an: 06032 / 92818 85.');
  const items = cart.map(l => { const it = BYID[l.id]; return { nr: it.nr, n: it.name, v: it.sizes[l.vi] || '', o: l.o, q: l.q, p: unit(l), ov: it.oven ? 1 : 0 }; });
  const today = ymd(new Date()); const o = { ...newIds(today), date: today, slot: null, name: f.name.trim().slice(0, 60) || 'Gast', phone: (SMS_ON() ? otp.verified : f.phone.trim()).slice(0, 30), verified: SMS_ON(), smsDemo: SMS_DEMO(), note: f.note.trim().slice(0, 300), items, total: Math.round(cartTotal() * 100) / 100, oven: cartOven(), status: 'neu', created: Date.now(), ch: 'online' };
  const btn = $('[data-act=submit]'); btn.disabled = true; btn.textContent = 'Wird gesendet …';
  const send = (x, n) => Store.put(x).catch(e => {
    Store.dropLocal(x.id);
    if (n > 0 && e && e.code === '23505') return send({ ...x, ...newIds(x.date) }, n - 1);
    throw e;
  });
  send(o, 3).then(o => {
    remember(o.id);
    cart = []; saveCart(); ui.slot = null; ui.form.note = ''; ui.step = 'cart';
    closeDrawer();
    location.hash = 'bestellung-' + o.id;
  }).catch(e => {
    console.error(e);
    btn.disabled = false; btn.textContent = 'Verbindlich bestellen';
    err('Die Bestellung konnte nicht gesendet werden. Bitte Internetverbindung prüfen und erneut versuchen.');
  });
}

const Guest = {
  timer: null,
  mount(root) { root.innerHTML = guestHTML(); renderCats(); renderMenu(); this.update(); this.timer = setInterval(() => this.update(), 30000); },
  unmount() { clearInterval(this.timer); },
  update() {
    const n = cartCount(), os = openState(), p = Store.cfg().paused;
    const set = (id, fn) => { const el = $(id); if (el) fn(el); };
    set('#livestat', e => { const live = Store.mode() === 'geteilt'; e.textContent = !Store.ready() ? 'Verbindung wird geprüft …' : live ? '● Live verbunden' : '○ Nicht verbunden, bitte Seite neu laden'; e.className = live ? 'live' : 'off'; });
    set('#cartN', e => { e.textContent = n; });
    set('#cartbar', e => { e.hidden = !n || ui.drawer; });
    set('#cbTxt', e => { e.textContent = `${n} Artikel · ${eur(cartTotal())}`; });
    const txt = p ? 'Online-Bestellung pausiert' : os.txt, on = os.open && !p;
    set('#openTxt', e => { e.textContent = txt; }); set('#htxt', e => { e.textContent = txt; });
    set('#odot', e => e.classList.toggle('off', !on)); set('#hdot', e => e.classList.toggle('off', !on));
    const act = mine().map(id => Store.get(id)).filter(o => o && ['neu', 'ofen', 'bereit'].includes(o.status));
    set('#btnTicket', e => { e.hidden = !act.length; e.dataset.id = act.length ? act[0].id : ''; });
  }
};

/* ============ Gast: Bestellseite hinter dem QR-Code ============ */
const OrderPage = {
  id: null,
  mount(root, id) {
    this.id = id;
    root.innerHTML = headerHTML() + `<main class="order"><div class="wrap" id="obody"></div></main><footer class="foot"><div class="wrap"><span>© Ristorante Roma, Bad Nauheim</span><span>Hauptstraße 6 · 06032 / 92818 85</span></div></footer>`;
    Guest.update(); this.update();
  },
  unmount() {},
  update() {
    const el = $('#obody'); if (!el) return;
    Guest.update();
    const o = Store.get(this.id);
    if (!o) {
      el.innerHTML = Store.ready()
        ? `<div class="ostat" style="max-width:640px"><span class="eyebrow">Bestellung ${esc(this.id.slice(-4))}</span><h1>Bestellung nicht gefunden</h1><p class="muted">Prüfe den Code oder ruf uns an: 06032 / 92818 85.</p><p style="margin-top:22px"><button class="btn" data-act="home">Zur Speisekarte</button></p></div>`
        : `<p class="empty">Bestellung wird geladen …</p>`;
      return;
    }
    const idx = o.status === 'storniert' ? -1 : STEPS.indexOf(o.status);
    const labels = ['Bestellung ist eingegangen', 'In Zubereitung', 'Bereit', 'Abgeholt'];
    const head = { neu: 'Danke, deine Bestellung ist da', ofen: 'Deine Bestellung ist im Ofen', bereit: 'Fertig. Du kannst abholen', abgeholt: 'Guten Appetit', storniert: 'Bestellung storniert' }[o.status];
    const n = o.items.reduce((k, i) => k + i.q, 0);
    el.innerHTML = `<div class="ogrid">
      <div class="otop">
        <span class="eyebrow">Bestellung für ${esc(o.name)}</span>
        <h1>${head}</h1>
        ${['neu', 'ofen', 'bereit'].includes(o.status) ? (o.slot ? `<div class="otime"><small>Deine Abholzeit</small><b class="num">${o.slot} Uhr</b><span>${dayLabel(o.date)}</span></div>` : `<div class="otime wait"><small>Deine Abholzeit</small><b><i class="dot"></i>wird ermittelt …</b></div>`) : ''}
        ${o.status === 'storniert' ? `<div class="notice">Diese Bestellung wurde storniert. Bei Fragen ruf uns an: 06032 / 92818 85.</div>` : `<div class="prog" aria-label="Status: ${STATUS[o.status]}">${labels.map((l, i) => `<div class="${i < idx ? 'done' : i === idx ? 'cur done' : ''}"><i>${i <= idx ? '✓' : i + 1}</i>${l}</div>`).join('')}</div>`}
      </div>
      <div class="ticket">
        <div class="qr">${qrSvg(qrText(o), 'QR-Code mit den Daten der Bestellung ' + codeOf(o))}</div>
        <div class="code num">${codeOf(o)}</div>
        <div class="hint">Diesen QR-Code bei Abholung zeigen.</div>
        <div class="meta"><div><small>Abholung</small><b class="num">${when(o)}</b></div><div style="text-align:right"><small>Summe</small><b class="num">${eur(o.total)}</b></div></div>
        <button class="tmore" data-act="scroll" data-to="odetails">Bestelldetails ansehen · ${n} ${n === 1 ? 'Artikel' : 'Artikel'} <span aria-hidden="true">↓</span></button>
      </div>
      <div class="odet" id="odetails">
        <h2 class="odh">Deine Bestellung</h2>
        <ul class="olist">${o.items.map(i => `<li><span><b>${i.q}×</b> ${esc(i.n)}${i.v ? ' · ' + esc(short(i.v)) : ''}${i.o && i.o.length ? `<small>${esc(i.o.join(', '))}</small>` : ''}</span><span class="num">${eur(i.p * i.q)}</span></li>`).join('')}
        <li class="sum"><span>Summe</span><span class="num">${eur(o.total)}</span></li></ul>
        ${o.note ? `<p class="hint" style="margin-top:12px">Anmerkung: ${esc(o.note)}</p>` : ''}
        <div class="ometa"><div><small>Abholzeit</small><b class="num">${when(o)}</b></div><div><small>Ort</small><b>Hauptstraße 6, Bad Nauheim</b></div><div><small>Zahlung</small><b>Bei Abholung</b></div></div>
        <p class="hint" style="margin-top:16px">Diese Seite aktualisiert sich automatisch. Tipp: Mach einen Screenshot vom QR-Code, dann hast du ihn auch ohne Netz dabei.</p>
        <p style="margin-top:20px"><button class="btn ghost" data-act="home">Weiter zur Speisekarte</button></p>
      </div></div>`;
  }
};

/* ============ Team: PIN, Ausgabe, Küche ============ */
const Pin = {
  mount(root, next) {
    this.next = next;
    root.innerHTML = `<div class="pin"><a class="brand" href="#" data-act="home" style="align-items:center;margin:0 auto"><b>Rom<i>a</i></b><small>Team-Bereich</small></a>
    <h1>Anmelden</h1><p class="muted">Ausgabe und Küche sind nur für das Team. Bitte PIN eingeben.</p>
    <form id="pinform"><input id="pinin" type="password" inputmode="numeric" autocomplete="off" maxlength="8" aria-label="PIN"><p class="err" id="pinerr" role="alert"></p><button class="btn block big" type="submit">Anmelden</button></form>
    <p class="hint" style="margin-top:18px">PIN vergessen? Die Start-PIN ist 1234, solange sie nicht geändert wurde.</p></div>`;
    $('#pinform').addEventListener('submit', e => {
      e.preventDefault();
      pinOk($('#pinin').value).then(ok => {
        if (ok) { lsSet('roma.staff.v1', true); Notifier.check(); route(); }
        else { $('#pinerr').textContent = 'PIN falsch. Bitte erneut versuchen.'; $('#pinin').value = ''; }
      });
    });
    $('#pinin').focus();
  },
  unmount() {}
};

const checked = new Set();
/* Kamera-Scan: Foto aus der Handykamera, QR mit jsQR lesen (lädt nur im Team-Bereich) */
let jsqrP = null;
function loadJsQR() {
  if (window.jsQR) return Promise.resolve();
  return jsqrP || (jsqrP = new Promise((res, rej) => {
    const sc = document.createElement('script'); sc.src = 'vendor/jsQR.js';
    sc.onload = () => res(); sc.onerror = () => { jsqrP = null; rej(new Error('QR-Leser konnte nicht geladen werden. Internetverbindung prüfen.')); };
    document.head.appendChild(sc);
  }));
}
async function readQR(file) {
  await loadJsQR();
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
    const sizes = [1000, 700, 1400, 500];
    for (let k = 0; k < sizes.length; k++) {
      const f = Math.min(1, sizes[k] / Math.max(img.naturalWidth, img.naturalHeight));
      cv.width = Math.round(img.naturalWidth * f); cv.height = Math.round(img.naturalHeight * f);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      const d = ctx.getImageData(0, 0, cv.width, cv.height);
      const r = window.jsQR(d.data, d.width, d.height, { inversionAttempts: k === sizes.length - 1 ? 'attemptBoth' : 'dontInvert' });
      if (r) { try { return new TextDecoder('utf-8').decode(new Uint8Array(r.binaryData)); } catch (e) { return r.data; } }
    }
    return '';
  } finally { URL.revokeObjectURL(url); }
}

const Aus = {
  res: null, hit: 0,
  mount(root) {
    root.innerHTML = `<div class="ausgabe"><section class="scanbox">
      <button class="btn big block camscan" data-act="camopen"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><rect x="7" y="7" width="10" height="10" rx="1"/></svg>QR-Code des Gastes scannen</button>
      <input class="sr" id="camin" type="file" accept="image/*" capture="environment">
      <p class="hint camhint" id="camstat">Öffnet die Kamera. QR-Code in den Rahmen halten, die Bestellung erscheint sofort. <label for="camin" class="linkbtn">Stattdessen Foto aufnehmen</label></p>
      <div class="or"><span>oder eingeben</span></div>
      <input class="scanin" id="scan" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="4-stelliger Code oder Name" aria-label="Bestellcode oder Name">
      <div class="res" id="res"></div></section>
    <div class="cam" id="cam" hidden><video id="camv" playsinline muted></video><div class="camframe" aria-hidden="true"></div><p class="camtxt" id="camtxt">QR-Code in den Rahmen halten</p><button class="btn light big" data-act="camclose">Abbrechen</button></div>
    <aside class="side"><h3>Bereit zur Abholung <span class="badge num" id="rcount">0</span></h3><div id="rlist"></div><h3 style="margin-top:22px">Abgeholt heute <span class="badge num" id="lcount">0</span></h3><div id="llist" class="donelist"></div></aside></div>`;
    const inp = $('#scan');
    loadJsQR().catch(() => {});
    $('#camin').addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0]; e.target.value = '';
      if (!f) return;
      const st = $('#camstat'); st.textContent = 'Wird gelesen …';
      try {
        const txt = await readQR(f), pc = parseCode(txt);
        if (!pc) { st.textContent = 'Kein Bestell-QR-Code erkannt. Bitte näher ran, scharf stellen und erneut scannen.'; return; }
        this.res = this.find(txt);
        st.textContent = 'Erkannt: Code ' + (pc.code || pc.id.slice(-4)); this.update();
        $('#res').scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (err) { st.textContent = err && err.message ? err.message : 'Scan fehlgeschlagen. Bitte erneut versuchen.'; }
    });
    inp.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const r = this.find(inp.value);
      // Ein Text-QR kommt vom Handscanner zeilenweise an: Folgezeilen nach einem Treffer ignorieren
      if ((!r || r.kind === 'none') && Date.now() - this.hit < 2000) { inp.value = ''; return; }
      this.res = r; if (r && r.kind === 'order') { inp.value = ''; this.hit = Date.now(); }
      this.update();
    });
    inp.addEventListener('input', () => {
      const v = inp.value.trim();
      // 4-stelliger Code: Bestellung sofort öffnen, ohne Enter. Tastatur schließen, damit die Bestellung sichtbar ist.
      if (/^\d{4}$/.test(v)) {
        this.res = this.find(v); this.update();
        if (this.res && this.res.kind === 'order') { inp.value = ''; inp.blur(); $('#res').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
        return;
      }
      if (v.length >= 2 && !parseCode(v) && !/^(https?:|ROMA)/i.test(v)) { const r = this.find(v); this.res = r && r.kind !== 'none' ? r : null; this.update(); } });
    this.update(); inp.focus();
  },
  unmount() { this.stopCam(); },
  stream: null, loop: null,
  async startCam() {
    const st = $('#camstat');
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) { $('#camin').click(); return; }
    try {
      await loadJsQR();
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
    } catch (e) {
      st.textContent = e && e.name === 'NotAllowedError' ? 'Kamerazugriff wurde verweigert. Bitte in den Browser-Einstellungen erlauben oder Foto aufnehmen.' : (e && e.message) || 'Kamera nicht verfügbar. Bitte Foto aufnehmen.';
      return;
    }
    const v = $('#camv'), box = $('#cam'); box.hidden = false; v.srcObject = this.stream;
    try { await v.play(); } catch (e) { /* iOS startet nach Nutzeraktion */ }
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
    const tick = () => {
      if (!this.stream) return;
      if (v.readyState >= 2 && v.videoWidth) {
        const f = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
        cv.width = Math.round(v.videoWidth * f); cv.height = Math.round(v.videoHeight * f);
        ctx.drawImage(v, 0, 0, cv.width, cv.height);
        const d = ctx.getImageData(0, 0, cv.width, cv.height), r = window.jsQR(d.data, d.width, d.height, { inversionAttempts: 'dontInvert' });
        if (r) {
          let txt; try { txt = new TextDecoder('utf-8').decode(new Uint8Array(r.binaryData)); } catch (e) { txt = r.data; }
          const pc = parseCode(txt);
          if (pc) {
            this.stopCam(); if (navigator.vibrate) navigator.vibrate(80);
            this.res = this.find(txt); st.textContent = 'Erkannt: Code ' + (pc.code || pc.id.slice(-4)); this.update();
            $('#res').scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
          }
          $('#camtxt').textContent = 'Das ist kein Bestell-QR-Code von Roma.';
        }
      }
      this.loop = setTimeout(tick, 120);
    };
    tick();
  },
  stopCam() {
    clearTimeout(this.loop);
    if (this.stream) { this.stream.getTracks().forEach(t => t.stop()); this.stream = null; }
    const box = $('#cam'); if (box) box.hidden = true;
  },
  find(q) {
    const s = q.trim(); if (!s) return null;
    const today = ymd(new Date()), all = Store.orders(), pc = parseCode(s);
    if (pc) {
      if (pc.id && Store.get(pc.id)) return { kind: 'order', id: pc.id };
      if (pc.code) {
        const t = all.filter(o => o.date === today && codeOf(o) === pc.code);
        if (t.length === 1) return { kind: 'order', id: t[0].id };
        const r = all.filter(o => codeOf(o) === pc.code).sort((a, b) => b.date.localeCompare(a.date));
        if (r.length === 1) return { kind: 'order', id: r[0].id }; if (r.length > 1) return { kind: 'list', ids: r.map(o => o.id) };
      }
      return { kind: 'none', q: pc.code || pc.id };
    }
    const ql = s.toLowerCase(), m = all.filter(o => o.date === today && o.status !== 'storniert' && o.name.toLowerCase().includes(ql));
    if (m.length === 1) return { kind: 'order', id: m[0].id }; if (m.length > 1) return { kind: 'list', ids: m.map(o => o.id) };
    return { kind: 'none', q: s };
  },
  rrow(o) { return `<button class="rrow" data-act="pickorder" data-id="${o.id}"><span class="t num">${o.slot || '–'}</span><span><b>${esc(o.name)}</b><small>Code ${codeOf(o)}${o.date !== ymd(new Date()) ? ' · ' + dayLabel(o.date) : ''}</small></span><span class="num">${eur(o.total)}</span></button>`; },
  card(o) {
    const today = ymd(new Date());
    let ban, can = true, label = 'Übergeben';
    if (o.status === 'abgeholt') { ban = `<div class="banner bad">Bereits abgeholt${o.done ? ' um ' + fmtTime(o.done) + ' Uhr' : ''}.</div>`; can = false; }
    else if (o.status === 'storniert') { ban = `<div class="banner bad">Diese Bestellung wurde storniert.</div>`; can = false; }
    else if (o.date !== today) { ban = `<div class="banner wait">Diese Bestellung gilt für ${dayLabel(o.date)}, nicht für heute.</div>`; can = false; }
    else if (o.status === 'bereit') ban = `<div class="banner ok">Bereit. Jetzt übergeben.</div>`;
    else { ban = `<div class="banner wait">Noch nicht fertig: ${STATUS[o.status]}.</div>`; label = 'Trotzdem übergeben'; }
    return `${ban}<div class="bigno"><div><div class="no num">${codeOf(o)}</div><div class="hint">Bestellcode</div></div><div style="text-align:right"><div class="who">${esc(o.name)}</div><div class="hint num">${when(o)} · Tel. ${esc(o.phone)}</div></div></div>
    <ul class="check">${o.items.map((i, k) => `<li><label><input type="checkbox" data-chk="${o.id}:${k}" ${checked.has(o.id + ':' + k) ? 'checked' : ''}><span><b>${i.q}×</b> ${esc(i.n)}${i.v ? ' · ' + esc(short(i.v)) : ''}${i.o && i.o.length ? `<span class="o">${esc(i.o.join(', '))}</span>` : ''}</span></label></li>`).join('')}</ul>
    ${o.note ? `<div class="notice">Anmerkung: ${esc(o.note)}</div>` : ''}
    <div class="pay"><span>Zu kassieren</span><b class="num">${eur(o.total)}</b></div>
    ${can ? `<button class="btn ${o.status === 'bereit' ? 'ok' : 'ghost'} block big" data-act="handover" data-id="${o.id}">${label}</button>` : ''}`;
  },
  update() {
    const res = $('#res'); if (!res) return;
    const today = ymd(new Date()), all = Store.orders().filter(o => o.date === today), r = this.res;
    if (!r) res.innerHTML = `<p class="hint">Warte auf Scan. Die gefundene Bestellung erscheint hier mit allen Positionen zum Abhaken.</p>`;
    else if (r.kind === 'none') res.innerHTML = `<div class="banner bad">Keine Bestellung gefunden für „${esc(r.q)}“.</div>`;
    else if (r.kind === 'list') res.innerHTML = `<p class="hint" style="margin-bottom:10px">Mehrere Treffer, bitte wählen:</p>` + r.ids.map(id => Store.get(id)).filter(Boolean).map(o => this.rrow(o)).join('');
    else { const o = Store.get(r.id); res.innerHTML = o ? this.card(o) : (Store.ready() ? `<div class="banner bad">Bestellung ${esc(r.id)} nicht gefunden.</div>` : `<p class="hint">Bestellung wird geladen …</p>`); }
    const ready = all.filter(o => o.status === 'bereit').sort((a, b) => (a.slot || '').localeCompare(b.slot || '') || a.created - b.created);
    $('#rcount').textContent = ready.length;
    $('#rlist').innerHTML = ready.length ? ready.slice(0, 40).map(o => this.rrow(o)).join('') : `<p class="hint">Nichts wartet gerade auf Abholung.</p>`;
    const done = all.filter(o => o.status === 'abgeholt').sort((a, b) => (b.done || 0) - (a.done || 0));
    $('#lcount').textContent = done.length;
    $('#llist').innerHTML = done.length ? done.map(o => `<button class="rrow done" data-act="pickorder" data-id="${o.id}"><span class="t num">${o.slot || '–'}</span><span><b>${esc(o.name)}</b><small>Code ${codeOf(o)}${o.done ? ' · abgeholt ' + fmtTime(o.done) + ' Uhr' : ''}</small></span><span class="num">${eur(o.total)}</span></button>`).join('') : `<p class="hint">Noch nichts übergeben.</p>`;
  }
};

const NAMES = ['Anna', 'Jonas', 'Mia', 'Lukas', 'Sophie', 'Elias', 'Emma', 'Noah', 'Lea', 'Paul', 'Hanna', 'Felix', 'Laura', 'Tim', 'Nora', 'Ben', 'Lena', 'Max', 'Clara', 'David', 'Yusuf', 'Aylin', 'Marco', 'Giulia', 'Stefan', 'Petra', 'Tobias', 'Sabine', 'Kemal', 'Ines'];
const SUR = ['M.', 'K.', 'S.', 'B.', 'H.', 'W.', 'R.', 'F.', 'Z.', 'T.', 'L.', 'D.'];
function demoOrders(count, spread) {
  const today = ymd(new Date()), slots = slotsFor(new Date()), cfg = Store.cfg(), L = loadMap(today), out = [];
  const P = { pizza: MENU.filter(i => i.cat === 'pizza' && +i.nr >= 33), nudeln: MENU.filter(i => i.cat === 'nudeln'), forno: MENU.filter(i => i.cat === 'forno'), vor: MENU.filter(i => i.cat === 'vor' || i.cat === 'salat'), grill: MENU.filter(i => i.cat === 'fleisch' || i.cat === 'fisch'), drinks: MENU.filter(i => i.cat === 'drinks') };
  const wt = m => .25 + Math.exp(-Math.pow((m - 1110) / 75, 2)) * 1.7 + Math.exp(-Math.pow((m - 750) / 55, 2)) * .9;
  const nm = nowMin(), taken = new Set();
  const pool = spread === 'rest' ? slots.filter(m => m >= nm + cfg.lead) : slots;
  if (!pool.length) return [];
  for (let k = 0; k < count; k++) {
    let m = null;
    for (let t = 0; t < 30; t++) {
      let r = Math.random() * pool.reduce((s, x) => s + wt(x), 0), c = pool[0];
      for (const x of pool) { r -= wt(x); if (r <= 0) { c = x; break; } }
      const l = L[hm(c)] || { n: 0, oven: 0 };
      if (l.n < cfg.cap && l.oven < cfg.oven - 3) { m = c; break; }
    }
    if (m == null) continue;
    const items = [], n = 1 + Math.floor(Math.random() * 3) + (Math.random() < .25 ? 1 : 0);
    for (let j = 0; j < n; j++) {
      const r = Math.random(), p = r < .55 ? P.pizza : r < .7 ? P.nudeln : r < .8 ? P.forno : r < .88 ? P.vor : r < .94 ? P.grill : P.drinks, it = pick(p);
      const vi = it.prices.length > 1 ? (Math.random() < .45 ? 1 : 0) : 0, o = [];
      it.opts.forEach(g => { if (g.req) o.push(pick(g.c)[0]); else if (Math.random() < .2) o.push(pick(g.c)[0]); });
      items.push({ nr: it.nr, n: it.name, v: it.sizes[vi] || '', o, q: Math.random() < .15 ? 2 : 1, p: unit({ id: it.id, vi, o }), ov: it.oven ? 1 : 0 });
    }
    const diff = m - nm;
    const status = diff < -25 ? 'abgeholt' : diff < -5 ? (Math.random() < .6 ? 'bereit' : 'abgeholt') : diff < 10 ? pick(['ofen', 'ofen', 'bereit']) : diff < 30 ? pick(['neu', 'ofen']) : 'neu';
    const o = { ...newIds(today, taken), date: today, slot: hm(m), name: pick(NAMES) + ' ' + pick(SUR), phone: '0000 000000', note: Math.random() < .12 ? pick(['ohne Zwiebeln', 'bitte gut durchgebacken', 'Pizza in 8 Stücke schneiden', 'Besteck dazu']) : '', items, total: Math.round(items.reduce((s, i) => s + i.p * i.q, 0) * 100) / 100, oven: items.reduce((s, i) => s + i.ov * i.q, 0), status, created: Date.now() - Math.floor(Math.random() * 90) * 60000, demo: true };
    if (status === 'abgeholt') o.done = Date.now() - Math.floor(Math.random() * 60) * 60000;
    const l = L[o.slot] || (L[o.slot] = { n: 0, oven: 0 }); l.n++; l.oven += o.oven;
    o.ch = pick(['online', 'online', 'online', 'telefon', 'telefon', 'theke', 'tisch', 'lieferando']);
    if (o.ch === 'tisch') { o.ref = String(1 + Math.floor(Math.random() * 18)); o.name = 'Tisch ' + o.ref; }
    if (o.ch === 'lieferando') { o.ref = 'LD-' + (1000 + Math.floor(Math.random() * 9000)); o.name = 'Lieferando ' + o.ref; }
    if (o.ch === 'online' && o.status === 'neu' && diff >= 30 && Math.random() < .5) o.slot = null;
    out.push(o);
  }
  return out;
}
let actx;
/* Kurzer Glockenton (Tischglocke, zweimal angeschlagen), per Web Audio erzeugt */
function beep() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const t0 = actx.currentTime + 0.03, out = actx.createGain();
    out.gain.value = 0.32; out.connect(actx.destination);
    const strike = (t, f) => [[1, 1], [2.0, .55], [2.76, .38], [5.4, .16], [8.93, .07]].forEach(([r, a]) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.value = f * r;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5 / Math.sqrt(r));
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 1.6);
    });
    strike(t0, 1318.5); strike(t0 + 0.24, 1318.5);
  } catch (e) { /* kein Ton möglich */ }
}
/* iOS gibt Ton erst nach einer Berührung frei: beim ersten Tippen Audio entsperren */
document.addEventListener('pointerdown', () => { try { if (actx && actx.state === 'suspended') actx.resume(); } catch (e) { /* egal */ } }, { passive: true });

const Kue = {
  timer: null,
  mount(root) {
    const c = Store.cfg();
    root.innerHTML = `<div class="ktop"><button class="btn" data-act="qnew">+ Bestellung erfassen</button><button class="switch" id="spause" data-act="pause" aria-pressed="false">Online-Annahme pausieren</button></div>
    <div class="tiles" id="tiles"></div>
    <div class="load"><h3>Auslastung heute <span class="hint">Balken = Anteil des Limits je 15-Minuten-Fenster</span></h3><div class="bars" id="bars"></div></div>
    <div class="board" id="board"></div>
    <div class="tools">
      <details><summary>Einstellungen</summary><div class="in">
        <div class="field"><label for="c-cap">Bestellungen je 15 Min.</label><input id="c-cap" type="number" min="1" max="60" value="${c.cap}" data-cfg="cap"></div>
        <div class="field"><label for="c-oven">Ofen-Positionen je 15 Min.</label><input id="c-oven" type="number" min="1" max="80" value="${c.oven}" data-cfg="oven"></div>
        <div class="field"><label for="c-lead">Erster Zeitvorschlag (Minuten ab jetzt)</label><input id="c-lead" type="number" min="0" max="120" value="${c.lead}" data-cfg="lead"></div>
        <p class="hint" style="max-width:36em">Ofen-Positionen zählen Pizza, überbackene Nudeln und weitere Holzofen-Gerichte. Ist ein Fenster voll, können Gäste es nicht mehr wählen.</p></div></details>
      <details><summary>Team-PIN ändern</summary><div class="in">
        <div class="field"><label for="c-pin">Neue PIN (4 bis 8 Ziffern)</label><input id="c-pin" type="password" inputmode="numeric" autocomplete="new-password" maxlength="8"></div>
        <div class="field"><label for="c-pin2">Neue PIN wiederholen</label><input id="c-pin2" type="password" inputmode="numeric" autocomplete="new-password" maxlength="8"></div>
        <button class="btn" id="pinsave" data-act="savepin">PIN speichern</button>
        <p class="pinmsg" id="pinmsg" role="status"></p></div></details>
      <details><summary>Demo-Daten</summary><div class="in">
        <button class="btn ghost small" data-act="demo" data-n="40" data-s="rest">+40 Bestellungen (Rest des Tages)</button>
        <button class="btn ghost small" data-act="demo" data-n="150" data-s="all">Ganzen Tag mit 150 Bestellungen füllen</button>
        <button class="btn ghost small" data-act="democlear">Demo-Bestellungen entfernen</button></div></details>
    </div><div style="height:40px"></div>`;
    this.update();
    this.timer = setInterval(() => this.update(), 30000);
  },
  unmount() { clearInterval(this.timer); QE.close(); },
  card(o, i, list) {
    const late = ['neu', 'ofen'].includes(o.status) && o.date === ymd(new Date()) && o.slot && toMin(o.slot) < nowMin() - 5;
    const next = { neu: ['In Zubereitung', 'ofen'], ofen: ['Fertig', 'bereit'], bereit: ['Übergeben', 'abgeholt'] }[o.status];
    const mv = ['neu', 'ofen'].includes(o.status) && list && list.length > 1 ? `<span class="mv"><button data-act="mv" data-id="${o.id}" data-d="-1" aria-label="Nach vorne" ${i === 0 ? 'disabled' : ''}>▲</button><button data-act="mv" data-id="${o.id}" data-d="1" aria-label="Nach hinten" ${i === list.length - 1 ? 'disabled' : ''}>▼</button></span>` : '';
    return `<article class="oc s-${o.status} ${late ? 'late' : ''}"><div class="h"><span class="t">${o.slot || 'Zeit?'}</span><span class="c num">${codeOf(o)}${late ? '<span class="tag late">überfällig</span>' : ''}${o.demo ? '<span class="tag">Demo</span>' : ''}</span>${mv}</div>
    <div class="chl"><span class="chb ch-${chOf(o)}">${CH_ICON[chOf(o)]}${CH[chOf(o)]}</span>${o.rank != null ? '<span class="hint">verschoben</span>' : ''}</div>
    <div class="nm">${esc(o.name)} <span class="hint">${o.oven ? o.oven + ' Ofen' : ''}</span></div>
    <ul>${o.items.map(i => `<li><b>${i.q}×</b> ${esc(i.n)}${i.v ? ' ' + esc(short(i.v)) : ''}${i.o && i.o.length ? `<span class="o"> · ${esc(i.o.join(', '))}</span>` : ''}</li>`).join('')}</ul>
    ${o.note ? `<div class="note">${esc(o.note)}</div>` : ''}
    ${!o.slot && ['neu', 'ofen', 'bereit'].includes(o.status) ? this.timePick(o) : (o.slot && ['neu', 'ofen', 'bereit'].includes(o.status) ? `<button class="tchange" data-act="cleartime" data-id="${o.id}">Abholzeit ändern</button>` : '')}
    <div class="act"><button class="btn small ${o.status === 'bereit' ? 'ok' : ''}" data-act="adv" data-id="${o.id}" data-to="${next[1]}">${next[0]}</button><button class="stor" data-act="stor" data-id="${o.id}">Storno</button></div></article>`;
  },
  timePick(o) {
    const nm = nowMin(), L = loadMap(ymd(new Date()));
    const ld = Store.cfg().lead || 20, opts = [ld, ld + 5, ld + 10, ld + 20, ld + 35].map(d => Math.ceil((nm + d) / 5) * 5).filter(m => m < 1440);
    return `<div class="tpick"><div class="tpl">Abholzeit festlegen</div><div class="tbtns">${opts.map(m => { const t = hm(m), l = L[slotKey(t)] || { n: 0, oven: 0 }, full = !fits(l, o.oven || 0); return `<button class="tbtn ${full ? 'full' : ''}" data-act="settime" data-id="${o.id}" data-t="${t}"${full ? ' title="Zeitfenster ist schon voll"' : ''}>${t}</button>`; }).join('')}<input class="tin" type="time" step="300" aria-label="Andere Abholzeit" data-settime="${o.id}"></div></div>`;
  },
  doneCard(o) {
    return `<article class="oc s-abgeholt"><div class="h"><span class="t">${o.slot || 'Zeit?'}</span><span class="c num">${codeOf(o)}${o.demo ? '<span class="tag">Demo</span>' : ''}</span></div>
    <div class="nm">${esc(o.name)} <span class="hint num">${eur(o.total)}</span></div>
    <div class="hint">${o.done ? 'Abgeholt um ' + fmtTime(o.done) + ' Uhr' : 'Abgeholt'} · ${o.items.reduce((n, i) => n + i.q, 0)} Artikel</div>
    <div class="act" style="margin-top:8px"><button class="stor" data-act="undo" data-id="${o.id}">Rückgängig</button></div></article>`;
  },
  update() {
    if (!$('#board')) return;
    const c = Store.cfg(), today = ymd(new Date()), nm = nowMin();
    const all = Store.orders(), td = all.filter(o => o.date === today && o.status !== 'storniert'), later = all.filter(o => o.date > today && o.status !== 'storniert').length;
    const by = s => td.filter(o => o.status === s).sort(qSort);
    const neu = by('neu'), ofen = by('ofen'), bereit = by('bereit'), done = by('abgeholt');
    const late = neu.concat(ofen).filter(o => o.slot && toMin(o.slot) < nm - 5).length;
    const rev = td.reduce((s, o) => s + o.total, 0);
    const sp = $('#spause'); sp.setAttribute('aria-pressed', c.paused); sp.textContent = c.paused ? 'Online pausiert, tippen zum Öffnen' : 'Online-Annahme pausieren';
    $('#tiles').innerHTML = `
      <div class="tile"><small>Bestellungen heute</small><b>${td.length}</b><div class="sub">${Object.keys(CH).map(k => [CH[k], td.filter(o => chOf(o) === k).length]).filter(x => x[1]).map(x => x[0] + ' ' + x[1]).join(' · ') || 'noch keine'}${later ? ' · ' + later + ' Vorbestellungen' : ''}</div><div class="meter"><i style="width:${Math.min(100, td.length / 150 * 100)}%"></i></div></div>
      <div class="tile"><small>In Arbeit</small><b>${neu.length + ofen.length}</b><div class="sub">${late ? `<span style="color:var(--red)">${late} überfällig</span>` : 'alle im Plan'}</div></div>
      <div class="tile"><small>Bereit</small><b>${bereit.length}</b><div class="sub">warten auf Abholung</div></div>
      <div class="tile"><small>Abgeholt</small><b>${done.length}</b><div class="sub">heute übergeben</div></div>
      <div class="tile"><small>Umsatz heute</small><b>${eur(rev)}</b><div class="sub">Zahlung bei Abholung</div></div>`;
    const L = loadMap(today);
    $('#bars').innerHTML = slotsFor(new Date()).map(m => {
      const l = L[hm(m)] || { n: 0, oven: 0 }, ratio = Math.max(l.n / c.cap, l.oven / c.oven), cls = ratio >= 1 ? 'f' : ratio >= .7 ? 'w' : '';
      return `<div class="bar ${cls} ${m + 15 <= nm ? 'past' : ''} ${nm >= m && nm < m + 15 ? 'now' : ''}" title="${hm(m)}: ${l.n} Bestellungen, ${l.oven} Ofen-Positionen"><i style="height:${Math.max(2, Math.min(100, ratio * 100))}%"></i>${m % 60 === 0 ? `<span>${hm(m)}</span>` : ''}</div>`;
    }).join('');
    const col = (t, list, hint) => `<section class="col"><h3>${t}<span class="badge num">${list.length}</span></h3><div class="list">${list.length ? list.map((o, i) => this.card(o, i, list)).join('') : `<p class="hint" style="padding:8px 6px">${hint}</p>`}</div></section>`;
    const doneSorted = done.slice().sort((a, b) => (b.done || 0) - (a.done || 0));
    const dcol = `<section class="col col-done"><h3>Abgeholt<span class="badge num">${doneSorted.length}</span></h3><div class="list">${doneSorted.length ? doneSorted.map(o => this.doneCard(o)).join('') : '<p class="hint" style="padding:8px 6px">Heute noch nichts abgeholt.</p>'}</div></section>`;
    $('#board').innerHTML = col('Neu', neu, 'Keine neuen Bestellungen.') + col('In Zubereitung', ofen, 'Nichts im Ofen.') + col('Bereit', bereit, 'Nichts wartet auf Abholung.') + dcol;
  }
};

/* ============ Bestellung erfassen: Theke, Telefon, Tisch, Lieferando ============ */
const QE = {
  on: false, st: null,
  fresh() { return { ch: 'theke', ref: '', phone: '', note: '', q: '', lines: [], t: 'sofort' }; },
  open() {
    this.st = this.fresh(); this.on = true;
    let el = $('#qe'); if (!el) { el = document.createElement('div'); el.id = 'qe'; document.body.appendChild(el); }
    this.render();
  },
  close() { this.on = false; const el = $('#qe'); if (el) el.remove(); },
  refLabel() { return { theke: 'Name (optional)', telefon: 'Name (optional)', tisch: 'Tisch-Nr.', lieferando: 'Lieferando-Bestellnr. (optional)' }[this.st.ch]; },
  render() {
    const st = this.st;
    $('#qe').innerHTML = `<div class="qe-scrim" data-act="qclose"></div><div class="qe" role="dialog" aria-modal="true" aria-label="Bestellung erfassen">
      <div class="qe-h"><h2>Bestellung erfassen</h2><button class="x" data-act="qclose" aria-label="Schließen">×</button></div>
      <div class="qe-b">
        <div class="seg" role="group" aria-label="Kanal">${['theke', 'telefon', 'tisch', 'lieferando'].map(k => `<button data-act="qch" data-k="${k}" aria-pressed="${st.ch === k}">${CH[k]}</button>`).join('')}</div>
        <div class="qe-row"><div class="field"><label for="qe-ref">${this.refLabel()}</label><input id="qe-ref" data-qe="ref" maxlength="40" value="${esc(st.ref)}" ${st.ch === 'tisch' ? 'inputmode="numeric"' : ''}></div>
        ${st.ch === 'telefon' ? `<div class="field"><label for="qe-ph">Telefon (optional)</label><input id="qe-ph" data-qe="phone" type="tel" maxlength="30" value="${esc(st.phone)}"></div>` : ''}</div>
        <div class="field"><label for="qe-q">Gericht suchen: Nummer oder Name</label><input id="qe-q" data-qe="q" autocomplete="off" placeholder="z. B. 33 oder Margherita" value="${esc(st.q)}"></div>
        <div id="qe-hits" class="qe-hits"></div>
        <div id="qe-lines"></div>
        <div class="field"><label for="qe-note">Anmerkung (optional)</label><input id="qe-note" data-qe="note" maxlength="300" value="${esc(st.note)}"></div>
        <div class="tpl">Abholzeit</div><div class="tbtns" id="qe-times"></div>
      </div>
      <div class="qe-f"><div><small>Gesamt</small><b class="num" id="qe-sum"></b></div><button class="btn" data-act="qsave">Bestellung anlegen</button></div></div>`;
    this.hits(); this.lines();
    setTimeout(() => { const q = $('#qe-q'); if (q) q.focus(); }, 30);
  },
  hits() {
    const box = $('#qe-hits'); if (!box) return;
    const q = this.st.q.trim().toLowerCase();
    if (!q) { box.innerHTML = ''; return; }
    const num = /^\d+$/.test(q);
    const hits = MENU.filter(i => (num ? i.nr === q || i.nr.startsWith(q) : (i.nr + ' ' + i.name).toLowerCase().includes(q))).sort((a, b) => (b.nr === q) - (a.nr === q)).slice(0, 8);
    box.innerHTML = hits.length ? hits.map(i => `<div class="qh"><span class="qn">${i.nr ? `<b class="num">${i.nr}</b> ` : ''}${esc(i.name)}</span><span class="qs">${i.sizes.map((sz, vi) => `<button class="tbtn" data-act="qadd" data-id="${i.id}" data-vi="${vi}">${sz ? esc(short(sz)) + ' ' : ''}${eur(i.prices[vi])}</button>`).join('')}</span></div>`).join('') : '<p class="hint">Nichts gefunden.</p>';
  },
  add(id, vi) {
    const l = this.st.lines.find(x => x.id === id && x.vi === vi);
    if (l) l.q++; else this.st.lines.push({ id, vi, q: 1 });
    this.st.q = ''; const q = $('#qe-q'); if (q) { q.value = ''; q.focus(); }
    this.hits(); this.lines();
  },
  sum() { return Math.round(this.st.lines.reduce((s, l) => s + BYID[l.id].prices[l.vi] * l.q, 0) * 100) / 100; },
  slot() { return this.st.t === 'sofort' ? hm(Math.min(1435, Math.ceil(nowMin() / 5) * 5)) : this.st.t; },
  lines() {
    const st = this.st, box = $('#qe-lines'); if (!box) return;
    box.innerHTML = st.lines.length ? `<ul class="qe-l">${st.lines.map((l, i) => { const it = BYID[l.id]; return `<li><span>${it.nr ? it.nr + '. ' : ''}${esc(it.name)}${it.sizes[l.vi] ? ' ' + esc(short(it.sizes[l.vi])) : ''}</span><span class="qty"><button data-act="qinc" data-i="${i}" data-d="-1" aria-label="Weniger">−</button><span class="num">${l.q}</span><button data-act="qinc" data-i="${i}" data-d="1" aria-label="Mehr">+</button></span><span class="num">${eur(it.prices[l.vi] * l.q)}</span></li>`; }).join('')}</ul>` : '<p class="hint">Noch keine Gerichte. Nummer eintippen und Enter, oder Größe antippen.</p>';
    const nm = nowMin(), L = loadMap(ymd(new Date())), ld = Store.cfg().lead || 20;
    const opts = [10, 15, 20, ld, ld + 10, ld + 20].filter((v, k, a) => a.indexOf(v) === k).sort((a, b) => a - b).map(d => hm(Math.min(1435, Math.ceil((nm + d) / 5) * 5)));
    const ov = st.lines.reduce((s, l) => s + (BYID[l.id].oven ? l.q : 0), 0);
    $('#qe-times').innerHTML = `<button class="tbtn" data-act="qt" data-t="sofort" aria-pressed="${st.t === 'sofort'}">Sofort</button>` + Array.from(new Set(opts)).map(t => { const l = L[slotKey(t)] || { n: 0, oven: 0 }; return `<button class="tbtn ${fits(l, ov) ? '' : 'full'}" data-act="qt" data-t="${t}" aria-pressed="${st.t === t}">${t}</button>`; }).join('') + `<input class="tin" type="time" step="300" aria-label="Andere Abholzeit" data-qtime="1" value="${/^\d{2}:\d{2}$/.test(st.t) && !opts.includes(st.t) ? st.t : ''}">`;
    $('#qe-sum').textContent = eur(this.sum());
  },
  save() {
    const st = this.st;
    if (!st.lines.length) { toast('Bitte mindestens ein Gericht hinzufügen.'); return; }
    if (st.ch === 'tisch' && !st.ref.trim()) { toast('Bitte die Tisch-Nr. eintragen.'); const r = $('#qe-ref'); if (r) r.focus(); return; }
    const ref = st.ref.trim().slice(0, 40), today = ymd(new Date());
    const name = st.ch === 'tisch' ? 'Tisch ' + ref : st.ch === 'lieferando' ? 'Lieferando' + (ref ? ' ' + ref : '') : (ref || CH[st.ch] + '-Gast');
    const items = st.lines.map(l => { const it = BYID[l.id]; return { nr: it.nr, n: it.name, v: it.sizes[l.vi] || '', o: [], q: l.q, p: it.prices[l.vi], ov: it.oven ? 1 : 0 }; });
    const o = { ...newIds(today), date: today, slot: this.slot(), name, ref, phone: st.phone.trim().slice(0, 30), note: st.note.trim().slice(0, 300), items, total: this.sum(), oven: items.reduce((s, i) => s + i.ov * i.q, 0), status: 'neu', created: Date.now(), ch: st.ch };
    const btn = $('[data-act=qsave]'); if (btn) { btn.disabled = true; btn.textContent = 'Wird gespeichert …'; }
    Promise.resolve(Store.put(o)).then(() => {
      toast(st.ch === 'telefon' ? `Bestellung ${o.code} angelegt. Code dem Anrufer nennen: ${o.code}` : `Bestellung ${o.code} angelegt · ${o.slot} Uhr`, st.ch === 'telefon' ? 6000 : 2500);
      this.close();
    }).catch(e => {
      console.error(e); if (Store.dropLocal) Store.dropLocal(o.id);
      toast('Konnte nicht gespeichert werden. Bitte erneut versuchen.');
      if (btn) { btn.disabled = false; btn.textContent = 'Bestellung anlegen'; }
    });
  }
};

const Team = {
  tab: 'ausgabe', inner: null,
  mount(root, tab, orderId) {
    this.tab = tab;
    root.innerHTML = `<div class="tbar"><a class="brand" href="#" data-act="home"><b>Rom<i>a</i></b><small>Team</small></a>
      <div class="tabs" role="group" aria-label="Bereich"><button data-act="tab" data-t="ausgabe" aria-pressed="${tab === 'ausgabe'}">Ausgabe</button><button data-act="tab" data-t="kueche" aria-pressed="${tab === 'kueche'}">Küche</button></div>
      <span class="grow"></span><button class="switch" id="ssound" data-act="sound" aria-pressed="${soundOn()}">${soundOn() ? 'Ton an' : 'Ton aus'}</button><span class="pill" id="tmode"><i></i><span></span></span><button class="btn ghost small" data-act="logout">Abmelden</button></div><div id="tview"></div>`;
    this.inner = tab === 'kueche' ? Kue : Aus;
    if (orderId) Aus.res = { kind: 'order', id: orderId };
    this.inner.mount($('#tview'));
    this.update();
  },
  unmount() { if (this.inner) this.inner.unmount(); },
  update() {
    const p = $('#tmode'); if (p) { const sh = Store.mode() === 'geteilt'; p.classList.toggle('on', sh); p.lastElementChild.textContent = sh ? 'Live, alle Geräte' : 'Nur dieser Browser'; }
    if (this.inner) this.inner.update();
  }
};

/* ============ Aktionen ============ */
const ACT = {
  home(b, e) { if (e) e.preventDefault(); if (location.hash && location.hash !== '#') location.hash = ''; else window.scrollTo({ top: 0, behavior: 'smooth' }); },
  scroll(b) { const el = document.getElementById(b.dataset.to); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  cat(b) { ui.cat = b.dataset.id; ui.q = ''; const q = $('#q'); if (q) q.value = ''; renderCats(); renderMenu(); },
  add(b) {
    const it = BYID[b.dataset.id], vi = +b.dataset.vi;
    if (it.opts.length) { ui.sheet = { id: it.id, vi, o: new Set(), q: 1 }; renderSheet(); return; }
    addLine(it.id, vi, [], 1); Guest.update(); toast(`${it.name} hinzugefügt`);
  },
  pickitem(b) {
    const it = BYID[b.dataset.id];
    if (it.opts.length || it.prices.length > 1) { ui.sheet = { id: it.id, vi: 0, o: new Set(), q: 1 }; renderSheet(); return; }
    addLine(it.id, 0, [], 1); Guest.update(); toast(`${it.name} hinzugefügt`);
  },
  sv(b) { ui.sheet.vi = +b.dataset.i; renderSheet(); },
  so(b) {
    const s = ui.sheet, g = BYID[s.id].opts[+b.dataset.g], lab = g.c[+b.dataset.c][0], had = s.o.has(lab);
    if (g.multi) { if (had) s.o.delete(lab); else s.o.add(lab); }
    else { g.c.forEach(([l]) => s.o.delete(l)); if (!had || g.req) s.o.add(lab); }
    renderSheet();
  },
  sq(b) { ui.sheet.q = Math.max(1, Math.min(20, ui.sheet.q + +b.dataset.d)); renderSheet(); },
  sadd() { const s = ui.sheet; if (!sheetValid(s)) return; addLine(s.id, s.vi, Array.from(s.o), s.q); toast(`${BYID[s.id].name} hinzugefügt`); ui.sheet = null; renderSheet(); Guest.update(); },
  sclose() { ui.sheet = null; renderSheet(); },
  legend() { ui.sheet = { type: 'legend' }; renderSheet(); },
  cart() { openDrawer('cart'); },
  dclose() { closeDrawer(); Guest.update(); },
  myorder(b) { if (b.dataset.id) location.hash = 'bestellung-' + b.dataset.id; },
  qty(b) { const l = cart[+b.dataset.i]; l.q += +b.dataset.d; if (l.q < 1) cart.splice(+b.dataset.i, 1); saveCart(); renderDrawer(); Guest.update(); },
  rm(b) { cart.splice(+b.dataset.i, 1); saveCart(); renderDrawer(); Guest.update(); },
  next() { ui.day = null; ui.step = 'slot'; renderDrawer(); },
  back() { ui.step = 'cart'; renderDrawer(); },
  day(b) { ui.day = b.dataset.d; ui.slot = null; renderDays(); renderSlots(); },
  slot(b) { ui.slot = b.dataset.t; renderSlots(); $('#ferr').textContent = ''; },
  submit() { submitOrder(); },
  otpsend() { sendOtp(); },
  /* Team */
  tab(b) { location.hash = b.dataset.t; },
  logout() { lsSet('roma.staff.v1', false); location.hash = ''; },
  settime(b) { Store.patch(b.dataset.id, { slot: b.dataset.t, rank: null }); toast('Abholzeit ' + b.dataset.t + ' Uhr festgelegt'); },
  cleartime(b) { Store.patch(b.dataset.id, { slot: null }); },
  mv(b) {
    const o = Store.get(b.dataset.id); if (!o) return;
    const list = Store.orders().filter(x => x.date === o.date && x.status === o.status).sort(qSort);
    const i = list.findIndex(x => x.id === o.id), d = +b.dataset.d, j = i + d;
    if (i < 0 || j < 0 || j >= list.length) return;
    const other = list[j]; let ka = qKey(other); const kb = qKey(o);
    if (ka === kb) ka += d > 0 ? 0.01 : -0.01;
    Store.patch(o.id, { rank: ka }); Store.patch(other.id, { rank: kb });
  },
  qnew() { QE.open(); },
  qclose() { QE.close(); },
  qch(b) { QE.st.ch = b.dataset.k; QE.render(); },
  qadd(b) { QE.add(b.dataset.id, +b.dataset.vi); },
  qinc(b) { const l = QE.st.lines[+b.dataset.i]; if (!l) return; l.q += +b.dataset.d; if (l.q <= 0) QE.st.lines.splice(+b.dataset.i, 1); QE.lines(); },
  qt(b) { QE.st.t = b.dataset.t; QE.lines(); },
  qsave() { QE.save(); },
  undo(b) {
    if (b.dataset.armed) { Store.patch(b.dataset.id, { status: 'bereit', done: null }); return; }
    b.dataset.armed = '1'; b.textContent = 'Zurück zu „Bereit“?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Rückgängig'; } }, 3000);
  },
  adv(b) { const to = b.dataset.to; Store.patch(b.dataset.id, to === 'abgeholt' ? { status: to, done: Date.now() } : { status: to }); },
  stor(b) {
    if (b.dataset.armed) { Store.patch(b.dataset.id, { status: 'storniert' }); return; }
    b.dataset.armed = '1'; b.textContent = 'Sicher?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Storno'; } }, 3000);
  },
  pause() { Store.setCfg({ paused: !Store.cfg().paused }).catch(e => console.error(e)); },
  async savepin(b) {
    const a = $('#c-pin'), r = $('#c-pin2'), msg = $('#pinmsg');
    const say = (t, ok) => { msg.textContent = t; msg.className = 'pinmsg ' + (ok ? 'ok' : 'bad'); };
    const v = a.value.trim(), v2 = r.value.trim();
    if (!/^\d{4,8}$/.test(v)) { say('Die PIN muss aus 4 bis 8 Ziffern bestehen.', false); a.focus(); return; }
    if (v !== v2) { say('Die beiden Eingaben stimmen nicht überein.', false); r.value = ''; r.focus(); return; }
    if (await pinOk(v)) { say('Das ist bereits die aktuelle PIN.', false); return; }
    b.disabled = true; b.textContent = 'Wird gespeichert …';
    try {
      await Store.setCfg({ pinHash: await sha256(v) });
      a.value = ''; r.value = '';
      say(Store.mode() === 'geteilt' ? 'PIN gespeichert. Ab sofort gilt die neue PIN auf allen Geräten.' : 'PIN gespeichert (nur in diesem Browser).', true);
    } catch (e) {
      console.error(e); say('Speichern fehlgeschlagen. Bitte Internetverbindung prüfen und erneut versuchen.', false);
    } finally { b.disabled = false; b.textContent = 'PIN speichern'; }
  },
  sound(b) { const on = !soundOn(); lsSet('roma.sound.v1', on); b.setAttribute('aria-pressed', on); b.textContent = on ? 'Ton an' : 'Ton aus'; if (on) beep(); },
  demo(b) { const list = demoOrders(+b.dataset.n, b.dataset.s); Store.putMany(list); b.textContent = list.length + ' erzeugt'; },
  democlear() { Store.dropMany(Store.orders().filter(o => o.demo).map(o => o.id)); },
  camopen() { Aus.startCam(); },
  camclose() { Aus.stopCam(); },
  pickorder(b) { Aus.res = { kind: 'order', id: b.dataset.id }; Aus.update(); },
  handover(b) {
    Store.patch(b.dataset.id, { status: 'abgeholt', done: Date.now() });
    Aus.res = null; const inp = $('#scan'); inp.value = ''; Aus.update(); inp.focus();
    $('#res').innerHTML = `<div class="banner ok flash">Übergeben. Nächste Bestellung bitte.</div>`;
    if (/^#bestellung-/.test(location.hash)) history.replaceState(null, '', '#ausgabe');
  }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b && ACT[b.dataset.act]) { ACT[b.dataset.act](b, e); return; }
  if (e.target.id === 'scrim') { if (ui.sheet) ACT.sclose(); else if (ui.drawer) ACT.dclose(); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.qe) { QE.st[t.dataset.qe] = t.value; if (t.dataset.qe === 'q') QE.hits(); }
  if (t.dataset.f) { ui.form[t.dataset.f] = t.value; if (t.dataset.f === 'phone') renderOtp(); }
  if (t.id === 'f-code') { t.value = digits(t.value).slice(0, 6); if (t.value.length === 6) verifyOtp(t.value); }
  else if (t.id === 'q') { ui.q = t.value; renderCats(); renderMenu(); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.settime && /^\d{2}:\d{2}$/.test(t.value)) { Store.patch(t.dataset.settime, { slot: t.value, rank: null }); toast('Abholzeit ' + t.value + ' Uhr festgelegt'); }
  if (t.dataset.qtime && /^\d{2}:\d{2}$/.test(t.value)) { QE.st.t = t.value; QE.lines(); }
  if (t.dataset.chk) { if (t.checked) checked.add(t.dataset.chk); else checked.delete(t.dataset.chk); }
  if (t.dataset.cfg) { const v = Math.max(+t.min || 0, Math.min(+t.max || 999, Math.round(+t.value) || 0)); t.value = v; Store.setCfg({ [t.dataset.cfg]: v }); }
});
document.addEventListener('keydown', e => {
  if (e.target.id === 'qe-q' && e.key === 'Enter') { e.preventDefault(); const b = $('#qe-hits [data-act=qadd]'); if (b) b.click(); return; }
  if (e.key === 'Escape' && QE.on) { QE.close(); return; }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (Aus.stream) Aus.stopCam(); else if (ui.sheet) ACT.sclose(); else if (ui.drawer) ACT.dclose(); } });

/* ============ Automatische Aktualisierung ============ */
/* GitHub Pages speichert Dateien bis zu 10 Minuten zwischen. Die Seite fragt deshalb version.json ab
   und lädt sich selbst neu, sobald eine neuere Version online ist (nicht mitten in einer Eingabe). */
const APP_VERSION = '20261219i';
async function checkVersion() {
  try {
    const r = await fetch('version.json?nc=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const { v } = await r.json();
    const busy = ui.drawer || ui.sheet || (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) || (Aus && Aus.stream);
    if (v && v !== APP_VERSION && !busy) location.replace(location.pathname + '?v=' + v + location.hash);
  } catch (e) { /* offline: später erneut */ }
}
setInterval(checkVersion, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });
setTimeout(checkVersion, 3000);

/* ============ Routing ============ */
let current = null;
function route() {
  const h = location.hash.replace('#', '');
  if (current && current.unmount) current.unmount();
  ui.sheet = null; renderSheet(); closeDrawer();
  const root = $('#view'), code = (h.match(/^bestellung-(\d{8}-\d{4})$/) || [])[1];
  if (code) {
    // Die Bestellseite ist immer die Kundenansicht, auch auf Geräten, die im Team angemeldet sind
    current = OrderPage; OrderPage.mount(root, code);
  } else if (h === 'team' || h === 'ausgabe' || h === 'kueche') {
    if (isStaff()) { current = Team; Team.mount(root, h === 'kueche' ? 'kueche' : 'ausgabe'); }
    else { current = Pin; Pin.mount(root); }
  } else { current = Guest; Guest.mount(root); }
  window.scrollTo(0, 0);
}
/* Neue Bestellungen melden (Glocke + Hinweis), egal in welcher Ansicht, solange das Gerät im Team angemeldet ist */
const soundOn = () => lsGet('roma.sound.v1', false) === true;
const Notifier = {
  seen: null,
  check() {
    if (!isStaff() || !Store.ready()) { this.seen = null; return; }
    const today = ymd(new Date());
    const ids = new Set(Store.orders().filter(o => o.status === 'neu' && o.date >= today).map(o => o.id));
    if (this.seen) {
      const fresh = Array.from(ids).filter(id => !this.seen.has(id));
      if (fresh.length) {
        if (soundOn()) beep();
        const o = Store.get(fresh[0]);
        toast(fresh.length > 1 ? `${fresh.length} neue Bestellungen` : `Neue Bestellung ${codeOf(o)} · ${CH[chOf(o)]}${o.slot ? ' · ' + o.slot + ' Uhr' : ' · Abholzeit festlegen'}`);
      }
    }
    this.seen = ids;
  }
};
Store.subscribe(() => { Notifier.check(); if (current && current.update) current.update(); });
window.addEventListener('hashchange', route);
route();
Store.init();
