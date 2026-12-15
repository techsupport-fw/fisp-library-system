// ฟังก์ชันกลาง — ทุกหน้าเรียกใช้ชุดเดียวกัน (เมนูข้าง, วันที่, เกินกำหนด, นับเล่มที่ยืมอยู่)

const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  members: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  books: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  borrow: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  lost: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  tracking: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  reports: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
  settings: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>'
};

// ready:true เมื่อสร้างหน้านั้นเสร็จแล้ว (เปลี่ยนเป็น true ทีละหน้าในแต่ละขั้น)
const NAV = [
  { key: 'dashboard', label: 'Dashboard',            href: 'dashboard.html', ready: true  },
  { key: 'members',   label: 'Members',                href: 'members.html',   ready: true },
  { key: 'books',     label: 'Books',        href: 'books.html',     ready: true },
  { key: 'borrow',    label: 'Borrow & Return',               href: 'borrow.html',    ready: true },
  { key: 'tracking',  label: 'Book Tracking',         href: 'tracking.html',  ready: true },
  { key: 'lost',      label: 'Lost Books',            href: 'lost.html',      ready: true },
  { key: 'calendar',  label: 'Library Calendar',        href: 'calendar.html',  ready: true },
  { key: 'reports',   label: 'Reports & Statistics',        href: 'reports.html',   ready: true },
  { key: 'settings',  label: 'Settings',           href: 'settings.html',  ready: true, adminOnly: true }
];

const ROLE_LABEL = { admin: 'Administrator', librarian: 'Librarian' };

// ป้องกัน HTML แทรกจากชื่อหนังสือ/ชื่อสมาชิก
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- วันที่ ----------
const toDate = (v) => (v && v.toDate ? v.toDate() : v ? new Date(v) : null);
const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
function fmtDate(v) {
  const d = toDate(v);
  return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
}

// ---------- กติกาที่ใช้ร่วมกัน ----------
// เกินกำหนด = ยังไม่คืน และวันครบกำหนดผ่านมาแล้ว (ครบกำหนดวันนี้ยังไม่ถือว่าเกิน)
function isOverdue(tx, now = new Date()) {
  const due = toDate(tx.dueDate);
  return tx.status === 'open' && !!due && startOfDay(due) < startOfDay(now);
}
function daysOverdue(tx, now = new Date()) {
  if (!isOverdue(tx, now)) return 0;
  return Math.round((startOfDay(now) - startOfDay(toDate(tx.dueDate))) / 86400000);
}
// จำนวนเล่มที่สมาชิกยืมอยู่ — นับจาก transactions เสมอ ไม่เก็บซ้ำ
async function countOpenByMember(memberId) {
  const snap = await db.collection('transactions')
    .where('memberId', '==', memberId).where('status', '==', 'open').get();
  return snap.size;
}

