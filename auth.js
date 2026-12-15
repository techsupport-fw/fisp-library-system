// ตรวจสอบการล็อกอินและสิทธิ์เจ้าหน้าที่ — ใช้ร่วมกันทุกหน้า

// อ่านสิทธิ์จาก users/{uid}; ถ้าไม่มีเอกสารหรือถูกปิดใช้งาน = ไม่มีสิทธิ์
async function loadStaff(user) {
  const snap = await db.collection('users').doc(user.uid).get();
  if (!snap.exists) return null;
  const d = snap.data();
  if (d.active === false || !['admin', 'librarian'].includes(d.role)) return null;
  return { uid: user.uid, email: user.email, name: d.name || user.email, role: d.role };
}

// เรียกในทุกหน้าที่ต้องล็อกอิน
function requireAuth(onReady) {
  auth.onAuthStateChanged(async (user) => {
    if (!user) { location.replace('index.html'); return; }
    try {
      const staff = await loadStaff(user);
      if (!staff) { await auth.signOut(); location.replace('index.html?denied=1'); return; }
      window.currentStaff = staff;
      onReady(staff);
    } catch (e) {
      console.error(e);
      alert('Failed to load user permissions: ' + e.message);
    }
  });
}

// หน้าที่เฉพาะ admin (เช่น Settings)
function requireAdmin(onReady) {
  requireAuth((staff) => {
    if (staff.role !== 'admin') { location.replace('dashboard.html'); return; }
    onReady(staff);
  });
}

function logout() {
  if (typeof forgetAllCaches === 'function') forgetAllCaches();
  auth.signOut().then(() => location.replace('index.html'));
}
