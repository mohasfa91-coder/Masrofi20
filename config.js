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

window.FIREBASE_CONFIG = const firebaseConfig ={

  apiKey:"AIzaSyBUz3JBNy6jo1KPt7JjJeMbH-tg0FkN17g",

  authDomain:"maarofi.firebaseapp.com",

  projectId:"maarofi",

  storageBucket:"maarofi.firebasestorage.app",

  messagingSenderId:"60198083868",

  appId:"1:60198083868:web:2488e51b0bdcb13d3eeed9"

};;
