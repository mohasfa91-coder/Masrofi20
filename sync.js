// مصروفي — المزامنة العائلية عبر Firebase.
// لا تحتاج تعديل هذا الملف: ضع إعداداتك في config.js.
const CFG = window.FIREBASE_CONFIG;
const M = window.masrofi;
const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const canon = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.keys(x).sort().reduce((o, kk) => (o[kk] = x[kk], o), {}) : x);
const mkey = d => 'm' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
             set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

if (CFG && M) start().catch(e => {
  console.error(e);
  M.setSync('تعذّر تشغيل المزامنة. يعمل التطبيق الآن على هذا الجوال فقط.', 1);
  M.ready();
});

async function start() {
  const panel = $('#syncp'), box = $('#syncb');
  panel.hidden = false;
  box.innerHTML = '<p class="mute">جارٍ تجهيز المزامنة…</p>';

  let mods;
  try {
    mods = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
  } catch (e) {
    box.innerHTML = '<p class="warnline">تعذّر تحميل المزامنة. أول تشغيل لها يحتاج اتصالاً بالإنترنت؛ أعد فتح التطبيق عند توفره.</p>';
    M.ready();
    return;
  }
  const [{ initializeApp }, A, F] = mods;
  const app = initializeApp(CFG);
  const auth = A.getAuth(app);
  let db;
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
  catch (e) { db = F.getFirestore(app); }
  A.getRedirectResult(auth).catch(e => showAuthErr(e));

  let user = null, me = '', hid = null, house = null, unsubs = [], synced = {}, syncedSettings = null, loaded = new Set(), state = 'init', lastErr = '';

  const H = () => F.doc(db, 'households', hid);
  const werr = e => {
    console.error(e);
    if (e && e.code === 'permission-denied') M.setSync('لا تملك صلاحية الكتابة في هذه الميزانية. تأكد أن بريدك مضاف إليها.', 1);
  };
  const status = md => {
    if (md.hasPendingWrites) M.setSync('بانتظار الإنترنت لإرسال آخر التعديلات…');
    else if (md.fromCache) M.setSync('غير متصل الآن. ستتزامن البيانات تلقائياً عند عودة الإنترنت.');
    else M.setSync('متزامن: ما يسجّله أي فرد يظهر عند الجميع فور اتصال جواله بالإنترنت.');
  };

  // ---------- panel ----------
  function draw() {
    let h = '';
    if (state === 'out') {
      h = `<p>سجّل الدخول بحساب Google لتصبح ميزانيتك مشتركة بين جوالك وجوالات أسرتك، وتظهر مصاريف كل واحد عند الآخر.</p>
        <div class="act"><button type="button" class="pri" data-a="in">تسجيل الدخول بحساب Google</button></div>`;
    } else if (state === 'look') {
      h = `<p class="mute">مسجّل باسم ${esc(me)}. جارٍ البحث عن ميزانيتكم المشتركة…</p>`;
    } else if (state === 'none') {
      h = `<p>مسجّل باسم <strong>${esc(me)}</strong>. لا توجد ميزانية مشتركة لهذا الحساب بعد.</p>
        <p class="mute">إن كنت أول من يبدأ: أنشئ الميزانية المشتركة من بيانات هذا الجوال، ثم أضف بريد زوجتك (أو أي فرد).<br>
        وإن أنشأها غيرك: اطلب منه إضافة بريدك ${esc(me)}، ثم اضغط «تحقّق مرة أخرى».</p>
        <div class="act"><button type="button" class="pri" data-a="create">أنشئ ميزانية مشتركة</button><button type="button" data-a="look">تحقّق مرة أخرى</button></div>
        <div class="act"><button type="button" data-a="out">خروج من الحساب</button></div>`;
    } else if (state === 'busy') {
      h = `<p class="mute">جارٍ إنشاء الميزانية المشتركة ورفع بيانات هذا الجوال…</p>`;
    } else if (state === 'in' && house) {
      const owner = house.owner === (user && user.uid);
      const emails = Array.isArray(house.emails) ? house.emails : [];
      h = `<p>ميزانية مشتركة بين:</p><div>${emails.map(e => `<div class="mem"><span>${esc(e)}${e === me ? ' (أنت)' : ''}</span>${owner && e !== me ? `<button type="button" data-a="rm" data-e="${esc(e)}" aria-label="إزالة ${esc(e)}">إزالة</button>` : ''}</div>`).join('')}</div>`;
      h += owner
        ? `<label class="fld">أضف فرداً ببريده في Gmail<input id="addEm" type="email" inputmode="email" autocomplete="off" placeholder="name@gmail.com" style="direction:ltr"></label>
           <div class="act"><button type="button" class="pri" data-a="add">أضف</button></div>
           <p class="mute">بعد إضافته: يثبّت التطبيق على جواله، ويسجّل الدخول بنفس البريد، فتظهر له الميزانية تلقائياً.</p>`
        : `<p class="mute">يضيف الأفرادَ صاحبُ الميزانية (${esc(emails[0] || '')}).</p>`;
      h += `<div class="act"><button type="button" data-a="out">خروج من الحساب</button></div>`;
    } else if (state === 'in') {
      h = '<p class="mute">جارٍ تحميل الميزانية المشتركة…</p>';
    }
    if (lastErr) h += `<p class="warnline">${esc(lastErr)}</p>`;
    box.innerHTML = h;
  }
  const setState = s => { state = s; draw(); };
  const showAuthErr = e => {
    const c = (e && e.code) || '';
    if (!c || c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return;
    lastErr = ({
      'auth/unauthorized-domain': 'عنوان التطبيق غير مضاف في Firebase: أضفه في Authentication ← Settings ← Authorized domains.',
      'auth/network-request-failed': 'لا يوجد اتصال بالإنترنت. حاول عند توفره.',
      'auth/operation-not-allowed': 'تسجيل الدخول بحساب Google غير مفعّل في مشروع Firebase.'
    })[c] || 'تعذّر تسجيل الدخول. إن تكرر ذلك، افتح التطبيق في متصفح Chrome وسجّل الدخول منه مرة واحدة.';
    draw();
  };

  box.addEventListener('click', async e => {
    const b = e.target.closest('button[data-a]');
    if (!b) return;
    const a = b.dataset.a;
    lastErr = '';
    if (a === 'in') {
      const p = new A.GoogleAuthProvider();
      p.setCustomParameters({ prompt: 'select_account' });
      try { await A.signInWithPopup(auth, p); }
      catch (err) {
        const c = (err && err.code) || '';
        if (c === 'auth/popup-blocked' || c === 'auth/operation-not-supported-in-this-environment') {
          try { await A.signInWithRedirect(auth, p); } catch (e2) { showAuthErr(e2); }
        } else showAuthErr(err);
      }
    } else if (a === 'out') {
      await A.signOut(auth).catch(() => {});
    } else if (a === 'look') {
      setState('look'); findHouse();
    } else if (a === 'create') {
      createHouse();
    } else if (a === 'add') {
      const inp = $('#addEm'), em = String(inp && inp.value || '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { lastErr = 'اكتب بريداً إلكترونياً صحيحاً.'; draw(); return; }
      if ((house.emails || []).includes(em)) { lastErr = 'هذا البريد مضاف من قبل.'; draw(); return; }
      if ((house.emails || []).length >= 8) { lastErr = 'وصلت إلى الحد الأقصى (8 أفراد).'; draw(); return; }
      b.disabled = true;
      try { await F.updateDoc(H(), { emails: F.arrayUnion(em) }); M.toast('أُضيف ' + esc(em) + '.'); }
      catch (err) { lastErr = 'تعذّرت الإضافة. تأكد من الاتصال بالإنترنت.'; draw(); }
    } else if (a === 'rm') {
      const em = b.dataset.e;
      if (b.dataset.ok !== '1') { b.dataset.ok = '1'; b.textContent = 'تأكيد الإزالة'; return; }
      try { await F.updateDoc(H(), { emails: F.arrayRemove(em) }); } catch (err) { lastErr = 'تعذّرت الإزالة.'; draw(); }
    }
  });

  // ---------- household ----------
  function stop() {
    unsubs.forEach(u => { try { u(); } catch (e) {} });
    unsubs = []; hid = null; house = null; synced = {}; syncedSettings = null; loaded = new Set();
    M.onPush = null; M.onView = null;
  }

  async function findHouse() {
    try {
      const snap = await F.getDocs(F.query(F.collection(db, 'households'), F.where('emails', 'array-contains', me)));
      if (snap.empty) { stop(); setState('none'); M.setSync('غير متزامن: هذا الحساب ليس في ميزانية مشتركة بعد.'); M.ready(); return; }
      const ids = snap.docs.map(d => d.id), stored = ls.get('masrofi.hid');
      join(ids.includes(stored) ? stored : ids[0]);
    } catch (e) {
      console.error(e);
      lastErr = 'تعذّر الوصول إلى الميزانية المشتركة. تحقق من الاتصال، ثم اضغط «تحقّق مرة أخرى».';
      setState('none'); M.ready();
    }
  }

  async function createHouse() {
    setState('busy');
    try {
      const ref = F.doc(F.collection(db, 'households'));
      await F.setDoc(ref, { owner: user.uid, emails: [me], created: F.serverTimestamp() });
      const docs = M.docs, ops = [];
      for (const k of Object.keys(docs)) {
        if (k === 'settings') { ops.push([F.doc(ref, 'meta', 'settings'), docs.settings]); continue; }
        if (!/^m\d{4}-\d{2}$/.test(k)) continue;
        ops.push([F.doc(ref, 'months', k), { cats: docs[k].cats, total: docs[k].total || 0 }]);
        for (const e of docs[k].exp) { if (!e.by) e.by = me; ops.push([F.doc(ref, 'exp', e.id), { ...e, m: k }]); }
      }
      for (let i = 0; i < ops.length; i += 400) {
        const b = F.writeBatch(db);
        ops.slice(i, i + 400).forEach(([r, d]) => b.set(r, d));
        await b.commit();
      }
      ls.set('masrofi.hid', ref.id);
      join(ref.id);
      M.toast('أُنشئت الميزانية المشتركة. أضف الآن بريد زوجتك.');
    } catch (e) {
      console.error(e);
      lastErr = 'تعذّر إنشاء الميزانية المشتركة. تأكد من الاتصال بالإنترنت ومن قواعد Firestore، ثم حاول مرة أخرى.';
      setState('none');
    }
  }

  function applyExp(snapDocs, keys) {
    const by = {};
    keys.forEach(k => by[k] = []);
    snapDocs.forEach(d => { const x = d.data(); if (x && by[x.m]) by[x.m].push({ ...x, id: d.id }); });
    const docs = M.docs;
    for (const k of keys) {
      const list = M.clean(k, { cats: [], exp: by[k] }).exp;
      if (!docs[k]) { if (!list.length) { loaded.add(k); continue; } docs[k] = M.blank(k); }
      docs[k].exp = list;
      const s = synced[k] || (synced[k] = { cats: null, exp: new Map() });
      s.exp = new Map(list.map(e => [e.id, canon(e)]));
      loaded.add(k);
    }
  }

  function join(id) {
    stop();
    hid = id;
    if (ls.get('masrofi.hid') !== id) {
      const cur = M.docs;
      if (Object.keys(cur).some(k => k[0] === 'm')) ls.set('masrofi.v1.beforeSync', JSON.stringify(cur));
      M.setDocs({});
      ls.set('masrofi.hid', id);
    }
    setState('in');
    M.onPush = push;
    M.onView = needMonth;

    unsubs.push(F.onSnapshot(H(), d => {
      if (!d.exists()) { stop(); setState('none'); return; }
      house = d.data();
      if (!(house.emails || []).includes(me)) { stop(); setState('none'); return; }
      setState('in');
    }, err => { console.error(err); stop(); lastErr = 'لم تعد عضواً في هذه الميزانية، أو تعذّر الوصول إليها.'; setState('none'); }));

    unsubs.push(F.onSnapshot(F.doc(H(), 'meta', 'settings'), d => {
      if (d.exists()) { M.docs.settings = M.clean('settings', d.data()); syncedSettings = canon(M.docs.settings); M.persist(); M.render(); }
      else if (M.docs.settings) push('settings');
    }, werr));

    let expOn = false;
    unsubs.push(F.onSnapshot(F.collection(H(), 'months'), snap => {
      const docs = M.docs;
      snap.docs.forEach(d => {
        const k = d.id;
        if (!/^m\d{4}-\d{2}$/.test(k)) return;
        const raw = d.data() || {}, cl = M.clean(k, { cats: raw.cats, exp: [], total: raw.total });
        docs[k] = { cats: cl.cats, exp: docs[k] ? docs[k].exp : [] };
        if (cl.total) docs[k].total = cl.total;
        (synced[k] || (synced[k] = { cats: null, exp: new Map() })).cats = canon({ cats: cl.cats, total: cl.total || 0 });
      });
      M.persist(); M.render(); M.ready();
      if (!expOn) {
        expOn = true;
        const now = new Date(), keys = [mkey(new Date(now.getFullYear(), now.getMonth() - 1, 1)), mkey(now)];
        unsubs.push(F.onSnapshot(F.query(F.collection(H(), 'exp'), F.where('m', 'in', keys)), { includeMetadataChanges: true }, s2 => {
          applyExp(s2.docs, keys);
          status(s2.metadata);
          M.persist(); M.render();
        }, werr));
        unsubs.push(F.onSnapshot(F.query(F.collection(H(), 'exp'), F.where('sn', '>=', 2)), s3 => {
          mergeSpread(s3.docs, keys);
          M.persist(); M.render();
        }, werr));
      }
    }, werr));
  }

  // مشتريات لعدة أشهر: تُجلب كلها مهما كان شهر شرائها، لأن أقساطها تُحسب في الأشهر التالية.
  const spreadSeen = {};
  function mergeSpread(snapDocs, mainKeys) {
    const by = {}, docs = M.docs;
    snapDocs.forEach(d => { const x = d.data(); if (!x || mainKeys.includes(x.m) || !/^m\d{4}-\d{2}$/.test(x.m || '')) return; (by[x.m] || (by[x.m] = [])).push({ ...x, id: d.id }); });
    for (const k of new Set([...Object.keys(by), ...Object.keys(spreadSeen)])) {
      const list = M.clean(k, { cats: [], exp: by[k] || [] }).exp, ids = new Set(list.map(e => e.id));
      if (!docs[k]) { if (!list.length) { delete spreadSeen[k]; continue; } docs[k] = M.blank(k); }
      const old = spreadSeen[k] || new Set();
      docs[k].exp = [...docs[k].exp.filter(e => !(e.sn > 1) || (!ids.has(e.id) && !old.has(e.id))), ...list];
      const s = synced[k] || (synced[k] = { cats: null, exp: new Map() });
      old.forEach(id => { if (!ids.has(id)) s.exp.delete(id); });
      list.forEach(e => s.exp.set(e.id, canon(e)));
      spreadSeen[k] = ids;
    }
  }

  function needMonth(k) {
    if (!hid || loaded.has(k)) return;
    loaded.add(k);
    F.getDocs(F.query(F.collection(H(), 'exp'), F.where('m', '==', k)))
      .then(snap => { applyExp(snap.docs, [k]); M.persist(); M.render(); })
      .catch(e => { loaded.delete(k); werr(e); });
  }

  const elsewhere = (id, k) => Object.keys(M.docs).some(x => x !== k && x[0] === 'm' && M.docs[x].exp.some(e => e.id === id));

  function push(k) {
    if (!hid) return;
    if (k === 'settings') {
      const st = M.docs.settings;
      if (!st) return;
      const c = canon(st);
      if (c === syncedSettings) return;
      syncedSettings = c;
      F.setDoc(F.doc(H(), 'meta', 'settings'), st).catch(werr);
      return;
    }
    const m = M.docs[k];
    if (!m || !/^m\d{4}-\d{2}$/.test(k)) return;
    const s = synced[k] || (synced[k] = { cats: null, exp: new Map() });
    const meta = { cats: m.cats, total: m.total || 0 }, cc = canon(meta);
    if (cc !== s.cats) { s.cats = cc; F.setDoc(F.doc(H(), 'months', k), meta).catch(werr); }
    const ids = new Set();
    for (const e of m.exp) {
      ids.add(e.id);
      if (!e.by) e.by = me;
      const c = canon(e);
      if (s.exp.get(e.id) !== c) { s.exp.set(e.id, c); F.setDoc(F.doc(H(), 'exp', e.id), { ...e, m: k }).catch(werr); }
    }
    for (const id of [...s.exp.keys()]) {
      if (ids.has(id)) continue;
      s.exp.delete(id);
      if (!elsewhere(id, k)) F.deleteDoc(F.doc(H(), 'exp', id)).catch(werr);
    }
    M.persist();
  }

  // ---------- auth ----------
  A.onAuthStateChanged(auth, u => {
    user = u;
    if (!u) {
      stop(); me = ''; M.me = '';
      setState('out');
      M.setSync('تُحفظ البيانات على هذا الجوال فقط. سجّل الدخول في «المزامنة العائلية» لمشاركتها.');
      M.ready(); M.render();
      return;
    }
    me = String(u.email || '').toLowerCase();
    M.me = me;
    setState('look');
    findHouse();
  });
}
