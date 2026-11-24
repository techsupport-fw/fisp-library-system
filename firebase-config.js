// Firebase Compat SDK — ตั้งค่าโปรเจกต์ school-library-93408
const firebaseConfig = {
  apiKey: "AIzaSyCvRaTnVSbj_BzRVdJDxyDbE0UYS-O7gRU",
  authDomain: "school-library-93408.firebaseapp.com",
  projectId: "school-library-93408",
  storageBucket: "school-library-93408.firebasestorage.app",
  messagingSenderId: "263317742700",
  appId: "1:263317742700:web:6e9c31220bc98e8be4e449"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// ช่วยให้เชื่อมต่อได้ในเครือข่ายที่บล็อกการเชื่อมต่อแบบปกติ (เช่น เครือข่ายโรงเรียน)
db.settings({ experimentalAutoDetectLongPolling: true, merge: true });