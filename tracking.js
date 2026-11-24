requireAuth(async () => {
  renderLayout('tracking', 'Book Tracking');
  const $ = (id) => document.getElementById(id);
  let books = [], openBy = {}, lostBy = {};

  async function load() {
    const [b, o, l] = await Promise.all([db.collection('books').get(), db.collection('transactions').where('status', '==', 'open').get(), db.collection('transactions').where('status', '==', 'lost').get()]);
    openBy = {}; o.docs.forEach((d) => { openBy[d.data().bookId] = { id: d.id, ...d.data() }; });
    lostBy = {}; l.docs.forEach((d) => { lostBy[d.data().bookId] = { id: d.id, ...d.data() }; });
    books = b.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, c) => a.id.localeCompare(c.id));
    render();
  }
  function state(b) {
    const t = openBy[b.id];
    if (b.status === 'lost') return { badge: '<span class="badge red">Lost</span>', key: 'lost' };
    if (b.status === 'inactive') return { badge: '<span class="badge red">Inactive</span>', key: 'inactive' };
    if (t) return isOverdue(t) ? { badge: '<span class="badge red">Overdue</span>', key: 'overdue' } : { badge: '<span class="badge blue">On loan</span>', key: 'borrowed' };
    return { badge: '<span class="badge green">On shelf</span>', key: 'shelf' };
  }
  function render() {
    const q = $('q').value.trim().toLowerCase(), f = $('filter').value;
    const rows = books.filter((b) => {
      const t = openBy[b.id] || lostBy[b.id];
      const text = [b.id, b.title, b.author, t && t.memberName].join(' ').toLowerCase();
      return (!q || text.includes(q)) && (!f || state(b).key === f);
    });
    $('body').innerHTML = rows.map((b) => {
      const t = openBy[b.id] || lostBy[b.id], s = state(b);
      return `<tr><td>${esc(b.id)}</td><td>${esc(b.title)}</td><td>${s.badge}</td><td>${t ? esc(t.memberName) : '-'}</td><td>${t ? fmtDate(t.borrowedAt) : '-'}</td><td>${t ? fmtDate(t.dueDate) : '-'}</td>
        <td class="acts"><button class="sm" data-h="${esc(b.id)}">History</button>${openBy[b.id] ? `<button class="sm" style="color:#c0392b;border-color:#f5c9c4" data-lost="${esc(b.id)}">Mark Lost</button>` : ''}</td></tr>`;
    }).join('') || '<tr><td colspan="7" class="empty">No books found</td></tr>';
  }
  $('q').oninput = render; $('filter').onchange = render;

  $('body').onclick = async (e) => {
    const lostId = e.target.dataset.lost;
    if (lostId) {
      const t = openBy[lostId], b = books.find((x) => x.id === lostId);
      const note = prompt('Mark "' + b.title + '" (' + lostId + ') as LOST?\nBorrower: ' + t.memberName + '\n\nOptional note (e.g. parent contacted). Click OK to confirm, Cancel to stop.', '');
      if (note === null) return;
      try {
        const batch = db.batch();
        batch.update(db.collection('transactions').doc(t.id), { status: 'lost', lostAt: ts(), lostNote: note.trim(), lostBy: currentStaff.name });
        batch.update(db.collection('books').doc(lostId), { status: 'lost' });
        await batch.commit();
        toast('Marked as lost: ' + b.title); await load();
      } catch (err) { toast('Failed: ' + err.message, 'error'); }
      return;
    }
    const id = e.target.dataset.h; if (!id) return;
    const s = await db.collection('transactions').where('bookId', '==', id).get();
    const rows = s.docs.map((d) => d.data()).sort((a, b) => toDate(b.borrowedAt) - toDate(a.borrowedAt));
    $('histTitle').textContent = 'Loan history ' + id + ' · ' + (books.find((b) => b.id === id) || {}).title;
    $('hist').innerHTML = rows.map((t) => `<tr><td>${esc(t.memberName)}</td><td>${fmtDate(t.borrowedAt)}</td><td>${fmtDate(t.dueDate)}</td><td>${t.returnedAt ? fmtDate(t.returnedAt) : '-'}</td>
      <td>${t.status === 'returned' ? '<span class="badge green">Returned</span>' : t.status === 'lost' ? '<span class="badge red">Lost</span>' : isOverdue(t) ? '<span class="badge red">Overdue</span>' : '<span class="badge blue">On loan</span>'}</td></tr>`
    ).join('') || '<tr><td colspan="5" class="empty">Never borrowed</td></tr>';
    $('histCard').hidden = false; $('histCard').scrollIntoView({ behavior: 'smooth' });
  };
  load().catch((e) => toast('Failed to load data: ' + e.message, 'error'));
});