requireAuth(async () => {
  renderLayout('members', 'Members');
  const $ = (id) => document.getElementById(id);
  let members = [], counts = {}, editing = null;

  async function load() {
    const [m, o] = await Promise.all([
      db.collection('members').get(),
      db.collection('transactions').where('status', '==', 'open').get()
    ]);
    counts = {};
    o.docs.forEach((d) => { const id = d.data().memberId; counts[id] = (counts[id] || 0) + 1; });
    members = m.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.name).localeCompare(String(b.name), 'th'));
    render();
  }
  function render() {
    const q = $('q').value.trim().toLowerCase();
    const rows = members.filter((m) => !q || [m.studentId, m.name, m.grade].join(' ').toLowerCase().includes(q));
    $('body').innerHTML = rows.map((m) => `<tr><td>${esc(m.studentId)}</td><td>${esc(m.name)}</td><td>${esc(m.grade)}</td>
      <td>${plural(counts[m.id] || 0, 'book')}</td>
      <td>${m.status === 'inactive' ? '<span class="badge red">Inactive</span>' : '<span class="badge green">Active</span>'}</td>
      <td class="acts"><button class="sm" data-e="${esc(m.id)}">Edit</button><button class="sm" data-t="${esc(m.id)}">${m.status === 'inactive' ? 'Activate' : 'Deactivate'}</button></td></tr>`
    ).join('') || '<tr><td colspan="6" class="empty">No members found</td></tr>';
    $('count').textContent = plural(rows.length, 'member');
  }
  function clearForm() {
    editing = null;
    ['studentId', 'firstName', 'lastName', 'grade'].forEach((i) => ($(i).value = ''));
    $('studentId').disabled = false;
    $('formTitle').textContent = 'Add Member';
  }

  $('save').onclick = async () => {
    const studentId = $('studentId').value.trim().replace(/\//g, '-');
    const firstName = $('firstName').value.trim(), lastName = $('lastName').value.trim(), grade = $('grade').value.trim();
    const name = (firstName + ' ' + lastName).trim(); // full name is used everywhere else in the system
    if (!studentId || !firstName || !lastName) return toast('Enter the student ID, first name and last name', 'error');
    try {
      const ref = db.collection('members').doc(studentId);
      if (editing) {
        await ref.update({ name, firstName, lastName, grade });
      } else {
        if ((await ref.get()).exists) return toast('This student ID already exists', 'error');
        await ref.set({ studentId, name, firstName, lastName, grade, status: 'active', createdAt: ts() });
      }
      toast('Member saved');
      clearForm(); await load();
    } catch (e) { toast('Save failed: ' + e.message, 'error'); }
  };
  $('clear').onclick = clearForm;
  $('q').oninput = render;

  $('body').onclick = async (e) => {
    const eid = e.target.dataset.e, tid = e.target.dataset.t;
    if (eid) {
      const m = members.find((x) => x.id === eid); editing = eid;
      $('studentId').value = m.studentId; $('studentId').disabled = true;
      // older records only have a full name: split it at the first space
      const parts = String(m.name || '').trim().split(/\s+/), first = parts.shift() || '';
      $('firstName').value = m.firstName != null ? m.firstName : first;
      $('lastName').value = m.lastName != null ? m.lastName : parts.join(' ');
      $('grade').value = m.grade || '';
      $('formTitle').textContent = 'Edit Member';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (tid) {
      const m = members.find((x) => x.id === tid);
      if (m.status !== 'inactive' && counts[tid]) return toast('Cannot deactivate: ' + plural(counts[tid], 'book') + ' still on loan', 'error');
      await db.collection('members').doc(tid).update({ status: m.status === 'inactive' ? 'active' : 'inactive' });
      await load();
    }
  };
  load().catch((e) => toast('Failed to load data: ' + e.message, 'error'));
});