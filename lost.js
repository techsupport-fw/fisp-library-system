// Name printed at the top of the notices (change to your school / library name if you like)
const ORG_NAME = 'Library Management System';

requireAuth(async () => {
  renderLayout('lost', 'Lost Books');
  const $ = (id) => document.getElementById(id);
  const DAY = 86400000;
  const daysBetween = (from) => Math.round((startOfDay(new Date()) - startOfDay(toDate(from))) / DAY);
  const daysOut = (t) => Math.max(0, daysBetween(t.borrowedAt));
  const overdueDays = (t) => Math.max(0, daysBetween(t.dueDate));
  const today = () => fmtDate(new Date());
  const money = (n) => (n === '' || n == null || isNaN(n) ? '-' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  let openTx = [], lostTx = [], books = {}, members = {}, results = [], searched = false;
  const priceOf = (t) => (books[t.bookId] || {}).price;
  const sumPrice = (list) => list.reduce((s, t) => s + (Number(priceOf(t)) || 0), 0);
  const noPrice = (list) => list.some((t) => priceOf(t) === '' || priceOf(t) == null);
  const mem = (t) => members[t.memberId] || {};
  const who = (t) => `${esc(t.memberName)}<br><small>${esc(mem(t).studentId)}${mem(t).grade ? ' · ' + esc(mem(t).grade) : ''}</small>`;

  async function load() {
    const [o, l, b, m] = await Promise.all([
      db.collection('transactions').where('status', '==', 'open').get(),
      db.collection('transactions').where('status', '==', 'lost').get(),
      db.collection('books').get(), db.collection('members').get()
    ]);
    openTx = o.docs.map((d) => ({ id: d.id, ...d.data() }));
    lostTx = l.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, c) => toDate(a.lostAt) - toDate(c.lostAt));
    books = {}; b.docs.forEach((d) => { books[d.id] = d.data(); });
    members = {}; m.docs.forEach((d) => { members[d.id] = d.data(); });
    if (searched) runSearch(); renderLost();
  }

  // ---------- filters (apply to both lists) ----------
  function match(t) {
    const from = $('from').value ? new Date($('from').value + 'T00:00:00') : null, to = $('to').value ? new Date($('to').value + 'T23:59:59') : null;
    const b = toDate(t.borrowedAt), q = $('q').value.trim().toLowerCase();
    return (!from || b >= from) && (!to || b <= to) &&
      (!q || [t.bookId, t.bookTitle, t.memberName, mem(t).studentId, mem(t).grade].join(' ').toLowerCase().includes(q));
  }
  function runSearch() {
    searched = true;
    const min = parseInt($('minOver').value, 10) || 0;
    results = openTx.filter((t) => match(t) && overdueDays(t) >= min).sort((a, c) => toDate(a.borrowedAt) - toDate(c.borrowedAt));
    $('selAll').checked = false;
    $('found').textContent = plural(results.length, 'unreturned book') + (results.length ? ' · Total value ' + money(sumPrice(results)) + ' THB' : '');
    $('foundBody').innerHTML = results.map((t) => `<tr><td><input type="checkbox" class="pick" data-c="${esc(t.id)}" style="width:auto"></td>
      <td>${esc(t.bookId)}</td><td>${esc(t.bookTitle)}</td><td>${who(t)}</td><td>${fmtDate(t.borrowedAt)}</td><td>${fmtDate(t.dueDate)}</td>
      <td>${daysOut(t)}</td><td>${overdueDays(t) ? `<span class="badge red">${overdueDays(t)}</span>` : '0'}</td><td>${money(priceOf(t))}</td></tr>`
    ).join('') || '<tr><td colspan="9" class="empty">No unreturned books match this search</td></tr>';
  }
  function renderLost() {
    const list = lostTx.filter(match);
    $('count').textContent = plural(list.length, 'lost book') + ' · Total value ' + money(sumPrice(list)) + ' THB';
    $('body').innerHTML = list.map((t) => `<tr><td>${esc(t.bookId)}</td><td>${esc(t.bookTitle)}</td><td>${who(t)}</td>
      <td>${fmtDate(t.borrowedAt)}</td><td>${fmtDate(t.dueDate)}</td><td>${daysOut(t)}</td><td>${money(priceOf(t))}</td>
      <td>${fmtDate(t.lostAt)}${t.lostNote ? '<br><small>' + esc(t.lostNote) + '</small>' : ''}</td>
      <td class="acts"><button class="sm" data-n="${esc(t.id)}">Print Notice</button><button class="sm" data-f="${esc(t.id)}">Mark Found</button></td></tr>`
    ).join('') || '<tr><td colspan="9" class="empty">No lost books</td></tr>';
  }

  // ---------- printing ----------
  const TD = 'padding:6px 10px;border:1px solid #888;';
  const kv = (k, v) => `<tr><td style="${TD}width:34%;font-weight:600;background:#f2f2f2">${k}</td><td style="${TD}">${esc(v) || '-'}</td></tr>`;
  const tbl = (rowsHtml) => `<table style="width:100%;border-collapse:collapse;margin-bottom:14px">${rowsHtml}</table>`;
  const sign = () => `<table style="width:100%;margin-top:60px;border-collapse:collapse"><tr>
    <td style="width:50%;padding-right:30px"><div style="border-top:1px solid #000;padding-top:6px">Prepared by (Librarian): ${esc(currentStaff.name)}<br>Date: ____ / ____ / ________</div></td>
    <td style="width:50%;padding-left:30px"><div style="border-top:1px solid #000;padding-top:6px">Received by (Office)<br>Name / Date: ______________________</div></td></tr></table>`;
  const wrap = (inner, brk) => `<div style="width:100%;font-family:'Montserrat','Noto Sans Thai',sans-serif;color:#000;font-size:13px;line-height:1.5;${brk ? 'page-break-after:always;' : ''}">${inner}</div>`;
  const head = (title) => `<h2 style="margin:0;font-size:22px">${title}</h2><p style="margin:2px 0 16px;color:#444">${esc(ORG_NAME)} · Printed ${today()}</p>`;
  const print = (html) => { $('printArea').innerHTML = html; setTimeout(() => window.print(), 150); };
  const th = (s) => `<th style="${TD}background:#f2f2f2;text-align:left">${s}</th>`;
  const totalLine = (list) => `Total value: <strong>${money(sumPrice(list))} THB</strong>${noPrice(list) ? ' <em>(some books have no price recorded)</em>' : ''}`;

  function notice(t) {
    const b = books[t.bookId] || {}, m = mem(t);
    return wrap(head('Lost Book Notice') +
      '<h3 style="margin:0 0 6px">Book</h3>' + tbl(kv('Book ID', t.bookId) + kv('Title', t.bookTitle) + kv('Author', b.author) + kv('Publisher', b.publisher) + kv('Publication Year', b.year) + kv('ISBN', b.isbn) + kv('Call Number', b.callNumber) + kv('Collection', b.collection) + kv('Price (THB)', money(b.price))) +
      '<h3 style="margin:0 0 6px">Borrower</h3>' + tbl(kv('Name', t.memberName) + kv('Student ID', m.studentId) + kv('Grade', m.grade)) +
      '<h3 style="margin:0 0 6px">Loan details</h3>' + tbl(kv('Borrow date', fmtDate(t.borrowedAt)) + kv('Due date', fmtDate(t.dueDate)) + kv('Days out (as of ' + today() + ')', String(daysOut(t))) + kv('Days overdue (as of ' + today() + ')', String(overdueDays(t))) + kv('Marked lost on', fmtDate(t.lostAt)) + kv('Marked lost by', t.lostBy) + kv('Note', t.lostNote)) +
      '<p style="margin:0">The book above was borrowed and has not been returned. It is reported as lost for the Office to follow up.</p>' + sign());
  }
  function report(list) {
    const body = list.map((t, i) => `<tr><td style="${TD}">${i + 1}</td><td style="${TD}">${esc(t.bookId)}</td><td style="${TD}">${esc(t.bookTitle)}</td><td style="${TD}">${esc(t.memberName)}</td><td style="${TD}">${esc(mem(t).studentId)}</td><td style="${TD}">${esc(mem(t).grade)}</td><td style="${TD}">${fmtDate(t.borrowedAt)}</td><td style="${TD}">${fmtDate(t.dueDate)}</td><td style="${TD}">${daysOut(t)}</td><td style="${TD};text-align:right">${money(priceOf(t))}</td><td style="${TD}">${esc(t.lostNote)}</td></tr>`).join('');
    return wrap(head('Lost Book Report') + `<p style="margin:0 0 10px">Total: <strong>${plural(list.length, 'book')}</strong> (days out counted as of ${today()}) · ${totalLine(list)}</p>` +
      `<table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>${['No.', 'Book ID', 'Title', 'Borrower', 'Student ID', 'Grade', 'Borrowed', 'Due', 'Days out', 'Price (THB)', 'Note'].map(th).join('')}</tr></thead><tbody>${body}</tbody></table>` + sign());
  }
  // one page per student, with all of that student's lost books and the total
  function byStudent(list) {
    const groups = {}; list.forEach((t) => { (groups[t.memberId] = groups[t.memberId] || []).push(t); });
    const ids = Object.keys(groups);
    return ids.map((id, i) => {
      const items = groups[id], m = members[id] || {};
      const body = items.map((t, n) => `<tr><td style="${TD}">${n + 1}</td><td style="${TD}">${esc(t.bookId)}</td><td style="${TD}">${esc(t.bookTitle)}</td><td style="${TD}">${fmtDate(t.borrowedAt)}</td><td style="${TD}">${fmtDate(t.dueDate)}</td><td style="${TD}">${daysOut(t)}</td><td style="${TD};text-align:right">${money(priceOf(t))}</td></tr>`).join('');
      return wrap(head('Lost Book Notice') + '<h3 style="margin:0 0 6px">Borrower</h3>' + tbl(kv('Name', items[0].memberName) + kv('Student ID', m.studentId) + kv('Grade', m.grade)) +
        `<h3 style="margin:0 0 6px">Books not returned (${plural(items.length, 'book')})</h3><table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:10px"><thead><tr>${['No.', 'Book ID', 'Title', 'Borrowed', 'Due', 'Days out (as of ' + today() + ')', 'Price (THB)'].map(th).join('')}</tr></thead><tbody>${body}</tbody></table>` +
        `<p style="margin:0">${totalLine(items)}</p>` + sign(), i < ids.length - 1);
    }).join('');
  }

  // ---------- actions ----------
  async function markLost(list, note) {
    for (let i = 0; i < list.length; i += 200) {
      const batch = db.batch();
      list.slice(i, i + 200).forEach((t) => {
        batch.update(db.collection('transactions').doc(t.id), { status: 'lost', lostAt: ts(), lostNote: note, lostBy: currentStaff.name });
        batch.update(db.collection('books').doc(t.bookId), { status: 'lost' });
      });
      await batch.commit();
    }
  }
  $('search').onclick = () => { runSearch(); };
  $('clearF').onclick = () => { ['from', 'to', 'q'].forEach((i) => ($(i).value = '')); $('minOver').value = 1; renderLost(); if (searched) runSearch(); };
  $('q').oninput = () => { renderLost(); if (searched) runSearch(); };
  $('selAll').onchange = (e) => document.querySelectorAll('.pick').forEach((c) => { c.checked = e.target.checked; });
  $('markSel').onclick = async () => {
    const ids = [...document.querySelectorAll('.pick:checked')].map((c) => c.dataset.c), list = openTx.filter((t) => ids.includes(t.id));
    if (!list.length) return toast('Tick the books to mark as lost first', 'error');
    const note = prompt('Mark ' + plural(list.length, 'book') + ' as LOST?\n\nOptional note (e.g. parent contacted). Click OK to confirm, Cancel to stop.', '');
    if (note === null) return;
    try { await markLost(list, note.trim()); toast('Marked ' + plural(list.length, 'book') + ' as lost'); await load(); }
    catch (err) { toast('Failed: ' + err.message, 'error'); }
  };
  $('printList').onclick = () => { const l = lostTx.filter(match); l.length ? print(report(l)) : toast('Nothing to print', 'error'); };
  $('printStudents').onclick = () => { const l = lostTx.filter(match); l.length ? print(byStudent(l)) : toast('Nothing to print', 'error'); };
  $('body').onclick = async (e) => {
    const { n, f } = e.target.dataset;
    if (n) print(notice(lostTx.find((t) => t.id === n)));
    if (f) {
      const t = lostTx.find((x) => x.id === f);
      if (!confirm('Mark "' + t.bookTitle + '" (' + t.bookId + ') as found and returned?\nIt will become available again.')) return;
      try {
        const batch = db.batch();
        batch.update(db.collection('transactions').doc(t.id), { status: 'returned', returnedAt: ts(), returnStaff: currentStaff.email, wasLost: true });
        batch.update(db.collection('books').doc(t.bookId), { status: 'available' });
        await batch.commit();
        toast('Marked as found: ' + t.bookTitle); await load();
      } catch (err) { toast('Failed: ' + err.message, 'error'); }
    }
  };
  load().catch((e) => toast('Failed to load data: ' + e.message, 'error'));
});