// ---------- โครงหน้า (เมนูข้าง + แถบบน) ----------
function renderLayout(activeKey, title) {
  const staff = window.currentStaff;
  const items = NAV.filter((n) => !(n.adminOnly && staff.role !== 'admin')).map((n) => {
    const icon = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n.key]}</svg>`;
    if (!n.ready) return `<span class="nav-item disabled" title="Under development">${icon}<span>${n.label}</span><small>Coming soon</small></span>`;
    return `<a class="nav-item${n.key === activeKey ? ' active' : ''}" href="${n.href}">${icon}<span>${n.label}</span></a>`;
  }).join('');

  document.getElementById('sidebar').innerHTML = `
    <div class="brand"><img src="logo.svg" alt="Finnway Library"></div>
    <nav>${items}</nav>
    <div class="side-foot">
      <div class="who"><strong>${esc(staff.name)}</strong><small>${ROLE_LABEL[staff.role]}</small></div>
      <button class="btn-ghost" id="logoutBtn" type="button">Log out</button>
    </div>`;
  document.getElementById('topbar').innerHTML = `
    <button class="menu-toggle" id="menuToggle" type="button" aria-label="Open menu">☰</button>
    <h1>${esc(title)}</h1>
    <span class="today">${new Date().toLocaleDateString('en-GB', { dateStyle: 'long' })}</span>`;
  document.getElementById('logoutBtn').onclick = logout;
  document.getElementById('menuToggle').onclick = () => document.body.classList.toggle('nav-open');
}

// ---------- แจ้งเตือน ----------
function toast(msg, type = 'info') {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'toast ' + (type === 'info' ? 'ok' : type);
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}

// ---------- ค่าตั้งต้นและตัวช่วยที่ใช้ร่วมกัน ----------
const DEFAULT_SETTINGS = { maxBooks: 3, loanDays: 7, openTime: '08:30', closeTime: '16:30' };
async function getSettings() {
  try {
    const s = await db.collection('settings').doc('library').get();
    return { ...DEFAULT_SETTINGS, ...(s.exists ? s.data() : {}) };
  } catch (e) { return { ...DEFAULT_SETTINGS }; }
}
const norm = (s) => String(s || '').trim().toUpperCase();
const ts = () => firebase.firestore.FieldValue.serverTimestamp();

// ---------- แคชรายการ books / members ในเครื่อง (ลดการอ่าน Firestore) ----------
// โหลดทั้งคอลเลกชัน "ครั้งเดียว" แล้วครั้งต่อไปดึงเฉพาะเอกสารที่ถูกแก้ไขใหม่ (ดูจากฟิลด์ updatedAt)
// สำคัญ: ทุกที่ที่เขียน books / members ต้องใส่ updatedAt: ts() ด้วย ไม่เช่นนั้นเครื่องอื่นจะไม่เห็นการเปลี่ยนแปลงจนกว่าจะโหลดเต็มรอบถัดไป (ทุก 24 ชม.)
const CACHE_PREFIX = 'fwlib:v1:', FULL_REFRESH_MS = 24 * 3600 * 1000;
const _mem = {};
const _isTs = (v) => !!v && typeof v === 'object' && typeof v.toMillis === 'function' && 'seconds' in v;
function _enc(v) {
  if (_isTs(v)) return { __ts: [v.seconds, v.nanoseconds] };
  if (Array.isArray(v)) return v.map(_enc);
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach((k) => { o[k] = _enc(v[k]); }); return o; }
  return v;
}
function _dec(v) {
  if (Array.isArray(v)) return v.map(_dec);
  if (v && typeof v === 'object') {
    if (Array.isArray(v.__ts)) return new firebase.firestore.Timestamp(v.__ts[0], v.__ts[1]);
    const o = {}; Object.keys(v).forEach((k) => { o[k] = _dec(v[k]); }); return o;
  }
  return v;
}
function _readCache(name) {
  if (_mem[name]) return _mem[name];
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + name);
    if (raw) { const c = JSON.parse(raw); if (c && c.docs) { c.docs = _dec(c.docs); return (_mem[name] = c); } }
  } catch (e) { /* ignore a corrupt cache: it will be reloaded in full */ }
  return null;
}
function _writeCache(name, c) {
  _mem[name] = c;
  try { localStorage.setItem(CACHE_PREFIX + name, JSON.stringify({ full: c.full, last: c.last, docs: _enc(c.docs) })); }
  catch (e) { /* storage full or blocked: keep the in-memory copy only */ }
}
// คืนรายการ [{id, ...data}] ของคอลเลกชัน (books หรือ members) โดยอ่านจาก Firestore เฉพาะรายการที่เปลี่ยน
async function syncedList(name) {
  let c = _readCache(name);
  const take = (d) => {
    const data = d.data(); c.docs[d.id] = data;
    if (_isTs(data.updatedAt)) c.last = Math.max(c.last, data.updatedAt.toMillis());
  };
  if (!c || !c.full || Date.now() - c.full > FULL_REFRESH_MS) {
    const snap = await db.collection(name).get();
    c = { full: Date.now(), last: 0, docs: {} };
    snap.docs.forEach(take);
  } else {
    const snap = await db.collection(name).where('updatedAt', '>=', firebase.firestore.Timestamp.fromMillis(c.last)).get();
    snap.docs.forEach(take);
  }
  _writeCache(name, c);
  return Object.keys(c.docs).map((id) => ({ id, ...c.docs[id] }));
}
// ลบเอกสารออกจากแคชหลังลบจริงใน Firestore (การลบตรวจจับจากเครื่องอื่นไม่ได้จนกว่าจะโหลดเต็มรอบถัดไป)
function dropFromCache(name, id) {
  const c = _readCache(name);
  if (c) { delete c.docs[id]; _writeCache(name, c); }
}
// ล้างแคชทั้งหมด (เรียกตอนออกจากระบบ เพื่อไม่ให้รายชื่อนักเรียนค้างในเครื่องที่ใช้ร่วมกัน)
function forgetAllCaches() {
  Object.keys(_mem).forEach((k) => delete _mem[k]);
  try { Object.keys(localStorage).filter((k) => k.indexOf('fwlib:') === 0).forEach((k) => localStorage.removeItem(k)); } catch (e) {}
}

// ---------- ปฏิทินห้องสมุด ----------
// เปิดจันทร์–ศุกร์ (ปิดเสาร์–อาทิตย์เสมอ) วันอื่นที่ปิดหรือมีกิจกรรมบันทึกใน calendarEvents
const dateKey = (d) => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const isWeekend = (d) => { const w = new Date(d).getDay(); return w === 0 || w === 6; };
async function loadCalendar(fromKey, toKey) {
  const s = await db.collection('calendarEvents').where('date', '>=', fromKey).where('date', '<=', toKey).get();
  return s.docs.map((d) => ({ id: d.id, ...d.data() }));
}
// วันครบกำหนด = วันนี้ + loanDays แล้วเลื่อนไปวันเปิดถัดไปถ้าตรงกับวันที่ห้องสมุดปิด
async function computeDueDate(loanDays) {
  const due = new Date(); due.setDate(due.getDate() + loanDays);
  let closed = new Set();
  try {
    const end = new Date(due); end.setDate(end.getDate() + 60);
    closed = new Set((await loadCalendar(dateKey(due), dateKey(end))).filter((e) => e.type === 'closed').map((e) => e.date));
  } catch (e) { console.error(e); }
  for (let i = 0; i < 60 && (isWeekend(due) || closed.has(dateKey(due))); i++) due.setDate(due.getDate() + 1);
  return due;
}

const plural = (n, w) => n + ' ' + w + (Number(n) === 1 ? '' : 's');
