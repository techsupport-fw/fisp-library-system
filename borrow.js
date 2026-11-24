// ---- Sound feedback (Web Audio, no audio files needed) ----
// Scanner-style beeps: 1 short beep = accepted, 2 short beeps = saved, 1 long low beep = problem
let soundOn = true;
try { soundOn = localStorage.getItem('sound') !== 'off'; } catch (e) {}
let audioCtx = null;
const BEEP_VOLUME = 0.5; // 0 (silent) to 1 (loudest); the computer's own volume also applies
function beep(times, freq, dur, vol, type) {
  if (!soundOn) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    for (let i = 0; i < times; i++) {
      const t = audioCtx.currentTime + i * (dur + 0.07);
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004);
      g.gain.setValueAtTime(vol, t + dur - 0.01); g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + dur);
    }
  } catch (e) { /* sound is optional */ }
}
const soundOk = () => beep(1, 2400, 0.09, BEEP_VOLUME, 'square');
const soundDone = () => beep(2, 2400, 0.08, BEEP_VOLUME, 'square');
const soundErr = () => beep(1, 400, 0.35, BEEP_VOLUME * 0.7, 'square');

// ---- Barcode scanner support ----
// A USB scanner behaves like a keyboard. If the PC keyboard is set to Thai, the code arrives as Thai letters;
// this converts it back to what the scanner meant to type (Thai Kedmanee layout -> English keys).
const TH_LOW_EN = "1234567890-=qwertyuiop[]asdfghjkl;'zxcvbnm,./";
const TH_LOW_TH = "ๅ/-ภถุึคตจขชๆไำพะัีรนยบลฟหกดเ้่าสวงผปแอิืทมใฝ";
const TH_UP_EN = 'QWERTYUIOPASDFGHJKLZXCVBNM';
const TH_UP_TH = '๐"ฎฑธํ๊ณฯญฤฆฏโฌ็๋ษศ()ฉฮฺ์?';
const TH_TO_EN = {};
[...TH_LOW_TH].forEach((c, i) => { TH_TO_EN[c] = TH_LOW_EN[i]; });
[...TH_UP_TH].forEach((c, i) => { TH_TO_EN[c] = TH_UP_EN[i]; });
TH_TO_EN['/'] = '2'; TH_TO_EN['-'] = '3'; // on a Thai keyboard the 2 and 3 keys type "/" and "-"
function fixThaiLayout(str) {
  if (!/[\u0E00-\u0E7F]/.test(str)) return str;
  return [...str].map((c) => (TH_TO_EN[c] !== undefined ? TH_TO_EN[c] : c)).join('');
}
const cleanId = (s) => norm(fixThaiLayout(String(s || '').trim()));
const ID_RE = /^(FISP-LIB-\d{6}|FISP-\d{6}|BK-\d{4})$/; // current format + earlier test formats

