// รายการยืมล่าสุด 500 รายการ ใช้นับผู้ยืมสูงสุด — เก็บแคชในเครื่อง 6 ชม. (เก็บเฉพาะชื่อ/รหัสผู้ยืม) เพื่อไม่ต้องอ่าน 500 รายการทุกครั้งที่เปิดหน้านี้
async function topBorrowerRows() {
  const KEY = 'fwlib:v1:top500';
  try { const c = JSON.parse(localStorage.getItem(KEY)); if (c && Date.now() - c.t < 6 * 3600 * 1000) return c.rows; } catch (e) {}
  const s = await db.collection('transactions').orderBy('borrowedAt', 'desc').limit(500).get();
  const rows = s.docs.map((d) => ({ memberId: d.data().memberId, memberName: d.data().memberName }));
  try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), rows })); } catch (e) {}
  return rows;
}

requireAuth(async () => {
  renderLayout('dashboard', 'Dashboard');
  const $ = (id) => document.getElementById(id);

  // สถานะห้องสมุดวันนี้ (จากปฏิทิน)
  (async () => {
    try {
      const S = await getSettings(), now = new Date(), k = dateKey(now);
      const ev = await loadCalendar(k, k);
      const closed = ev.find((e) => e.type === 'closed'), acts = ev.filter((e) => e.type === 'event');
      const el = $('todayStatus');
      if (isWeekend(now) || closed) {
        el.className = 'badge red';
        el.textContent = 'Library closed today' + (closed ? ' · ' + closed.title : ' (weekend)');
      } else {
        el.className = 'badge green';
        el.textContent = 'Library open today ' + S.openTime + '–' + S.closeTime;
      }
      if (acts.length) el.textContent += ' · Activity: ' + acts.map((a) => a.title).join(', ');
    } catch (e) { console.error(e); }
  })();

  try {
    // ข้อมูลทั้งหมดอ่านจากชุดเดียวกัน: books, members, transactions
    const [booksAll, membersAll, openSnap, lastSnap, topRows] = await Promise.all([
      syncedList('books'),
      syncedList('members'),
      db.collection('transactions').where('status', '==', 'open').get(),
      db.collection('transactions').orderBy('borrowedAt', 'desc').limit(10).get(),
      topBorrowerRows()
    ]);

    const books = booksAll.filter((b) => b.status !== 'inactive');
    const members = membersAll.filter((m) => m.status !== 'inactive');
    const open = openSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const recent = lastSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const overdue = open.filter((t) => isOverdue(t)).sort((a, b) => toDate(a.dueDate) - toDate(b.dueDate));

    $('statBooks').textContent = books.length;
    $('statMembers').textContent = members.length;
    $('statBorrowed').textContent = open.length;
    $('statOverdue').textContent = overdue.length;

    // ยืม–คืนล่าสุด
    const badge = (t) => t.status === 'returned' ? '<span class="badge green">Returned</span>'
      : t.status === 'lost' ? '<span class="badge red">Lost</span>'
      : isOverdue(t) ? '<span class="badge red">Overdue</span>' : '<span class="badge blue">On loan</span>';
    $('recentBody').innerHTML = recent.slice(0, 10).map((t) =>
      `<tr><td>${esc(t.bookTitle || t.bookId)}</td><td>${esc(t.memberName)}</td><td>${fmtDate(t.borrowedAt)}</td><td>${badge(t)}</td></tr>`
    ).join('') || '<tr><td colspan="4" class="empty">No borrow records yet. Start by adding books and members.</td></tr>';

    // เกินกำหนด
    $('overdueList').innerHTML = overdue.slice(0, 5).map((t) =>
      `<li><div><strong>${esc(t.bookTitle || t.bookId)}</strong><small>${esc(t.memberName)}</small></div><span class="badge red">${daysOverdue(t)} day${daysOverdue(t) === 1 ? '' : 's'} overdue</span></li>`
    ).join('') || '<li class="empty">No overdue books</li>';

    // ผู้ยืมสูงสุด 5 อันดับ (นับจากรายการล่าสุดไม่เกิน 500 รายการ ขั้น Reports จะนับตามช่วงวันที่)
    const count = {};
    topRows.forEach((t) => {
      const c = count[t.memberId] || (count[t.memberId] = { name: t.memberName, n: 0 });
      c.n++;
    });
    const top = Object.values(count).sort((a, b) => b.n - a.n).slice(0, 5);
    $('topList').innerHTML = top.map((c, i) =>
      `<li><div class="rank">${i + 1}</div><div><strong>${esc(c.name)}</strong></div><span class="muted">${c.n} ${c.n === 1 ? 'loan' : 'loans'}</span></li>`
    ).join('') || '<li class="empty">No borrowing data yet</li>';
  } catch (e) {
    console.error(e);
    toast(e.code === 'permission-denied'
      ? 'Cannot read data. Check that Firestore Rules are published.'
      : 'Failed to load data: ' + e.message, 'error');
  }
});
