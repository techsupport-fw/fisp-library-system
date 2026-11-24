const form = document.getElementById('loginForm');
const errBox = document.getElementById('loginError');
const btn = document.getElementById('loginBtn');

// กันค้างไม่รู้จบ: ถ้าเชื่อมต่อนานเกินไปให้แจ้งเตือน
const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error(msg), { code: 'timeout' })), ms))]);

function showError(msg) { errBox.textContent = msg; errBox.hidden = false; }

if (new URLSearchParams(location.search).get('denied')) {
  showError('This account has not been granted staff access. Please contact the administrator.');
}

// ถ้าล็อกอินอยู่แล้ว ข้ามไป Dashboard
auth.onAuthStateChanged(async (user) => {
  if (!user) return;
  try { if (await loadStaff(user)) location.replace('dashboard.html'); } catch (e) { console.error(e); }
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errBox.hidden = true;
  btn.disabled = true;
  btn.textContent = 'Logging in...';
  try {
    const cred = await withTimeout(auth.signInWithEmailAndPassword(
      document.getElementById('email').value.trim(),
      document.getElementById('password').value
    ), 20000, 'Cannot connect to Firebase Authentication. Check your internet connection and try again.');
    const staff = await withTimeout(loadStaff(cred.user), 15000, 'Logged in, but cannot connect to Firestore. Check that the database is created and Rules are published.');
    if (!staff) {
      await auth.signOut();
      showError('This account has not been granted staff access. Please contact the administrator.');
    } else {
      location.replace('dashboard.html');
    }
  } catch (err) {
    const map = {
      'auth/invalid-credential': 'Incorrect email or password',
      'auth/invalid-email': 'Invalid email format',
      'auth/user-disabled': 'This account has been disabled',
      'auth/too-many-requests': 'Too many failed attempts. Please wait a moment and try again.',
      'permission-denied': 'Cannot read user permissions. Check that Firestore Rules are published.'
    };
    showError(err.code === 'timeout' ? err.message : (map[err.code] || 'Login failed: ' + err.message));
  } finally {
    btn.disabled = false;
    btn.textContent = 'Log in';
  }
});