requireAuth(async () => {
  renderLayout('borrow', 'Borrow & Return');
  const $ = (id) => document.getElementById(id);
  const S = await getSettings();
  let mode = new URLSearchParams(location.search).get('mode') === 'return' ? 'return' : 'borrow';
  let book = null, member = null, openTx = null, cam = null;
  const members = (await db.collection('members').get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((m) => m.status !== 'inactive');

  function setMode(m) {
    mode = m;
    $('tabBorrow').classList.toggle('on', m === 'borrow');
    $('tabReturn').classList.toggle('on', m === 'return');
    $('memberBox').hidden = m !== 'borrow';
    $('confirm').textContent = m === 'borrow' ? 'Record Loan' : 'Confirm Return';
    reset();
  }
  function reset() {
    book = member = openTx = null;
    $('scan').value = ''; $('memberQ').value = ''; $('matches').innerHTML = '';
    $('info').innerHTML = ''; $('info').className = ''; $('confirm').disabled = true;
    $('scan').focus();
  }
  function say(html, bad) { $('info').className = 'info' + (bad ? ' bad' : ''); $('info').innerHTML = html; if (bad) soundErr(); else soundOk(); }
  const bookLine = () => `<strong>${esc(book.title)}</strong> (${esc(book.id)})${book.author ? ' · ' + esc(book.author) : ''}`;

  async function lookup(id) {
    if (!id) return;
    const fixed = cleanId(id); if (fixed !== id) $('scan').value = fixed; id = fixed;
    if (/[\u0E00-\u0E7F]/.test(id)) { $('scan').value = ''; return say('The scanned code is in Thai characters. Switch the keyboard to English (EN) and scan again.', true); }
    try {
      const s = await db.collection('books').doc(id).get();
      if (!s.exists) return say('Book not found: ' + esc(id), true);
      book = { id: s.id, ...s.data() };
      if (book.status === 'inactive') return say(bookLine() + '<br>This book is inactive', true);
      if (book.status === 'lost') return say(bookLine() + '<br>This book is marked as lost. If it has been found, open <a href="lost.html">Lost Books</a> and mark it found.', true);

      if (mode === 'borrow') {
        if (book.status === 'borrowed') return say(bookLine() + '<br>This book is on loan and must be returned first', true);
        say(bookLine() + '<br>Status: available — choose the borrower below');
        $('memberQ').focus(); check();
      } else {
        const t = await db.collection('transactions').where('bookId', '==', id).where('status', '==', 'open').limit(1).get();
        if (t.empty) return say(bookLine() + '<br>This book is not currently on loan', true);
        openTx = { id: t.docs[0].id, ...t.docs[0].data() };
        const late = daysOverdue(openTx);
        say(`${bookLine()}<br>Borrower: <strong>${esc(openTx.memberName)}</strong> · Borrowed ${fmtDate(openTx.borrowedAt)} · Due ${fmtDate(openTx.dueDate)}` +
          (late ? `<br><span class="badge red">Overdue by ${late} day${late === 1 ? '' : 's'}</span>` : ''), !!late);
        $('confirm').disabled = false; $('confirm').focus();
      }
    } catch (e) { say('Search failed: ' + esc(e.message), true); }
  }

  // เลือกสมาชิก (โหมดยืม)
  $('memberQ').oninput = () => {
    const q = $('memberQ').value.trim().toLowerCase();
    const hit = q ? members.filter((m) => [m.studentId, m.name].join(' ').toLowerCase().includes(q)).slice(0, 8) : [];
    $('matches').innerHTML = hit.map((m) => `<button type="button" data-m="${esc(m.id)}">${esc(m.name)} · ${esc(m.studentId)} · ${esc(m.grade)}</button>`).join('');
  };
  $('matches').onclick = async (e) => {
    const id = e.target.dataset.m; if (!id) return;
    member = members.find((m) => m.id === id);
    $('matches').innerHTML = ''; $('memberQ').value = member.name + ' (' + member.studentId + ')';
    await check();
  };
  async function check() {
    $('confirm').disabled = true;
    if (!book || !member) return;
    const n = await countOpenByMember(member.id);
    const due = await computeDueDate(S.loanDays);
    if (n >= S.maxBooks) return say(`${bookLine()}<br>${esc(member.name)} has reached the limit of ${S.maxBooks} ${S.maxBooks === 1 ? 'book' : 'books'}. Return one before borrowing more`, true);
    say(`${bookLine()}<br>Borrower: <strong>${esc(member.name)}</strong> (${n}/${S.maxBooks} on loan)<br>Due date: <strong>${fmtDate(due)}</strong> (${S.loanDays}-day loan)`);
    $('confirm').disabled = false;
  }

  $('confirm').onclick = async () => {
    $('confirm').disabled = true;
    try {
      if (mode === 'borrow') {
        if ((await countOpenByMember(member.id)) >= S.maxBooks) throw new Error('Member has reached the borrowing limit');
        const due = await computeDueDate(S.loanDays);
        const bref = db.collection('books').doc(book.id), tref = db.collection('transactions').doc();
        await db.runTransaction(async (t) => {
          const b = await t.get(bref);
          if (!b.exists || b.data().status !== 'available') throw new Error('Book is not available');
          t.set(tref, { bookId: book.id, bookTitle: book.title, memberId: member.id, memberName: member.name,
            borrowedAt: ts(), dueDate: firebase.firestore.Timestamp.fromDate(due), returnedAt: null, status: 'open', staff: currentStaff.email });
          t.update(bref, { status: 'borrowed' });
        });
        toast('Loan recorded: ' + book.title); soundDone();
      } else {
        const batch = db.batch();
        batch.update(db.collection('transactions').doc(openTx.id), { status: 'returned', returnedAt: ts(), returnStaff: currentStaff.email });
        batch.update(db.collection('books').doc(book.id), { status: 'available' });
        await batch.commit();
        const late = daysOverdue(openTx);
        toast('Returned: ' + book.title + (late ? ' (overdue by ' + late + (late === 1 ? ' day' : ' days') + ')' : ''), late ? 'error' : 'info'); soundDone();
      }
      reset();
    } catch (e) { toast('Failed: ' + e.message, 'error'); soundErr(); await lookup(book && book.id); }
  };

  let idleTimer = null;
  $('scan').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); clearTimeout(idleTimer); const v = cleanId($('scan').value); $('scan').value = v; lookup(v); $('scan').select(); }
  });
  // Scanners that do not send Enter: look up automatically once a complete Book ID has been typed
  $('scan').addEventListener('input', () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      const v = cleanId($('scan').value);
      if (ID_RE.test(v)) { $('scan').value = v; lookup(v); $('scan').select(); }
    }, 250);
  });
  // Keep the cursor ready for the scanner: a new scan replaces the old text
  $('scan').addEventListener('focus', () => $('scan').select());
  document.addEventListener('click', (e) => { if (!e.target.closest('input, select, textarea, button, a, label')) $('scan').focus(); });
  $('tabBorrow').onclick = () => setMode('borrow');
  $('tabReturn').onclick = () => setMode('return');

  // กล้องสำรอง (สแกนได้ 1 ครั้งแล้วปิดกล้อง)
  async function stopCam() { if (cam) { try { await cam.stop(); } catch (e) {} cam = null; } $('reader').hidden = true; }
  // Sound on/off (remembered on this computer)
  const showSound = () => { $('soundBtn').textContent = 'Sound: ' + (soundOn ? 'On' : 'Off'); };
  showSound();
  $('soundBtn').onclick = () => {
    soundOn = !soundOn;
    try { localStorage.setItem('sound', soundOn ? 'on' : 'off'); } catch (e) {}
    showSound(); soundOk();
  };

  $('camBtn').onclick = async () => {
    if (cam) return stopCam();
    $('reader').hidden = false; cam = new Html5Qrcode('reader');
    try {
      await cam.start({ facingMode: 'environment' }, { fps: 10, qrbox: 200 }, async (txt) => {
        await stopCam(); $('scan').value = norm(txt); lookup(norm(txt));
      });
    } catch (e) { toast('Cannot open the camera: ' + e, 'error'); $('reader').hidden = true; cam = null; }
  };
  setMode(mode);
});