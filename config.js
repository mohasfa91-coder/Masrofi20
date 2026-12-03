// إعدادات المزامنة العائلية (Firebase)
// ─────────────────────────────────────
// اتركها null ليعمل التطبيق على هذا الجوال فقط بدون مزامنة.
// لتفعيل المزامنة: انسخ كائن firebaseConfig من Firebase
// (Project settings ← Your apps ← SDK setup and configuration ← Config)
// والصقه مكان null، فيصبح هكذا:
//
// window.FIREBASE_CONFIG = {
//   apiKey: "AIza...",
//   authDomain: "masrofi-xxxx.firebaseapp.com",
//   projectId: "masrofi-xxxx",
//   storageBucket: "masrofi-xxxx.firebasestorage.app",
//   messagingSenderId: "1234567890",
//   appId: "1:1234567890:web:abcdef"
// };
//
// هذه القيم ليست سرية: الحماية تأتي من قواعد firestore.rules.

window.FIREBASE_CONFIG = null;
