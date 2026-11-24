requireAuth(async () => {
  renderLayout('calendar', 'Library Calendar');
  const $ = (id) => document.getElementById(id);
  const S = await getSettings();
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const view = new Date(); view.setDate(1);
  let events = [], selected = dateKey(new Date());
  const thaiDate = (k) => { const [y, m, d] = k.split('-').map(Number); return d + ' ' + MONTHS[m - 1] + ' ' + y; };

  async function load() {
    const y = view.getFullYear(), m = view.getMonth();
    events = await loadCalendar(dateKey(new Date(y, m, 1)), dateKey(new Date(y, m + 1, 0)));
    render();
  }

  function render() {
    const y = view.getFullYear(), m = view.getMonth(), todayK = dateKey(new Date());
    $('monthTitle').textContent = MONTHS[m] + ' ' + y;
    let html = DOW.map((d) => `<div class="dow">${d}</div>`).join('');
    for (let i = 0; i < new Date(y, m, 1).getDay(); i++) html += '<div></div>';
    for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) {
      const date = new Date(y, m, d), k = dateKey(date);
      const ev = events.filter((e) => e.date === k), closed = ev.find((e) => e.type === 'closed'), acts = ev.filter((e) => e.type === 'event');
      const off = isWeekend(date);
      const tags = (closed ? `<span class="tag closed">Closed · ${esc(closed.title)}</span>` : off ? '<span class="tag off">Closed</span>' : '') +
        acts.slice(0, 2).map((a) => `<span class="tag event">${esc(a.title)}</span>`).join('') + (acts.length > 2 ? `<span class="tag event">+${acts.length - 2}</span>` : '');
      html += `<button type="button" class="day${off ? ' off' : ''}${closed ? ' closed' : ''}${k === todayK ? ' today' : ''}${k === selected ? ' sel' : ''}" data-k="${k}"><span class="num">${d}</span>${tags}</button>`;
    }
    $('cal').innerHTML = html;
    renderDay();
  }

  function renderDay() {
    const date = new Date(selected + 'T00:00:00'), ev = events.filter((e) => e.date === selected);
    const closed = ev.find((e) => e.type === 'closed'), off = isWeekend(date);
    $('dayTitle').textContent = thaiDate(selected);
    const st = $('dayStatus');
    if (closed) { st.className = 'badge red'; st.textContent = 'Closed'; }
    else if (off) { st.className = 'badge red'; st.textContent = 'Closed (Saturday–Sunday)'; }
    else { st.className = 'badge green'; st.textContent = 'Open ' + S.openTime + '–' + S.closeTime; }
    $('dayList').innerHTML = ev.map((e) => `<div class="item"><div><strong>${esc(e.title)}</strong><small>${e.type === 'closed' ? 'Closed' : 'Special event'}</small></div><button class="sm" data-del="${esc(e.id)}">Delete</button></div>`).join('') || '<div class="muted" style="padding:8px 0">Nothing scheduled for this day</div>';
    // วันเสาร์–อาทิตย์หรือวันที่ปิดอยู่แล้ว ไม่ต้องเลือก "ปิดทำการ" ซ้ำ
    const noClose = off || !!closed;
    $('typeClosed').disabled = noClose;
    if (noClose) $('typeEvent').checked = true;
    setPlaceholder();
  }
  function setPlaceholder() {
    $('title').placeholder = $('typeClosed').checked ? 'Reason, e.g. compensatory holiday, library repairs' : 'Event name, e.g. reading activity';
  }

  $('cal').onclick = (e) => { const b = e.target.closest('.day'); if (b) { selected = b.dataset.k; render(); } };
  $('prev').onclick = () => { view.setMonth(view.getMonth() - 1); load(); };
  $('next').onclick = () => { view.setMonth(view.getMonth() + 1); load(); };
  $('todayBtn').onclick = () => { const n = new Date(); view.setFullYear(n.getFullYear(), n.getMonth(), 1); selected = dateKey(n); load(); };
  document.querySelectorAll('input[name="type"]').forEach((r) => r.addEventListener('change', setPlaceholder));

  $('add').onclick = async () => {
    const type = $('typeClosed').checked ? 'closed' : 'event', title = $('title').value.trim();
    if (!title) return toast(type === 'closed' ? 'Enter the reason for closing' : 'Enter the event name', 'error');
    try {
      await db.collection('calendarEvents').add({ date: selected, type, title, createdBy: currentStaff.email, createdAt: ts() });
      $('title').value = ''; toast(type === 'closed' ? 'Closure saved' : 'Event added'); await load();
    } catch (e) { toast('Save failed: ' + e.message, 'error'); }
  };
  $('dayList').onclick = async (e) => {
    const id = e.target.dataset.del; if (!id) return;
    if (!confirm('Delete this item?')) return;
    try { await db.collection('calendarEvents').doc(id).delete(); toast('Item deleted'); await load(); }
    catch (err) { toast('Delete failed: ' + err.message, 'error'); }
  };
  $('hours').textContent = 'Open Monday–Friday ' + S.openTime + '–' + S.closeTime + ' (closed Saturday–Sunday)';
  load().catch((e) => toast('Failed to load the calendar: ' + e.message, 'error'));
});