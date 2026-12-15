// Book ID format: FISP-LIB-000001 (change the prefix / number of digits here)
const ID_PREFIX = 'FISP-LIB-', ID_DIGITS = 6;

// คอลเลคชัน = สีที่แปะบนหนังสือ (เพิ่ม/ลบ/เปลี่ยนสีได้ที่นี่)
const money = (n) => (n === '' || n == null || isNaN(n) ? '-' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
// Collection = sticker color + code. Click a color to fill in its code (you can still type another name).
const COLLECTIONS = [
  { label: 'Yellow', name: 'PB', color: '#fdd835' },
  { label: 'Pink', name: 'JF', color: '#ec407a' },
  { label: 'Green', name: 'JNF', color: '#43a047' },
  { label: 'Purple', name: 'GN', color: '#8e24aa' },
  { label: 'White', name: 'YA', color: '#ffffff' },
  { label: 'Gray', name: 'F', color: '#9e9e9e' },
  { label: 'Black', name: 'F', color: '#212121' },
  { label: 'Dark blue', name: 'NF', color: '#1e5aa8' },
  { label: 'Sky blue', name: 'NF', color: '#29b6f6' },
  { label: 'Red', name: 'Reference', color: '#e53935' }
];
const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '');
// ป้ายคอลเลคชัน: พื้นสีที่เลือก + ข้อความที่กรอก (ตัวอักษรปรับขาว/ดำอัตโนมัติให้อ่านง่าย)
function collBadge(name, color, compact) {
  const c = safeColor(color);
  if (!name && !c) return '';
  const light = c ? (parseInt(c.slice(1, 3), 16) * 299 + parseInt(c.slice(3, 5), 16) * 587 + parseInt(c.slice(5, 7), 16) * 114) / 1000 > 160 : true;
  const pad = compact ? '1px 8px' : '2px 12px', fs = compact ? '10.5px' : '12.5px', extra = compact ? 'max-width:100%;overflow:hidden;text-overflow:ellipsis;' : '';
  const bg = c || '#eef1f5', fg = c ? (light ? '#1f2937' : '#ffffff') : '#374151';
  return `<span style="display:inline-block;justify-self:start;padding:${pad};border-radius:999px;font-size:${fs};${extra}font-weight:600;white-space:nowrap;background:${bg};color:${fg};border:1px solid rgba(0,0,0,.18);print-color-adjust:exact;-webkit-print-color-adjust:exact">${esc(name || 'Unnamed')}</span>`;
}

