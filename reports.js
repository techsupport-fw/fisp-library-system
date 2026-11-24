requireAuth(async () => {
  renderLayout('reports', 'Reports & Statistics');
  const $ = (id) => document.getElementById(id);
  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const now = new Date();
  $('from').value = iso(new Date(now.getFullYear(), now.getMonth(), 1)); $('to').value = iso(now);

  const mem = {};
  (await db.collection('members').get()).docs.forEach((d) => { mem[d.id] = d.data(); });
  const grades = [...new Set(Object.values(mem).map((m) => m.grade).filter(Boolean))].sort();
  $('grade').innerHTML = '<option value="">All grades</option>' + grades.map((g) => `<option>${esc(g)}</option>`).join('');

  let out = {};
  const rank = (rows, key, label) => {
    const c = {};
    rows.forEach((t) => { (c[t[key]] = c[t[key]] || { k: t[key], name: t[label], n: 0 }).n++; });
    return Object.values(c).sort((a, b) => b.n - a.n).slice(0, 10);
  };
  const fill = (id, html, cols) => { $(id).innerHTML = html || `<tr><td colspan="${cols}" class="empty">No data in the selected period</td></tr>`; };

  async function run() {
    const from = new Date($('from').value + 'T00:00:00'), to = new Date($('to').value + 'T23:59:59'), g = $('grade').value;
    const inG = (t) => !g || (mem[t.memberId] || {}).grade === g;
    const [r, o] = await Promise.all([
      db.collection('transactions').where('borrowedAt', '>=', from).where('borrowedAt', '<=', to).get(),
      db.collection('transactions').where('status', '==', 'open').get()
    ]);
    const rows = r.docs.map((d) => d.data()).filter(inG).sort((a, b) => toDate(b.borrowedAt) - toDate(a.borrowedAt));
    const overdue = o.docs.map((d) => d.data()).filter(inG).filter((t) => isOverdue(t)).sort((a, b) => toDate(a.dueDate) - toDate(b.dueDate));
    const returned = rows.filter((t) => t.status === 'returned').length;
    const people = rank(rows, 'memberId', 'memberName'), popular = rank(rows, 'bookId', 'bookTitle');

    $('sBorrow').textContent = rows.length; $('sReturn').textContent = returned;
    $('sOpen').textContent = rows.length - returned; $('sOver').textContent = overdue.length;
    fill('people', people.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.name)}</td><td>${esc((mem[p.k] || {}).grade)}</td><td>${p.n} ${p.n === 1 ? 'loan' : 'loans'}</td></tr>`).join(''), 4);
    fill('popular', popular.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.name)}</td><td>${esc(p.k)}</td><td>${p.n} ${p.n === 1 ? 'loan' : 'loans'}</td></tr>`).join(''), 4);
    fill('late', overdue.map((t) => `<tr><td>${esc(t.bookTitle)}</td><td>${esc(t.memberName)}</td><td>${fmtDate(t.dueDate)}</td><td><span class="badge red">${daysOverdue(t)} day${daysOverdue(t) === 1 ? '' : 's'} overdue</span></td></tr>`).join(''), 4);
    fill('all', rows.map((t) => `<tr><td>${esc(t.bookTitle)}</td><td>${esc(t.memberName)}</td><td>${fmtDate(t.borrowedAt)}</td><td>${fmtDate(t.dueDate)}</td><td>${t.returnedAt ? fmtDate(t.returnedAt) : '-'}</td></tr>`).join(''), 5);
    out = { rows, people, popular, overdue };
  }

  $('run').onclick = () => run().catch((e) => toast('Failed to load the report: ' + e.message, 'error'));
  $('xlsx').onclick = () => {
    if (!out.rows) return toast('No report data yet', 'error');
    const wb = XLSX.utils.book_new();
    const add = (name, data) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.length ? data : [{ Note: 'No data' }]), name);
    const d = (v) => (v ? dateKey(toDate(v)) : ''); // YYYY-MM-DD so Excel can sort by date
    const state = (t) => (t.status === 'returned' ? 'Returned' : t.status === 'lost' ? 'Lost' : isOverdue(t) ? 'Overdue' : 'On loan');
    add('Borrow-Return', out.rows.map((t) => ({ 'Book ID': t.bookId, 'Book Title': t.bookTitle, 'Borrower': t.memberName, 'Grade': (mem[t.memberId] || {}).grade || '', 'Borrow Date': d(t.borrowedAt), 'Due Date': d(t.dueDate), 'Return Date': d(t.returnedAt), 'Status': state(t) })));
    add('Top Borrowers', out.people.map((p, i) => ({ 'Rank': i + 1, 'Name': p.name, 'Grade': (mem[p.k] || {}).grade || '', 'Loans': p.n })));
    add('Popular Books', out.popular.map((p, i) => ({ 'Rank': i + 1, 'Book Title': p.name, 'Book ID': p.k, 'Loans': p.n })));
    add('Overdue', out.overdue.map((t) => ({ 'Book Title': t.bookTitle, 'Borrower': t.memberName, 'Due Date': d(t.dueDate), 'Days Overdue': daysOverdue(t) })));
    XLSX.writeFile(wb, 'library-report-' + $('from').value + '_' + $('to').value + '.xlsx');
  };
  $('run').click();
});