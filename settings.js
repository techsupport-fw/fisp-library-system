requireAdmin(async () => {
  renderLayout('settings', 'Settings');
  const $ = (id) => document.getElementById(id);
  const me = window.currentStaff.uid;

  const S = await getSettings();
  $('maxBooks').value = S.maxBooks; $('loanDays').value = S.loanDays;
  $('saveRules').onclick = async () => {
    const maxBooks = parseInt($('maxBooks').value, 10), loanDays = parseInt($('loanDays').value, 10);
    if (!(maxBooks >= 1) || !(loanDays >= 1)) return toast('Enter a number of 1 or more', 'error');
    try { await db.collection('settings').doc('library').set({ maxBooks, loanDays, updatedAt: ts() }, { merge: true }); toast('Borrowing rules saved'); }
    catch (e) { toast('Save failed: ' + e.message, 'error'); }
  };

  async function loadUsers() {
    const s = await db.collection('users').get();
    $('users').innerHTML = s.docs.map((d) => {
      const u = d.data();
      return `<tr data-uid="${esc(d.id)}"><td>${esc(u.name)}<br><small>${esc(d.id)}</small></td>
        <td><select class="role"><option value="admin"${u.role === 'admin' ? ' selected' : ''}>Administrator</option><option value="librarian"${u.role === 'librarian' ? ' selected' : ''}>Librarian</option></select></td>
        <td><input type="checkbox" class="act" ${u.active === false ? '' : 'checked'}></td>
        <td><button class="sm" data-save="${esc(d.id)}">Save</button></td></tr>`;
    }).join('');
  }
  $('users').onclick = async (e) => {
    const uid = e.target.dataset.save; if (!uid) return;
    const tr = e.target.closest('tr'), role = tr.querySelector('.role').value, active = tr.querySelector('.act').checked;
    if (uid === me && (role !== 'admin' || !active)) return toast('You cannot lower your own role or deactivate your own account', 'error');
    try { await db.collection('users').doc(uid).update({ role, active }); toast('Role saved'); }
    catch (err) { toast('Save failed: ' + err.message, 'error'); }
  };
  $('addUser').onclick = async () => {
    const uid = $('uid').value.trim(), name = $('uname').value.trim(), role = $('urole').value;
    if (!uid || !name) return toast('Enter the UID and name', 'error');
    try { await db.collection('users').doc(uid).set({ name, role, active: true }); $('uid').value = $('uname').value = ''; toast('Staff added'); loadUsers(); }
    catch (e) { toast('Add failed: ' + e.message, 'error'); }
  };
  loadUsers().catch((e) => toast('Failed to load the staff list: ' + e.message, 'error'));
});