requireAuth(async () => {
  renderLayout('books', 'Books');
  const $ = (id) => document.getElementById(id);
  const isAdmin = window.currentStaff.role === 'admin';
  const FIELDS = ['title', 'author', 'publisher', 'year', 'isbn', 'language', 'collection', 'collectionColor', 'category', 'callNumber', 'price'];
  let books = [], editing = null, filtered = [], created = [];
  const selected = new Set(); // books ticked for label printing
  const badge = { available: '<span class="badge green">Available</span>', borrowed: '<span class="badge blue">On loan</span>', inactive: '<span class="badge red">Inactive</span>', lost: '<span class="badge red">Lost</span>' };

  // ---- who added each book: filter the list to "added by me" (or by another staff member) ----
  const byMatch = (b) => {
    const v = $('by').value;
    return !v || v === 'all' || (v === 'me' ? b.createdByUid === currentStaff.uid : v === 'unknown' ? !b.createdByUid : b.createdByUid === v);
  };
  function fillBy() {
    const cur = $('by').value || (currentStaff.role === 'librarian' ? 'me' : 'all'), others = {};
    books.forEach((b) => { if (b.createdByUid && b.createdByUid !== currentStaff.uid) others[b.createdByUid] = b.createdBy || b.createdByEmail || 'Unknown'; });
    const opts = [['all', 'Added by everyone'], ['me', 'Added by me'], ...Object.entries(others).map(([u, n]) => [u, 'Added by ' + n])];
    if (books.some((b) => !b.createdByUid)) opts.push(['unknown', 'Added before tracking']);
    $('by').innerHTML = opts.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('');
    $('by').value = opts.some((o) => o[0] === cur) ? cur : 'all';
  }
  async function load() {
    books = (await syncedList('books')).sort((a, b) => a.id.localeCompare(b.id));
    fillBy();
    render();
  }
  function render() {
    const q = $('q').value.trim().toLowerCase();
    filtered = books.filter((b) => byMatch(b) && (!q || [b.id, ...FIELDS.map((f) => b[f])].join(' ').toLowerCase().includes(q)));
    $('body').innerHTML = filtered.map((b) => {
      const sub = [b.publisher, b.year, b.language].filter(Boolean).map(esc).join(' · ');
      return `<tr><td><input type="checkbox" class="pickBook" data-p="${esc(b.id)}" ${selected.has(b.id) ? 'checked' : ''} style="width:auto" aria-label="Select ${esc(b.id)}"></td><td>${esc(b.id)}${b.createdBy ? `<br><small>by ${esc(b.createdBy)}</small>` : ''}</td>
        <td>${esc(b.title)}${sub ? `<br><small>${sub}</small>` : ''}</td>
        <td>${esc(b.author)}</td><td>${esc(b.category)}</td><td>${esc(b.callNumber)}</td><td>${money(b.price)}</td>
        <td>${collBadge(b.collection, b.collectionColor)}</td>
        <td>${badge[b.status] || ''}</td>
        <td class="acts"><button class="sm" data-qr="${esc(b.id)}">QR</button><button class="sm" data-e="${esc(b.id)}">Edit</button><button class="sm" data-t="${esc(b.id)}">${b.status === 'inactive' ? 'Activate' : 'Deactivate'}</button>${isAdmin ? `<button class="sm" style="color:#c0392b;border-color:#f5c9c4" data-d="${esc(b.id)}">Delete</button>` : ''}</td></tr>`;
    }).join('') || '<tr><td colspan="10" class="empty">No books found</td></tr>';
    $('count').textContent = plural(filtered.length, 'book');
    if (typeof updateSel === 'function') updateSel();
  }

  // สร้างสติกเกอร์ QR (SVG สร้างทันที พิมพ์ได้เลย) — แสดงเลขหมวดด้วยถ้ามี
  function stickers(el, list, size) {
    el.innerHTML = '';
    list.forEach((b) => {
      const d = document.createElement('div'); d.className = 'sticker';
      const col = safeColor(b.collectionColor);
      if (col) {
        const band = document.createElement('div');
        band.style.cssText = 'flex:none;align-self:stretch;width:10px;border-radius:4px;border:1px solid #9aa6b5;print-color-adjust:exact;-webkit-print-color-adjust:exact;background:' + col;
        d.appendChild(band);
      }
      const q = document.createElement('div'); d.appendChild(q);
      new QRCode(q, { text: b.id, width: size || 90, height: size || 90, useSVG: true });
      const t = document.createElement('div'); t.className = 'st-t';
      t.innerHTML = `<strong>${esc(b.id)}</strong><span class="ti">${esc(b.title)}</span>${b.callNumber ? `<span>${esc(b.callNumber)}</span>` : ''}${collBadge(b.collection, b.collectionColor, true)}`;
      d.appendChild(t); el.appendChild(d);
    });
  }
  function printList(list) {
    if (!list.length) return toast('Nothing to print', 'error');
    // many labels on one A4 page: a grid with 2, 3 or 4 labels per row
    const cols = Number($('cols').value) || 3;
    const area = $('printArea'); area.innerHTML = '';
    const sheet = document.createElement('div');
    sheet.className = 'label-sheet c' + cols; sheet.style.setProperty('--cols', cols);
    area.appendChild(sheet);
    stickers(sheet, list, { 2: 90, 3: 72, 4: 58 }[cols]);
    setTimeout(() => window.print(), 150);
  }

  // จอง Book ID ต่อเนื่องด้วย Firestore transaction (ไม่ซ้ำแม้เปิดหลายเครื่อง)
  function reserveIds(n) {
    const ref = db.collection('settings').doc('counters');
    return db.runTransaction(async (t) => {
      const s = await t.get(ref);
      const cur = s.exists ? (s.data().books || 0) : 0;
      t.set(ref, { books: cur + n }, { merge: true });
      return Array.from({ length: n }, (_, i) => ID_PREFIX + String(cur + i + 1).padStart(ID_DIGITS, '0'));
    });
  }

  // เลือกสีคอลเลคชัน + ตัวอย่างป้ายสด
  function preview() {
    $('collPreview').innerHTML = collBadge($('collection').value.trim(), $('collectionColor').value) || '<small>Label preview appears here</small>';
  }
  function setColor(color) {
    const c = safeColor(color);
    $('collectionColor').value = c;
    $('swatches').querySelectorAll('button').forEach((btn) => {
      const on = btn.dataset.color === c;
      btn.style.boxShadow = on ? '0 0 0 3px #fff, 0 0 0 5px #0a2149' : 'none';
      btn.setAttribute('aria-pressed', on);
    });
    preview();
  }
  [{ label: '', name: '', color: '' }, ...COLLECTIONS].forEach((c) => {
    const cell = document.createElement('div');
    cell.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:3px;min-width:48px';
    const b = document.createElement('button');
    const tip = c.label ? c.label + ' · ' + c.name : 'No color';
    b.type = 'button'; b.dataset.color = c.color; b.title = tip; b.setAttribute('aria-label', tip);
    b.style.cssText = 'width:32px;height:32px;border-radius:50%;border:1px solid #9aa6b5;cursor:pointer;padding:0;print-color-adjust:exact;-webkit-print-color-adjust:exact;' +
      (c.color ? 'background:' + c.color : 'background:linear-gradient(135deg,#fff 45%,#c0392b 45%,#c0392b 55%,#fff 55%)');
    b.onclick = () => {
      // fill in the code unless a different name was typed by hand
      const prev = COLLECTIONS.find((x) => x.color === $('collectionColor').value), cur = $('collection').value.trim();
      if (!cur || (prev && cur === prev.name)) $('collection').value = c.name;
      setColor(c.color);
    };
    const code = document.createElement('span');
    code.textContent = c.name || 'None';
    code.style.cssText = 'font-size:11.5px;line-height:1.2;color:#6b7280;text-align:center;max-width:64px;overflow-wrap:anywhere';
    cell.appendChild(b); cell.appendChild(code); $('swatches').appendChild(cell);
  });
  $('collection').addEventListener('input', preview);
  setColor('');

  const readForm = () => Object.fromEntries(FIELDS.map((f) => [f, $(f).value.trim()]));
  function clearForm() {
    editing = null;
    FIELDS.forEach((f) => ($(f).value = ''));
    setColor('');
    $('copies').value = 1; $('copiesWrap').hidden = false;
    $('formTitle').textContent = 'Add Book';
  }

  $('save').onclick = async () => {
    const data = readForm();
    if (!data.title) return toast('Enter a title', 'error');
    if (data.collectionColor && !data.collection) { const c = COLLECTIONS.find((x) => x.color === data.collectionColor); data.collection = c ? c.name : ''; }
    if (data.year && !/^\d{4}$/.test(data.year)) return toast('Publication year must be 4 digits, e.g. 2024', 'error');
    data.isbn = data.isbn.replace(/\s+/g, '');
    if (data.price !== '') { const p = Number(data.price.replace(/,/g, '')); if (!(p >= 0)) return toast('Price must be a number, e.g. 250', 'error'); data.price = p; }
    $('save').disabled = true; // prevents a double click from saving the same book twice
    try {
      if (editing) {
        await db.collection('books').doc(editing).update({ ...data, updatedAt: ts() });
        toast('Book updated'); clearForm();
      } else {
        const n = Math.max(1, Math.min(50, parseInt($('copies').value, 10) || 1));
        const ids = await reserveIds(n);
        const batch = db.batch();
        created = ids.map((id) => ({ id, ...data }));
        created.forEach((b) => batch.set(db.collection('books').doc(b.id), { ...data, bookId: b.id, status: 'available', createdAt: ts(), updatedAt: ts(), createdBy: currentStaff.name, createdByUid: currentStaff.uid, createdByEmail: currentStaff.email }));
        await batch.commit();
        toast('Added ' + plural(n, 'book') + ' (' + ids[0] + (n > 1 ? ' – ' + ids[n - 1] : '') + ')');
        $('newBox').hidden = false; stickers($('newStickers'), created);
        clearForm();
      }
      await load();
    } catch (e) { toast('Save failed: ' + e.message, 'error'); }
    finally { $('save').disabled = false; }
  };
  $('clear').onclick = clearForm;
  $('q').oninput = render;
  $('printNew').onclick = () => printList(created);
  $('printAll').onclick = () => printList(filtered);

  // ---- choose which labels to print ----
  try { $('cols').value = localStorage.getItem('labelCols') || '3'; } catch (e) { $('cols').value = '3'; }
  $('by').onchange = () => render();
  $('cols').onchange = () => { try { localStorage.setItem('labelCols', $('cols').value); } catch (e) {} };
  function updateSel() {
    $('printSel').textContent = 'Print Selected Labels (' + selected.size + ')';
    $('selAllBooks').checked = filtered.length > 0 && filtered.every((b) => selected.has(b.id));
  }
  $('selAllBooks').onchange = (e) => { filtered.forEach((b) => (e.target.checked ? selected.add(b.id) : selected.delete(b.id))); render(); updateSel(); };
  $('body').addEventListener('change', (e) => {
    const id = e.target.dataset.p; if (!id) return;
    if (e.target.checked) selected.add(id); else selected.delete(id);
    updateSel();
  });
  $('printSel').onclick = () => {
    const list = books.filter((b) => selected.has(b.id));
    if (!list.length) return toast('Tick the books to print labels for first', 'error');
    printList(list);
  };

  $('body').onclick = async (e) => {
    const { e: eid, t: tid, qr, d: did } = e.target.dataset;
    if (did && isAdmin) {
      const b = books.find((x) => x.id === did);
      if (b.status === 'borrowed') return toast('This book is on loan and cannot be deleted', 'error');
      const h = await db.collection('transactions').where('bookId', '==', did).limit(1).get();
      if (!h.empty) return toast('Cannot delete: this book has borrowing history. Use "Deactivate" instead.', 'error');
      if (!confirm('Permanently delete ' + did + ' "' + b.title + '"?\nThis cannot be undone.')) return;
      try { await db.collection('books').doc(did).delete(); dropFromCache('books', did); toast('Deleted ' + did); await load(); }
      catch (err) { toast('Delete failed: ' + err.message, 'error'); }
    }
    if (qr) printList(books.filter((b) => b.id === qr));
    if (eid) {
      const b = books.find((x) => x.id === eid); editing = eid;
      FIELDS.forEach((f) => ($(f).value = b[f] || ''));
      setColor(b.collectionColor);
      $('copiesWrap').hidden = true; $('formTitle').textContent = 'Edit Book ' + eid;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (tid) {
      const b = books.find((x) => x.id === tid);
      if (b.status === 'borrowed') return toast('This book is on loan and cannot be deactivated', 'error');
      if (b.status === 'lost') return toast('This book is marked lost. Mark it found in Lost Books first.', 'error');
      await db.collection('books').doc(tid).update({ status: b.status === 'inactive' ? 'available' : 'inactive', updatedAt: ts() });
      await load();
    }
  };
  load().catch((e) => toast('Failed to load data: ' + e.message, 'error'));
});
