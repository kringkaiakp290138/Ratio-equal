/* =========================================================
   หน้าเกมนักเรียน: โหมดเดี่ยว (บอท) + ออนไลน์ (Firebase) + Gamification
   ========================================================= */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const C = window.RatioCards, E = window.RatioEngine;
  const D = () => E.deck(G.state);   // สำรับของเกมปัจจุบัน (สุ่มใหม่ทุกเกม)
  const LV_TH = { easy: 'ง่าย', medium: 'ปานกลาง', hard: 'ยาก' };
  const BOT_NAMES = ['บอทกล้วย', 'บอทมะม่วง', 'บอทมังคุด', 'บอทแตงโม', 'บอทส้มโอ', 'บอทลำไย'];
  const TIMERS = [[0, 'ไม่จับเวลา'], [15, '15 วินาที'], [20, '20 วินาที'], [30, '30 วินาที'], [45, '45 วินาที'], [60, '60 วินาที']];
  const MAX_SEATS = 6;
  const I = n => `<i class="ico i-${n}"></i>`;   // ไอคอนเส้นแบน (css/icons.css)
  // ข้อความที่ต้อง escape แต่มีไอคอน: เขียน {bolt} {fire} ในข้อความ แล้วแปลงเป็นไอคอนหลัง escape
  // (รองรับข้อมูลเก่าที่เก็บไว้ในเครื่องซึ่งมีแท็ก <i class="ico i-…"></i> ติดมาด้วย)
  const icoText = t => esc(String(t).replace(/<i class="ico i-([a-z]+)"><\/i>/g, '{$1}')).replace(/\{([a-z]+)\}/g, (m, n) => /^(bolt|fire)$/.test(n) ? I(n) : m);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------------- Firebase ---------------- */
  let db = null, auth = null, uid = null, serverOffset = 0, online = false;
  const nowMs = () => Date.now() + (G.mode === 'online' ? serverOffset : 0);

  function setNet(ok, msg) {
    online = ok;
    const el = $('#netStatus');
    el.classList.toggle('on', ok);
    el.innerHTML = `<span class="dot"></span><span>${esc(msg)}</span>`;
    ['#bCreate', '#bJoin'].forEach(s => { $(s).disabled = !ok; });
  }

  function initFirebase() {
    const cfg = window.FIREBASE_CONFIG || {};
    if (!cfg.apiKey || !cfg.databaseURL || typeof firebase === 'undefined') {
      setNet(false, 'ยังไม่ได้ตั้งค่า Firebase — เล่นเดี่ยวกับบอทได้อย่างเดียว');
      return;
    }
    try {
      firebase.initializeApp(cfg);
      auth = firebase.auth(); db = firebase.database();
    } catch (e) { setNet(false, 'ตั้งค่า Firebase ไม่ถูกต้อง: ' + e.message); return; }
    db.ref('.info/serverTimeOffset').on('value', s => { serverOffset = s.val() || 0; });
    setNet(false, 'กำลังเชื่อมต่อ…');
    // จดจำการเข้าสู่ระบบไว้ในเครื่อง (เปิดแอปครั้งหน้ายังเข้าสู่ระบบอยู่ จนกว่าจะกดออกจากระบบ)
    try { if (firebase.auth.Auth) auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => { }); } catch (e) { }
    auth.onAuthStateChanged(u => {
      if (!u) {
        auth.signInAnonymously().catch(e => setNet(false, 'เชื่อมต่อไม่ได้: ' + e.message));
        return;
      }
      uid = u.uid;
      setNet(true, 'ออนไลน์แล้ว — เล่นกับเพื่อนต่างเครื่องได้');
      db.ref('config').on('value', c => { const v = c.val() || {}; CFG.soloCap = (typeof v.soloCap === 'number') ? v.soloCap : 300; });
      handleAccount(u).then(checkPendingRoom);
    });
  }

  /* ---------------- โปรไฟล์ / Gamification ---------------- */
  const TITLES = ['ผู้ฝึกหัด', 'นักจับคู่', 'นักเทียบส่วน', 'นักย่อส่วน', 'นักคูณไขว้', 'ยอดนักอัตราส่วน', 'เซียนอัตราส่วน', 'ปรมาจารย์อัตราส่วน'];
  const BADGES = [
    { id: 'first', ic: '🎯', name: 'ก้าวแรก', desc: 'ลงการ์ดถูกครั้งแรก', t: p => p.correct >= 1 },
    { id: 'streak5', ic: '🔥', name: 'ไฟลุก', desc: 'ลงถูกติดกัน 5 ครั้งในเกมเดียว', t: (p, c) => c.st.best >= 5 },
    { id: 'perfect', ic: '💎', name: 'ไร้ที่ติ', desc: 'ลงหมดมือโดยไม่วางผิดเลย', t: (p, c) => c.out && c.st.wrong === 0 },
    { id: 'speed', ic: '⚡', name: 'สายฟ้า', desc: 'ลงถูกภายใน 3 วินาที 5 ครั้งในเกมเดียว', t: (p, c) => c.st.fast >= 5 },
    { id: 'win1', ic: '🏆', name: 'แชมป์ครั้งแรก', desc: 'ได้อันดับ 1 ครั้งแรก', t: p => p.wins >= 1 },
    { id: 'hardbot', ic: '🤖', name: 'ปราบบอทยาก', desc: 'ได้อันดับ 1 ในเกมที่มีบอทระดับยาก', t: (p, c) => c.rank === 1 && c.hard },
    { id: 'pic20', ic: '🖼️', name: 'ตาไว', desc: 'ลงการ์ดภาพถูกสะสม 20 ใบ', t: p => p.pic >= 20 },
    { id: 'games10', ic: '🎮', name: 'ขาประจำ', desc: 'เล่นครบ 10 เกม', t: p => p.games >= 10 },
    { id: 'correct100', ic: '🎓', name: 'เซียนอัตราส่วน', desc: 'ลงการ์ดถูกสะสม 100 ใบ', t: p => p.correct >= 100 },
    { id: 'win10', ic: '👑', name: 'ราชาอัตราส่วน', desc: 'ได้อันดับ 1 สะสม 10 ครั้ง', t: p => p.wins >= 10 }
  ];
  /* ---------- บัญชีผู้เล่น (สมัครเอง) ----------
     ใช้ระบบอีเมล/รหัสผ่านของ Firebase โดยสร้าง "อีเมลภายใน" จากชื่อผู้เล่น (นักเรียนไม่ต้องมีอีเมลจริง)
     ข้อมูลผู้เล่นเก็บที่ profiles/<รหัสจากชื่อผู้เล่น> → ถ้าครูลบบัญชีให้สมัครใหม่ด้วยชื่อเดิม XP เดิมยังอยู่ */
  const PLAYER_DOMAIN = 'players.ratio-equal.app';
  const PREFIXES = ['เด็กชาย', 'เด็กหญิง', 'นาย', 'นางสาว'];
  const DEF = () => ({ type: '', player: '', prefix: '', fullname: '', cls: '', clsId: '', xp: 0, games: 0, wins: 0, correct: 0, wrong: 0, pic: 0, badges: {}, soloDay: '', soloXp: 0 });
  let ACC = null;            // { key } เมื่อเข้าสู่ระบบด้วยบัญชีผู้เล่น / null = ผู้เยี่ยมชม (เล่นได้ แต่ไม่ได้ XP)
  let P = DEF();
  let guestName = localStorage.getItem('er_guest') || '';
  let lgTab = null;   // แถบเข้าสู่ระบบ/สมัคร: ยังไม่เลือก = ซ่อนช่องกรอกทั้งหมด
  let registering = false;   // กันไม่ให้ตัวโหลดข้อมูลเขียนทับข้อมูลระหว่างสมัคร
  const CFG = { soloCap: 300 };
  const isStudent = () => !!(ACC && db && uid);   // มีบัญชีผู้เล่น (นักเรียนหรือบุคคลทั่วไป)
  const myName = () => ACC ? (P.player || localStorage.getItem('er_player') || 'ผู้เล่น') : guestName;
  const normName = n => String(n || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
  async function nameKey(n) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normName(n)));
    return [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 40);
  }
  const emailOf = key => `p${key}@${PLAYER_DOMAIN}`;
  const keyOfEmail = e => { const m = /^p([0-9a-f]{40})@(.+)$/.exec(e || ''); return m && m[2] === PLAYER_DOMAIN ? m[1] : null; };
  function levelOf(xp) {
    let lv = 1;
    while (xp >= 50 * lv * (lv + 1)) lv++;
    const base = 50 * (lv - 1) * lv, next = 50 * lv * (lv + 1);
    return { lv, base, next, title: TITLES[Math.min(lv - 1, TITLES.length - 1)], pct: (xp - base) / (next - base) };
  }
  const bkkDay = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);

  async function handleAccount(u) {
    const key = keyOfEmail(u.email);
    if (key) { ACC = { key }; if (!registering) await loadRemoteProfile(); }
    else { ACC = null; P = DEF(); renderProfile(); }
  }
  async function loadRemoteProfile() {
    if (!ACC) return;
    try {
      const r = (await db.ref('profiles/' + ACC.key).get()).val();
      P = Object.assign(DEF(), r || {});
      P.badges = (r && r.badges) || {};
      if (!P.player) P.player = localStorage.getItem('er_player') || '';
    } catch (e) { console.warn(e); }
    renderProfile();
  }
  function authMsg(e) {
    const c = (e && e.code) || '';
    if (c === 'auth/email-already-in-use') return 'ชื่อผู้เล่นนี้มีคนใช้แล้ว ลองชื่ออื่น';
    if (c === 'auth/weak-password') return 'รหัสผ่านต้องมีอย่างน้อย 6 ตัว';
    if (/wrong-password|user-not-found|invalid-credential|invalid-login-credentials/.test(c)) return 'ชื่อผู้เล่นหรือรหัสผ่านไม่ถูกต้อง';
    if (c === 'auth/too-many-requests') return 'ลองผิดหลายครั้งเกินไป รอสักครู่แล้วลองใหม่';
    if (c === 'auth/operation-not-allowed' || c === 'auth/admin-restricted-operation') return 'ระบบสมัครยังไม่เปิด (ครูต้องเปิด Email/Password ใน Firebase)';
    return (e && e.message) || 'เกิดข้อผิดพลาด';
  }
  async function doRegister(type) {
    if (!db || !auth) return toast('ยังเชื่อมต่อ Firebase ไม่ได้', 'bad');
    const v = id => ($('#' + id) ? $('#' + id).value.trim() : '');
    const player = v('rgName'), pw = $('#rgPw').value, pw2 = $('#rgPw2').value;
    if (player.length < 2 || player.length > 20) return toast('ชื่อผู้เล่นยาว 2–20 ตัวอักษร', 'bad');
    let prefix = '', fullname = '', clsId = '', cls = '';
    if (type === 'student') {
      prefix = v('rgPrefix'); fullname = v('rgFull'); clsId = v('rgCls');
      if (!prefix) return toast('เลือกคำนำหน้า', 'bad');
      if (fullname.length < 3) return toast('พิมพ์ชื่อ-สกุลให้ครบ', 'bad');
      if (!clsId) return toast('เลือกห้องเรียน', 'bad');
      cls = $('#rgCls').selectedOptions[0].textContent;
    }
    if (pw.length < 6) return toast('รหัสผ่านต้องมีอย่างน้อย 6 ตัว', 'bad');
    if (pw !== pw2) return toast('ยืนยันรหัสผ่านไม่ตรงกัน', 'bad');
    registering = true;
    try {
      const key = await nameKey(player);
      localStorage.setItem('er_player', player);
      await auth.createUserWithEmailAndPassword(emailOf(key), pw);
      ACC = { key };
      const old = (await db.ref('profiles/' + key).get()).val() || {};   // เคยมีข้อมูล (ครูลบบัญชีให้สมัครใหม่) → XP เดิมยังอยู่
      P = Object.assign(DEF(), old, { type, player, prefix, fullname, cls, clsId });
      P.badges = old.badges || {};
      await pushProfile();
      renderProfile();
      lgTab = null;
      toast(`สมัครสำเร็จ ยินดีต้อนรับ ${esc(player)} ${I('spark')}`, 'ok');
      setTimeout(checkPendingRoom, 300);
    } catch (e) { toast(esc(authMsg(e)), 'bad'); }
    finally { registering = false; }
  }
  async function doLogin() {
    if (!db || !auth) return toast('ยังเชื่อมต่อ Firebase ไม่ได้', 'bad');
    const player = $('#lgName').value.trim(), pw = $('#lgPw').value;
    if (!player || !pw) return toast('พิมพ์ชื่อผู้เล่นและรหัสผ่าน', 'bad');
    try {
      const key = await nameKey(player);
      localStorage.setItem('er_player', player);
      await auth.signInWithEmailAndPassword(emailOf(key), pw);
      toast(`${I('user')} สวัสดี ${esc(player)}`, 'ok');
    } catch (e) { toast(esc(authMsg(e)), 'bad'); }
  }
  async function doLogout() {
    ACC = null; P = DEF(); lgTab = null;
    try { await auth.signOut(); } catch (e) { }
    renderProfile();
  }
  async function pushProfile() {
    if (!isStudent()) return;
    const data = {
      type: P.type || 'general', player: P.player || myName(), prefix: P.prefix || '', fullname: P.fullname || '', cls: P.cls || '', clsId: P.clsId || '',
      xp: P.xp, level: levelOf(P.xp).lv, games: P.games, wins: P.wins, correct: P.correct, wrong: P.wrong, pic: P.pic,
      badges: P.badges, soloDay: P.soloDay || '', soloXp: P.soloXp || 0, updatedAt: firebase.database.ServerValue.TIMESTAMP
    };
    try { await db.ref('profiles/' + ACC.key).set(data); }
    catch (e) { console.warn('save profile', e); toast('บันทึก XP ไม่สำเร็จ ลองเข้าสู่ระบบใหม่', 'bad'); }
  }
  /* ช่องชื่อผู้เล่น/รหัสผ่าน: ไม่ให้เบราว์เซอร์จำหรือเติมให้อัตโนมัติ
     ช่องรหัสผ่านใช้ช่องข้อความที่ซ่อนตัวอักษรด้วย CSS (เบราว์เซอร์จึงไม่ถามบันทึกรหัส)
     ถ้าเบราว์เซอร์ไม่รองรับการซ่อนด้วย CSS จะใช้ช่องรหัสผ่านปกติแทน */
  const PW_MASK = !!(window.CSS && CSS.supports && CSS.supports('-webkit-text-security', 'disc'));
  const NO_FILL = 'autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore data-form-type="other"';
  const nameInput = (id, ph) => `<input id="${id}" name="${id}-${Date.now() % 1e5}" maxlength="20" placeholder="${ph}" ${NO_FILL}>`;
  const pwInput = (id, ph) => `<input id="${id}" name="${id}-${Date.now() % 1e5}" type="${PW_MASK ? 'text' : 'password'}" class="${PW_MASK ? 'pwmask' : ''}" maxlength="40" placeholder="${ph}" ${PW_MASK ? NO_FILL : 'autocomplete="new-password"'}>`;
  async function renderProfile() {
    const lb = $('#loginBox'), gb = $('#guestBox');
    if (isStudent()) {
      lb.classList.add('hide'); gb.classList.add('hide');
      const L = levelOf(P.xp);
      const got = BADGES.filter(b => P.badges[b.id]).map(b => b.ic).join('');
      const who = P.type === 'student' ? `${esc(P.prefix)}${esc(P.fullname)} · ${esc(P.cls)}` : 'บุคคลทั่วไป';
      $('#profileCard').innerHTML = `
        <div class="who"><span>${I('user')} <b>${esc(P.player)}</b> <span class="mut">(${who})</span></span><button class="btn gh sm" id="bLogout">ออกจากระบบ</button></div>
        <div class="top"><div class="lvbadge">${L.lv}</div>
          <div class="meta"><div class="ttl">เลเวล ${L.lv} · ${L.title}</div>
            <div class="xpbar"><i style="width:${Math.round(L.pct * 100)}%"></i></div>
            <div class="nums"><span>${P.xp} XP</span><span>อีก ${L.next - P.xp} XP เลเวลถัดไป</span></div></div></div>
        <div class="bdg">${got || '<span class="mut" style="font-size:.85rem">ยังไม่มีเหรียญ — ลองเล่นเกมแรกเลย!</span>'}</div>`;
      $('#bLogout').onclick = doLogout;
      return;
    }
    gb.classList.remove('hide');
    $('#profileCard').innerHTML = `<div class="mut" style="font-size:.9rem">${I('user')} เล่นแบบ<b>ผู้เยี่ยมชม</b> — เล่นได้ทุกโหมด แต่ไม่ได้ XP และเหรียญ</div>`;
    if (!db || !uid) { lb.classList.add('hide'); return; }
    lb.classList.remove('hide');
    let clsOpts = '';
    if (lgTab === 'student') {
      try {
        const cl = (await db.ref('classes').get()).val() || {};
        const ids = Object.keys(cl).sort((a, b) => String(cl[a].name).localeCompare(String(cl[b].name), 'th'));
        clsOpts = ids.length ? '<option value="">— เลือกห้อง —</option>' + ids.map(id => `<option value="${esc(id)}">${esc(cl[id].name)}</option>`).join('')
          : '<option value="">— ยังไม่มีรายชื่อห้อง (แจ้งครู) —</option>';
      } catch (e) { clsOpts = '<option value="">— โหลดรายชื่อห้องไม่ได้ —</option>'; }
    }
    const tab = (k, t) => `<button class="lgtab ${lgTab === k ? 'on' : ''}" data-lt="${k}">${t}</button>`;
    const pwRows = `${pwInput('rgPw', 'ตั้งรหัสผ่าน (อย่างน้อย 6 ตัว)')}
      ${pwInput('rgPw2', 'พิมพ์รหัสผ่านอีกครั้ง')}`;
    let pane = '';
    if (lgTab === 'login') pane = `<div class="lgform">
        ${nameInput('lgName', 'ชื่อผู้เล่น')}
        ${pwInput('lgPw', 'รหัสผ่าน')}
        <button class="btn" id="lgGo">เข้าสู่ระบบ</button>
        <div class="mut" style="font-size:.8rem;margin-top:2px">ลืมรหัสผ่าน: แจ้งครูให้ลบบัญชี แล้วสมัครใหม่ด้วยชื่อผู้เล่นเดิม XP เดิมยังอยู่</div></div>`;
    else if (lgTab === 'student') pane = `<div class="lgform">
        ${nameInput('rgName', 'ชื่อผู้เล่น (ใช้เข้าสู่ระบบและแสดงในเกม)')}
        <div class="lg2"><select id="rgPrefix"><option value="">คำนำหน้า</option>${PREFIXES.map(x => `<option>${x}</option>`).join('')}</select>
          <input id="rgFull" maxlength="60" placeholder="ชื่อ-สกุล"></div>
        <select id="rgCls">${clsOpts}</select>
        ${pwRows}
        <button class="btn" id="rgGo">สมัครสมาชิก (นักเรียน)</button></div>`;
    else if (lgTab === 'general') pane = `<div class="lgform">
        ${nameInput('rgName', 'ชื่อผู้เล่น (ใช้เข้าสู่ระบบและแสดงในเกม)')}
        ${pwRows}
        <button class="btn" id="rgGo">สมัครสมาชิก (บุคคลทั่วไป)</button></div>`;
    lb.innerHTML = `<div class="lgtitle">${I('lock')} เข้าสู่ระบบเพื่อสะสม XP และเหรียญ</div>
      <div class="lgtabs">${tab('login', 'เข้าสู่ระบบ')}${tab('student', 'สมัคร (นักเรียน)')}${tab('general', 'สมัคร (บุคคลทั่วไป)')}</div>${pane}`;
    // กดแถบเพื่อเปิดช่องกรอก · กดแถบเดิมซ้ำเพื่อปิด
    $$('[data-lt]').forEach(b => { b.onclick = () => { lgTab = lgTab === b.dataset.lt ? null : b.dataset.lt; renderProfile(); }; });
    if (!lgTab) return;
    if (lgTab === 'login') {
      $('#lgGo').onclick = doLogin;
      $('#lgPw').onkeydown = e => { if (e.key === 'Enter') doLogin(); };
    } else {
      $('#rgGo').onclick = () => doRegister(lgTab);
    }
  }

  // ---------- แมตช์ (หลายเกม หมุนคนเริ่ม) ----------
  const arrO = x => x == null ? [] : Array.isArray(x) ? x : Object.keys(x).sort((p, q) => p - q).map(k => x[k]);
  const curMatch = () => G.mode === 'solo' ? (G.soloMatch || null) : (G.mode === 'online' && G.room && G.room.match) ? G.room.match : null;
  // เกมทั้งหมดในแมตช์จนถึงเกมปัจจุบัน → [{final:[], stats:[]}]
  function matchGames(M, s) {
    const res = arrO(M.results).slice(0, M.k).map(r => ({ final: arrO(r.final), stats: arrO(r.stats) }));
    res.push({ final: s.final, stats: s.stats });
    return res;
  }
  function matchStanding(M, s) {
    const n = s.seats.length, games = matchGames(M, s);
    const tot = Array(n).fill(0), piles = Array(n).fill(0);
    games.forEach(g => g.final.forEach((f, i) => { tot[i] += (f && f.total) || 0; piles[i] += (f && f.piles) || 0; }));
    const better = (a, b) => tot[a] > tot[b] || (tot[a] === tot[b] && piles[a] > piles[b]);
    const ranks = tot.map((_, i) => 1 + tot.filter((__, j) => better(j, i)).length);
    const order = tot.map((_, i) => i).sort((a, b) => ranks[a] - ranks[b] || a - b);
    return { tot, piles, ranks, order, games };
  }

  // ตัวคูณ XP: เฉลี่ยจากคู่แข่งทุกคน (บอทง่าย ×0.5 ปานกลาง ×1 ยาก ×1.5 เพื่อนจริง ×2)
  const BOT_MULT = { easy: 0.5, medium: 1, hard: 1.5 };
  function xpMultiplier(seats, mySeat) {
    const opp = seats.filter((_, i) => i !== mySeat);
    if (!opp.length) return 1;
    return opp.reduce((a, x) => a + (x.bot ? (BOT_MULT[x.level] || 1) : 2), 0) / opp.length;
  }

  // ให้ XP + เหรียญ: เกมเดียว = ตอนจบเกม / แมตช์ = ครั้งเดียวตอนจบแมตช์ · ผู้เยี่ยมชมไม่ได้ XP
  function awardIfNeeded(s) {
    const seat = G.mySeat;
    if (seat < 0 || s.phase !== 'ended') return null;
    const M = curMatch();
    if (M && M.k < M.n - 1) return null;
    const key = 'er_aw_' + (M ? M.id : s.gid);
    if (G.myAward && G.myAward.key === key) return null;
    if (!isStudent()) { G.myAward = { key, guest: true }; return G.myAward; }
    const old = localStorage.getItem(key + '_' + ACC.key);
    if (old) { G.myAward = JSON.parse(old); return null; }
    const n = s.seats.length;
    let st, rank, out;
    if (M) {
      const ms = matchStanding(M, s);
      st = { correct: 0, wrong: 0, fast: 0, best: 0, pic: 0 };
      ms.games.forEach(g => {
        const x = g.stats[seat] || {};
        st.correct += x.correct || 0; st.wrong += x.wrong || 0; st.fast += x.fast || 0; st.pic += x.pic || 0;
        st.best = Math.max(st.best, x.best || 0);
      });
      rank = ms.ranks[seat];
      out = ms.games.some(g => g.final[seat] && g.final[seat].left === 0);
    } else {
      st = s.stats[seat]; rank = s.ranks[seat] || n; out = s.hands[seat].length === 0;
    }
    const parts = [
      ['ลงถูก ' + st.correct + ' ใบ × 10', st.correct * 10],
      ['ลงเร็ว {bolt} ' + st.fast + ' ครั้ง × 5', st.fast * 5],          // {ชื่อ} = ไอคอน (แปลงตอนแสดงผล)
      ['ถูกติดกันสูงสุด {fire} ' + st.best + ' ครั้ง', st.best >= 3 ? st.best * 2 : 0],
      [(M ? 'โบนัสอันดับแมตช์ที่ ' : 'โบนัสอันดับที่ ') + rank, rank === 1 ? 50 : rank === 2 ? 30 : rank === 3 ? 20 : 10]
    ];
    const base = parts.reduce((a, b) => a + b[1], 0);
    const mult = xpMultiplier(s.seats, seat);
    let xp = Math.round(base * mult);
    const notes = [`ตัวคูณคู่แข่ง ×${+mult.toFixed(2)} (${base} → ${xp})`];
    const botOnly = s.seats.every((x, i) => i === seat || x.bot);
    if (botOnly) {
      const today = bkkDay();
      if (P.soloDay !== today) { P.soloDay = today; P.soloXp = 0; }
      const remain = Math.max(0, (CFG.soloCap || 0) - (P.soloXp || 0));
      if (xp > remain) { notes.push(`เพดาน XP เล่นกับบอทวันนี้ ${CFG.soloCap} XP (ได้เพิ่มอีก ${remain})`); xp = remain; }
      P.soloXp = (P.soloXp || 0) + xp;
    }
    const before = levelOf(P.xp).lv;
    P.xp += xp; P.games++; if (rank === 1) P.wins++;
    P.correct += st.correct; P.wrong += st.wrong; P.pic += st.pic;
    const ctx = { st, rank, n, out, hard: s.seats.some(x => x.bot && x.level === 'hard') };
    const nb = BADGES.filter(b => !P.badges[b.id] && b.t(P, ctx));
    nb.forEach(b => { P.badges[b.id] = true; });
    const after = levelOf(P.xp).lv;
    G.myAward = { key, xp, parts, notes, rank, badges: nb.map(b => b.ic + ' ' + b.name), levelUp: after > before ? after : 0 };
    try { localStorage.setItem(key + '_' + ACC.key, JSON.stringify(G.myAward)); } catch (e) { }
    pushProfile(); renderProfile();
    return G.myAward;
  }

  // บันทึกความเข้าใจผิดให้ครูดู (เฉพาะเมื่อเชื่อมต่อ Firebase)
  function logMistake(card, top, type) {
    if (!db || !uid || type == null) return;
    try {
      const d = D(), x = d.byId(card), y = d.byId(top);
      db.ref('mistakes').push({
        uid, sid: isStudent() ? ACC.key : '', cls: isStudent() ? (P.type === 'student' ? P.cls : 'บุคคลทั่วไป') : 'ผู้เยี่ยมชม',
        full: isStudent() && P.type === 'student' ? `${P.prefix}${P.fullname}` : '',
        name: myName() || 'ไม่ระบุชื่อ', type, card: `${x.a}:${x.b}`, pile: `${y.a}:${y.b}`,
        pic: !!(x.pic || y.pic), mode: G.mode || '', room: G.code || '',
        at: firebase.database.ServerValue.TIMESTAMP
      }).catch(e => console.warn('log mistake', e));
    } catch (e) { console.warn(e); }
  }

  /* ---------------- เสียง ---------------- */
  const Snd = {
    on: localStorage.getItem('er_snd') !== '0', ctx: null,
    t(f, d, type, v, when) {
      if (!this.on) return;
      try {
        this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
        const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + (when || 0);
        o.type = type || 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(v || .12, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + (d || .12));
        o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + (d || .12) + .02);
      } catch (e) { }
    },
    ok() { this.t(660, .1); this.t(880, .16, 'sine', .12, .09); },
    bad() { this.t(220, .28, 'square', .05); },
    turn() { this.t(520, .08); this.t(780, .12, 'sine', .1, .08); },
    tick() { this.t(1000, .04, 'square', .03); },
    card() { this.t(320, .05, 'triangle', .06); },
    win() { [523, 659, 784, 1046].forEach((f, i) => this.t(f, .2, 'triangle', .12, i * .12)); }
  };

  /* ---------------- UI helpers ---------------- */
  function show(id) { $$('.screen').forEach(s => s.classList.toggle('on', s.id === id)); if (id === 'sGame') fitBoard(); }
  function toast(msg, cls) {
    const t = document.createElement('div');
    t.className = 'toast ' + (cls || ''); t.innerHTML = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), 2600);
    while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
  }
  function openModal(html) { $('#mbox').innerHTML = html; $('#modal').classList.add('on'); }
  function closeModal() { $('#modal').classList.remove('on'); if (G.paused) resumeGame(); }
  $('#modal').addEventListener('click', e => {
    if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal();
  });
  function floatText(txt, x, y, color) {
    const d = document.createElement('div');
    d.className = 'fxp'; d.innerHTML = txt; d.style.left = x + 'px'; d.style.top = y + 'px';
    if (color) d.style.color = color;
    document.body.appendChild(d); setTimeout(() => d.remove(), 1300);
  }
  function confetti() {
    const cols = ['#ff7a1a', '#ffc85a', '#3f8cff', '#9b6bff', '#4fdc8f'];
    for (let i = 0; i < 70; i++) {
      const c = document.createElement('div');
      c.className = 'confetti';
      c.style.left = Math.random() * 100 + 'vw';
      c.style.background = cols[i % cols.length];
      c.style.animationDuration = (1.8 + Math.random() * 1.6) + 's';
      c.style.animationDelay = Math.random() * .5 + 's';
      document.body.appendChild(c); setTimeout(() => c.remove(), 4200);
    }
  }
  function ensureName() {
    if (isStudent()) return true;
    const n = $('#inName').value.trim();
    if (!n) { toast('เข้าสู่ระบบ หรือพิมพ์ชื่อผู้เยี่ยมชมก่อน', 'bad'); $('#inName').focus(); return false; }
    guestName = n; try { localStorage.setItem('er_guest', n); } catch (e) { }
    return true;
  }
  function pilesOptions(sel) { let h = ''; for (let v = E.PILES_MIN; v <= E.PILES; v++) h += `<option value="${v}" ${v === sel ? 'selected' : ''}>${v} ใบ${v === E.PILES_DEF ? ' (ค่าเริ่มต้น)' : ''}</option>`; return h; }
  function collectOptions(sel) { let h = ''; for (let v = E.COLLECT_MIN; v <= E.COLLECT_MAX; v++) h += `<option value="${v}" ${v === sel ? 'selected' : ''}>ครบ ${v} ใบ${v === E.COLLECT ? ' (ค่าเริ่มต้น)' : ''}</option>`; return h; }
  function chalOptions(sel) { return [[0, 'ปิด (ค่าเริ่มต้น)']].concat(E.CHAL_SECS.map(v => [v, `เปิด · กดท้าทายได้ภายใน ${v} วินาที`])).map(([v, t]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${t}</option>`).join(''); }
  function timerOptions(sel) { return TIMERS.map(([v, t]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${t}</option>`).join(''); }

  /* ---------------- สถานะเกม ---------------- */
  const G = {
    mode: null, state: null, mySeat: -1, selected: null, busy: false,
    code: null, room: null, roomRef: null, connRef: null, soloCfg: null,
    lastSeq: -1, lastTurnSeq: -1, gid: null, myAward: null, endShown: null, botSeq: -1, lastTick: -1
  };

  function isMyTurn() { const s = G.state; return !!s && s.phase === 'playing' && !s.pend && s.turn === G.mySeat; }

  // ทำ action: โหมดเดี่ยวทำในเครื่อง / ออนไลน์ใช้ transaction กันชนกัน
  function doAction(fn) {
    if (G.mode === 'solo') {
      const st = E.normalize(JSON.parse(JSON.stringify(G.state)));
      const out = fn(st);
      if (!out) return Promise.resolve(false);
      onState(E.normalize(JSON.parse(JSON.stringify(out))));
      return Promise.resolve(true);
    }
    if (!G.roomRef) return Promise.resolve(false);
    return G.roomRef.child('game').transaction(cur => {
      if (cur === null) return;
      const out = fn(E.normalize(cur));
      if (!out) return;
      return JSON.parse(JSON.stringify(out));
    }, null, false).then(r => r.committed).catch(e => { console.warn(e); return false; });
  }

  /* ---------------- โหมดเดี่ยว ---------------- */
  function soloSetup() {
    if (!ensureName()) return;
    openModal(`<h2>${I('robot')} เล่นเดี่ยวกับบอท</h2>
      <label>จำนวนบอท</label><select id="soBots">${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${n === 3 ? 'selected' : ''}>${n} ตัว (เล่น ${n + 1} คน)</option>`).join('')}</select>
      <label>ระดับบอท</label><select id="soLv"><option value="easy">ง่าย</option><option value="medium" selected>ปานกลาง</option><option value="hard">ยาก</option></select>
      <label>จับเวลาต่อตา</label><select id="soTm">${timerOptions(30)}</select>
      <label>จำนวนการ์ดหงายกลางวง</label><select id="soPiles">${pilesOptions(E.PILES_DEF)}</select>
      <label>เก็บกองได้เมื่อการ์ดในกอง</label><select id="soCol">${collectOptions(E.COLLECT)}</select>
      <label>โหมดท้าทาย (วางแล้วยังไม่เฉลย ผู้เล่นอื่นกดท้าทายได้)</label><select id="soChal">${chalOptions(0)}</select>
      <label>รูปแบบการเล่น</label><select id="soMode"><option value="single">เกมเดียว</option><option value="match">แมตช์: เล่นเท่าจำนวนผู้เล่น หมุนคนเริ่ม รวมแต้ม</option></select>
      <div class="acts"><button class="btn gh" data-close>ยกเลิก</button><button class="btn" id="soGo">${I('play')} เริ่มเกม</button></div>`);
    $('#soGo').onclick = () => {
      G.soloCfg = { bots: +$('#soBots').value, level: $('#soLv').value, timer: +$('#soTm').value, collect: +$('#soCol').value, piles: +$('#soPiles').value, chal: E.chalOf($('#soChal').value), match: $('#soMode').value === 'match' };
      closeModal(); startSolo();
    };
  }
  function startSolo() {
    const c = G.soloCfg;
    const seats = [{ id: 'me', name: myName(), bot: false, level: '' }];
    for (let i = 0; i < c.bots; i++) seats.push({ id: 'bot' + i, name: BOT_NAMES[i] + ' (' + LV_TH[c.level] + ')', bot: true, level: c.level });
    G.mode = 'solo'; G.mySeat = 0; resetGameLocal();
    G.soloMatch = c.match ? { id: 'solo' + Math.random().toString(36).slice(2, 10), n: seats.length, k: 0, seats, results: [] } : null;
    show('sGame');
    onState(E.normalize(E.newGame(seats, { turnTime: c.timer, collect: c.collect, piles: c.piles, chal: c.chal, now: Date.now(), start: 0 })));
  }
  function resetGameLocal() { G.state = null; G.selected = null; G.lastSeq = -1; G.lastTurnSeq = -1; G.gid = null; G.myAward = null; G.endShown = null; G.botSeq = -1; G.busy = false; G.paused = null; G.chalPlan = null; G.settleSent = null; }

  /* ---------------- โหมดออนไลน์ ---------------- */
  async function createRoom() {
    if (!ensureName()) return;
    if (!db || !uid) return toast('ยังเชื่อมต่อ Firebase ไม่ได้', 'bad');
    for (let i = 0; i < 8; i++) {
      const code = String(10000 + Math.floor(Math.random() * 90000));
      const now = Date.now() + serverOffset;
      try {
        const r = await db.ref('rooms/' + code).transaction(cur => {
          if (cur) return;
          return { host: uid, createdAt: now, status: 'lobby', settings: { turnTime: 30 }, members: { [uid]: { name: myName(), joinedAt: now, online: true, lv: levelOf(P.xp).lv } } };
        });
        if (r.committed) return enterRoom(code);
      } catch (e) { return toast('สร้างห้องไม่ได้: ' + esc(e.message), 'bad'); }
    }
    toast('สร้างห้องไม่สำเร็จ ลองใหม่อีกครั้ง', 'bad');
  }
  function joinPrompt() {
    if (!ensureName()) return;
    openModal(`<h2>${I('key')} เข้าห้องด้วยรหัส</h2>
      <input id="jCode" inputmode="numeric" maxlength="5" placeholder="รหัสห้อง 5 หลัก" style="font-size:1.6rem;text-align:center;letter-spacing:6px">
      <div class="acts"><button class="btn gh" data-close>ยกเลิก</button><button class="btn" id="jGo">เข้าห้อง</button></div>`);
    $('#jCode').focus();
    const go = () => { const c = $('#jCode').value.trim(); if (/^\d{5}$/.test(c)) { closeModal(); joinRoom(c); } else toast('รหัสห้องต้องเป็นตัวเลข 5 หลัก', 'bad'); };
    $('#jGo').onclick = go;
    $('#jCode').onkeydown = e => { if (e.key === 'Enter') go(); };
  }
  async function joinRoom(code) {
    if (!db || !uid) return toast('ยังเชื่อมต่อ Firebase ไม่ได้', 'bad');
    try {
      const room = (await db.ref('rooms/' + code).get()).val();
      if (!room) return toast('ไม่พบห้อง ' + code, 'bad');
      const members = room.members || {};
      const isMember = !!members[uid];
      if (room.game && !isMember) return toast('ห้องนี้เริ่มเกมไปแล้ว', 'bad');
      const count = Object.keys(members).length + Object.keys(room.bots || {}).length;
      if (!isMember && count >= MAX_SEATS) return toast('ห้องเต็มแล้ว (สูงสุด 6 คน)', 'bad');
      const me = { name: myName(), online: true, lv: levelOf(P.xp).lv };
      if (!isMember) me.joinedAt = Date.now() + serverOffset;
      await db.ref(`rooms/${code}/members/${uid}`).update(me);
      enterRoom(code);
    } catch (e) { toast('เข้าห้องไม่ได้: ' + esc(e.message), 'bad'); }
  }
  function enterRoom(code) {
    detachRoom();
    resetGameLocal();
    G.mode = 'online'; G.code = code;
    G.roomRef = db.ref('rooms/' + code);
    const onRef = G.roomRef.child(`members/${uid}/online`);
    G.connRef = db.ref('.info/connected');
    G.connRef.on('value', s => { if (s.val() === true) { onRef.onDisconnect().set(false); onRef.set(true); } });
    G.roomRef.on('value', onRoom);
    $('#lbCode').textContent = code;
    renderShare(code);
    show('sLobby');
  }

  /* ---------- QR + แชร์ลิงก์ชวนเพื่อนเข้าห้อง ---------- */
  const roomLink = code => location.origin + location.pathname + '?room=' + code;
  function renderShare(code) {
    const box = $('#lbQR');
    try {
      const qr = qrcode(0, 'M');
      qr.addData(roomLink(code));
      qr.make();
      box.innerHTML = qr.createSvgTag(4, 2);
    } catch (e) { box.innerHTML = '<div class="mut" style="padding:20px;text-align:center">สร้าง QR ไม่ได้</div>'; }
  }
  function copyLink() {
    const url = roomLink(G.code);
    const done = () => toast(I('copy') + ' คัดลอกลิงก์แล้ว ส่งให้เพื่อนได้เลย', 'ok');
    const manual = () => {
      openModal(`<h2>${I('copy')} คัดลอกลิงก์นี้</h2><p class="mut" style="margin:0 0 6px">กดค้างที่ลิงก์แล้วเลือกคัดลอก</p>
        <input id="cpLink" readonly value="${esc(url)}"><div class="acts"><button class="btn" data-close>ปิด</button></div>`);
      const i = $('#cpLink'); i.focus(); i.select();
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(done, manual);
    else manual();
  }
  async function shareLink() {
    const url = roomLink(G.code);
    if (navigator.share) {
      try { await navigator.share({ title: 'เกมการ์ดอัตราส่วนที่เท่ากัน', text: `มาเล่นด้วยกัน! เข้าห้อง ${G.code} ได้ที่ลิงก์นี้`, url }); }
      catch (e) { if (e && e.name !== 'AbortError') copyLink(); }
    } else copyLink();
  }
  // เปิดเกมจากลิงก์/QR ที่เพื่อนส่งมา (?room=รหัสห้อง)
  (function () {
    const q = new URLSearchParams(location.search).get('room');
    if (q && /^\d{5}$/.test(q)) { G.pendingRoom = q; try { history.replaceState(null, '', location.pathname); } catch (e) { } }
    const t = new URLSearchParams(location.search).get('tour');
    if (t && /^\d{6}$/.test(t)) { G.pendingTour = t; try { history.replaceState(null, '', location.pathname); } catch (e) { } }
    const w = new URLSearchParams(location.search).get('watch');
    if (w && /^\d{5}$/.test(w)) { G.pendingWatch = w; try { history.replaceState(null, '', location.pathname); } catch (e) { } }
  })();
  function checkPendingRoom() {
    if (db && uid && G.pendingWatch && !G.mode) { const w = G.pendingWatch; G.pendingWatch = null; watchRoom(w); return; }
    if (db && uid && G.pendingTour && !G.mode) { const t = G.pendingTour; G.pendingTour = null; openTour(t); return; }
    if (TOUR.T) { if (G.backToTour && isStudent() && !G.mode) { G.backToTour = false; show('sTour'); } renderTour(); }
    const code = G.pendingRoom;
    if (!code || !db || !uid || G.mode) return;
    if (isStudent()) { G.pendingRoom = null; closeModal(); joinRoom(code); return; }
    if (G.pendingAsked) return;
    G.pendingAsked = true;
    openModal(`<h2>${I('pad')} เพื่อนชวนเข้าห้อง ${esc(code)}</h2>
      <label for="pjName">เล่นแบบผู้เยี่ยมชม (ไม่ได้ XP) — พิมพ์ชื่อ</label>
      <input id="pjName" maxlength="24" placeholder="พิมพ์ชื่อ เช่น ต้น ม.1" value="${esc(guestName)}">
      <div class="acts"><button class="btn" id="pjGuest">เข้าห้องเลย</button></div>
      <div class="acts"><button class="btn gh" id="pjLogin">เข้าสู่ระบบ / สมัครก่อน (ได้ XP)</button></div>`);
    const go = () => {
      const n = $('#pjName').value.trim();
      if (!n) return toast('พิมพ์ชื่อก่อน', 'bad');
      guestName = n; $('#inName').value = n; try { localStorage.setItem('er_guest', n); } catch (e) { }
      G.pendingRoom = null; closeModal(); joinRoom(code);
    };
    $('#pjGuest').onclick = go;
    $('#pjName').onkeydown = e => { if (e.key === 'Enter') go(); };
    $('#pjLogin').onclick = () => { closeModal(); toast(`เข้าสู่ระบบหรือสมัครเสร็จแล้ว ระบบจะพาเข้าห้อง ${esc(code)} ให้อัตโนมัติ`); };
  }
  function detachRoom() {
    if (G.roomRef) { G.roomRef.off(); if (uid) G.roomRef.child(`members/${uid}/online`).onDisconnect().cancel(); }
    if (G.connRef) G.connRef.off();
    G.roomRef = null; G.connRef = null; G.room = null;
  }
  function onRoom(snap) {
    const room = snap.val();
    if (G.mode !== 'online') return;
    if (!room && G.spectate) { toast('ห้องนี้ถูกปิดแล้ว', 'bad'); exitWatch(); return; }
    if (!room) { toast('ห้องนี้ถูกปิดแล้ว', 'bad'); detachRoom(); G.mode = null; closeModal(); show('sHome'); return; }
    if (!G.spectate && (!room.members || !room.members[uid])) { toast('คุณออกจากห้องแล้ว'); detachRoom(); G.mode = null; closeModal(); show('sHome'); return; }
    G.room = room;
    if (room.game) {
      const s = E.normalize(room.game);
      G.mySeat = G.spectate ? -1 : s.seats.findIndex(x => x.id === uid);
      if (!$('#sGame').classList.contains('on')) show('sGame');
      onState(s);
      // หน้าจบเกมเปิดอยู่ แล้วสิทธิ์เจ้าของห้องเปลี่ยน (เช่น เจ้าของห้องหลุด) → วาดปุ่มใหม่
      if (s.phase === 'ended' && G.endShown === s.gid && $('#modal').classList.contains('on') && G.endHost !== isHostMe()) showEnd(s);
    } else if (G.spectate) {
      toast('ห้องนี้ยังไม่เริ่มเกม หรือเกมจบแล้ว'); exitWatch();
    } else {
      if (G.state) { resetGameLocal(); closeModal(); }
      show('sLobby'); renderLobby();
    }
  }
  function lobbySeats(room) {
    const m = room.members || {};
    const humans = Object.keys(m).map(id => Object.assign({ id, bot: false }, m[id]))
      .sort((a, b) => (a.id === room.host ? -1 : b.id === room.host ? 1 : (a.joinedAt || 0) - (b.joinedAt || 0)));
    const bots = Object.keys(room.bots || {}).map(id => Object.assign({ id, bot: true }, room.bots[id]))
      .sort((a, b) => (a.at || 0) - (b.at || 0));
    return humans.concat(bots);
  }
  // เจ้าของห้องตัวจริง หรือ (ถ้าเจ้าของห้องหลุด) ผู้เล่นคนแรกที่ยังออนไลน์ จะทำหน้าที่แทน
  function isHostMe() {
    if (G.mode === 'solo') return true;
    const r = G.room; if (!r || !uid) return false;
    if (r.host === uid) return true;
    const m = r.members || {};
    if (m[r.host] && m[r.host].online) return false;
    const order = G.state ? G.state.seats.filter(x => !x.bot).map(x => x.id) : lobbySeats(r).filter(x => !x.bot).map(x => x.id);
    return order.find(id => m[id] && m[id].online) === uid;
  }
  function claimHost() { if (G.mode === 'online' && G.room && G.room.host !== uid && isHostMe()) G.roomRef.child('host').set(uid); }
  function renderLobby() {
    const room = G.room; if (!room) return;
    const host = isHostMe();
    if (host) claimHost();
    const seats = lobbySeats(room);
    $('#lbSeats').innerHTML = seats.map((x, i) => `
      <div class="seat"><div class="av">${x.bot ? I('robot') : I('user')}</div>
        <div class="nm">${esc(x.name)}${i === 0 ? '<span class="tag">ผู้เล่นคนแรก · ผู้แจก</span>' : ''}${x.bot ? `<span class="tag c">บอท${LV_TH[x.level] || ''}</span>` : ''}${!x.bot && x.id === uid ? '<span class="tag c">ฉัน</span>' : ''}</div>
        ${x.bot ? (host ? `<button class="btn gh sm" data-rmbot="${x.id}">ลบ</button>` : '') : `<span class="odot ${x.online ? '' : 'off'}"></span>`}
      </div>`).join('') + `<div class="mut" style="text-align:center;font-size:.9rem">ผู้เล่น ${seats.length}/${MAX_SEATS} คน (ต้องมีอย่างน้อย 2 คน)</div>`;
    $('#lbHost').classList.toggle('hide', !host);
    $('#lbWait').classList.toggle('hide', host);
    if (host) {
      const tt = (room.settings && room.settings.turnTime) || 0;
      $('#lbTimer').innerHTML = timerOptions(tt);
      $('#lbPiles').innerHTML = pilesOptions(E.pilesOf(room.settings && room.settings.piles));
      $('#lbCollect').innerHTML = collectOptions(E.collectOf(room.settings && room.settings.collect));
      $('#lbChal').innerHTML = chalOptions(E.chalOf(room.settings && room.settings.chal));
      $('#lbMode').value = room.settings && room.settings.match ? 'match' : 'single';
      $('#lbAddBot').disabled = seats.length >= MAX_SEATS;
      $('#lbStart').disabled = seats.length < 2;
    }
    $$('[data-rmbot]').forEach(b => { b.onclick = () => G.roomRef.child('bots/' + b.dataset.rmbot).remove(); });
  }
  function addBot() {
    const room = G.room; if (!room || !isHostMe()) return;
    const seats = lobbySeats(room); if (seats.length >= MAX_SEATS) return;
    const used = Object.values(room.bots || {}).map(b => b.base);
    const base = BOT_NAMES.find(n => !used.includes(n)) || 'บอท';
    const lv = $('#lbBotLv').value;
    G.roomRef.child('bots').push({ name: base + ' (' + LV_TH[lv] + ')', base, level: lv, at: Date.now() });
  }
  async function startOnline() {
    const room = G.room; if (!room || !isHostMe()) return;
    claimHost();
    const seats = lobbySeats(room).map(x => ({ id: x.id, name: x.name, bot: x.bot, level: x.bot ? x.level : '' }));
    if (seats.length < 2) return toast('ต้องมีผู้เล่นอย่างน้อย 2 คน', 'bad');
    const tt = +$('#lbTimer').value || 0;
    const col = E.collectOf($('#lbCollect').value);
    const np = E.pilesOf($('#lbPiles').value);
    const chal = E.chalOf($('#lbChal').value);
    const matchOn = $('#lbMode').value === 'match';
    const game = E.newGame(seats, { turnTime: tt, collect: col, piles: np, chal, now: Date.now() + serverOffset, start: 0 });
    const match = matchOn ? { id: Math.random().toString(36).slice(2, 10), n: seats.length, k: 0, seats } : null;
    await G.roomRef.update(JSON.parse(JSON.stringify({ game, status: 'playing', match, 'settings/turnTime': tt, 'settings/collect': col, 'settings/piles': np, 'settings/chal': chal, 'settings/match': matchOn })));
  }
  // เกมถัดไปของแมตช์: คนเริ่มเลื่อนไปทางขวา (ตามเข็มนาฬิกา) 1 คน
  async function nextMatchGame(force) {
    const room = G.room, M = curMatch(), s = G.state;
    if (!M || !(force || isHostMe()) || !s || s.phase !== 'ended' || M.k >= M.n - 1) return;
    if (G.mode === 'solo') {
      M.results[M.k] = { gid: s.gid, final: s.final, stats: s.stats };
      M.k++;
      onState(E.normalize(E.newGame(M.seats, { turnTime: G.soloCfg.timer, collect: G.soloCfg.collect, piles: G.soloCfg.piles, chal: G.soloCfg.chal, now: Date.now(), start: M.k })));
      return;
    }
    if (!force) claimHost();
    const seats = arrO(M.seats).map(x => ({ id: x.id, name: x.name || '', bot: !!x.bot, level: x.level || '' }));
    const tt = (room.settings && room.settings.turnTime) || 0;
    const game = E.newGame(seats, { turnTime: tt, collect: s.collect, piles: s.piles.length, chal: s.chal, now: Date.now() + serverOffset, start: M.k + 1 });
    await G.roomRef.update(JSON.parse(JSON.stringify({
      ['match/results/' + M.k]: { gid: s.gid, final: s.final, stats: s.stats }, 'match/k': M.k + 1, game
    })));
  }
  async function playAgainOnline() {
    const room = G.room; if (!room || !isHostMe()) return;
    const upd = { game: null, status: 'lobby', match: null, host: uid };
    Object.keys(room.members || {}).forEach(id => { if (!room.members[id].online && id !== uid) upd['members/' + id] = null; });
    await G.roomRef.update(upd);
  }
  async function leaveRoom() {
    const code = G.code, room = G.room;
    if (G.spectate) return exitWatch();
    const tourRoom = room && room.tour;
    detachRoom(); G.mode = null; resetGameLocal(); closeModal();
    if (tourRoom) { G.tourSkip[code] = true; if (TOUR.tid === tourRoom.tid) show('sTour'); else openTour(tourRoom.tid); }
    else show('sHome');
    if (!db || !code) return;
    try {
      if (room && !room.game) {
        const members = Object.assign({}, room.members || {}); delete members[uid];
        const left = Object.keys(members);
        if (!left.length) await db.ref('rooms/' + code).remove();
        else {
          const upd = { ['members/' + uid]: null };
          if (room.host === uid) upd.host = left.sort((a, b) => (members[a].joinedAt || 0) - (members[b].joinedAt || 0))[0];
          await db.ref('rooms/' + code).update(upd);
        }
      } else {
        await db.ref(`rooms/${code}/members/${uid}/online`).set(false);
      }
    } catch (e) { console.warn(e); }
  }

  // เครื่องที่ "ขับเกม" = ผู้เล่นคนแรกที่ยังออนไลน์ (ดูแลบอท + เวลา)
  function isOnlineSeat(id) { const m = G.room && G.room.members && G.room.members[id]; return !!(m && m.online); }
  function amDriver() {
    if (G.mode === 'solo') return true;
    const s = G.state; if (!s) return false;
    const d = s.seats.find(x => !x.bot && isOnlineSeat(x.id));
    if (!d) return !!G.spectate;   // ไม่มีผู้เล่นออนไลน์ → ผู้ชมเดินเกมแทน
    return d.id === uid;
  }

  function driverLoop() {
    const s = G.state;
    // ทัวร์ลีก: จบเกมที่ 1 แล้วเริ่มเกมที่ 2 เองใน 5 วินาที
    if (s && s.phase === 'ended' && G.mode === 'online' && G.room && G.room.tour && amDriver()) {
      const M = curMatch();
      if (M && M.k < M.n - 1 && nowMs() >= (s.endedAt || 0) + TR.NEXT_GAME_MS && G.nextSent !== s.gid) { G.nextSent = s.gid; nextMatchGame(true); }
      return;
    }
    if (!s || s.phase !== 'playing' || !amDriver()) return;
    if (G.paused) return;   // พักเกม (เล่นกับบอท): เวลาและบอทหยุดรอ
    const now = nowMs();
    if (s.pend) {   // โหมดท้าทาย: บอทตัดสินใจท้าทาย (ตัวที่กดเร็วที่สุดได้สิทธิ์) · หมดเวลา = ระบบเฉลย
      const p = s.pend;
      if (!G.chalPlan || G.chalPlan.id !== p.id) {
        let by = -1, bt = 2;
        s.seats.forEach((x, i) => { if (!x.bot) return; const t = E.botChallenge(s, i, x.level); if (t >= 0 && t < bt) { bt = t; by = i; } });
        G.chalPlan = { id: p.id, by, t: by >= 0 ? p.at + bt * s.chal * 1000 : 0, sent: false };
      }
      const P = G.chalPlan;
      if (P.by >= 0 && !P.sent && now >= P.t) {
        P.sent = true;
        doAction(st => { if (!st.pend || st.pend.id !== P.id) return null; const r = E.challenge(st, P.by, nowMs()); return r.error ? null : r.state; });
        return;
      }
      if (now >= p.until + 300 && G.settleSent !== p.id) {
        G.settleSent = p.id;
        doAction(st => E.settle(st, p.id, nowMs())).then(ok => { if (!ok && G.settleSent === p.id) G.settleSent = null; });
      }
      return;
    }
    if (s.turnTime > 0 && now >= s.turnStart + s.turnTime * 1000 + 300) {
      const seq = s.turnSeq;
      doAction(st => E.timeout(st, seq, nowMs()));
      return;
    }
    const seat = s.seats[s.turn];
    const offline = G.mode === 'online' && !seat.bot && !isOnlineSeat(seat.id);
    const auto = seat.bot || (offline && now - s.turnStart > 4000);
    if (auto && G.botSeq !== s.turnSeq) {
      G.botSeq = s.turnSeq;
      const seq = s.turnSeq, turn = s.turn, level = seat.bot ? seat.level : 'easy';
      setTimeout(() => {
        if (G.paused) { G.botSeq = -1; return; }   // กดพักระหว่างบอทคิด: เล่นต่อแล้วบอทค่อยเดินใหม่
        doAction(st => {
          if (st.turnSeq !== seq || st.phase !== 'playing') return null;
          const mv = E.botMove(st, turn, level);
          const r = mv.claim ? E.claimNone(st, turn, nowMs()) : E.play(st, turn, mv.card, mv.pile, nowMs());
          return r.error ? null : r.state;
        });
      }, offline ? 600 : E.botDelay(level));
    }
  }
  setInterval(driverLoop, 400);

  /* ---------------- รับสถานะใหม่ ---------------- */
  const sign = v => (v > 0 ? '+' : '') + v;
  function onState(s) {
    const isNew = s.gid !== G.gid;
    if (isNew) { if (G.gid) closeModal(); G.gid = s.gid; G.lastSeq = s.seq; G.lastTurnSeq = -1; G.endShown = null; G.selected = null; G.botSeq = -1; Snd.card(); }
    G.state = s;
    const last = s.last || {};
    let popPile = -1, shakePile = -1;
    if (!isNew && last.seq > G.lastSeq) {
      G.lastSeq = last.seq;
      const mine = last.seat === G.mySeat;
      const who = s.seats[last.seat] ? esc(s.seats[last.seat].name) : '';
      if (last.type === 'play') {
        popPile = last.pile;
        if (!mine) {
          Snd.card();
          if (last.collected) toast(`${I('layers')} ${who} เก็บกองได้ ${sign(last.csum)} แต้ม`);
          if (last.out) toast(`${I('flag')} ${who} ลงการ์ดหมดมือแล้ว! เล่นต่ออีกจนครบรอบ`);
        }
      } else if (last.type === 'pend') {
        if (!mine) Snd.card();
      } else if (last.type === 'chal') {
        if (last.ok) popPile = last.pile; else shakePile = last.pile;
        chalFeedback(s, last, mine, who);
      } else if (last.type === 'wrong') {
        shakePile = last.pile;
        if (!mine) toast(`${I('wrong')} ${who} วางผิดกอง จั่วโทษ 1 ใบ และหัก 1 แต้ม`, 'bad');
      } else if (last.type === 'badclaim') {
        if (!mine) toast(`${I('wrong')} ${who} กดจั่วทั้งที่มีใบลงได้ จั่วโทษ 1 ใบ และหัก 1 แต้ม`, 'bad');
      } else if (last.type === 'drawfound') {
        if (!mine) toast(`${I('draw')} ${who} ไม่มีใบเท่ากัน จั่วไป ${last.n} ใบ`);
      } else if (last.type === 'pass') {
        toast(`${mine ? 'คุณ' : who} ไม่มีใบเท่ากัน และกองจั่วหมดแล้ว — ผ่านตา`);
      } else if (last.type === 'timeout') {
        if (mine) { Snd.bad(); toast(I('clock') + ' หมดเวลา! จั่วโทษ 1 ใบ และหัก 1 แต้ม', 'bad'); }
        else toast(`${I('clock')} ${who} หมดเวลา จั่วโทษ 1 ใบ และหัก 1 แต้ม`, 'bad');
      } else if (last.type === 'skip') {
        if (mine) { Snd.bad(); toast(I('skip') + ' เจ้าของห้องข้ามตาคุณ จั่วโทษ 1 ใบ และหัก 1 แต้ม', 'bad'); }
        else toast(`${I('skip')} ข้ามตา ${who} จั่วโทษ 1 ใบ และหัก 1 แต้ม`, 'bad');
      }
    }
    if (s.mustPlay >= 0 && s.turn === G.mySeat) G.selected = s.mustPlay;
    if (G.selected !== null && (!s.hands[G.mySeat] || !s.hands[G.mySeat].includes(G.selected))) G.selected = null;
    if (s.phase === 'playing' && !s.pend && s.turn === G.mySeat && s.turnSeq !== G.lastTurnSeq) { G.lastTurnSeq = s.turnSeq; Snd.turn(); }
    renderGame(isNew, popPile, shakePile);

    awardIfNeeded(s);
    if (s.phase === 'ended' && G.endShown !== s.gid) { G.endShown = s.gid; setTimeout(() => showEnd(s), 700); }
  }

  /* ---------------- วาดโต๊ะเกม ---------------- */
  // จัดกองบนกระดานให้การ์ดใหญ่ที่สุดเท่าที่พื้นที่จอให้ได้: กองเรียงเป็นวงรีรอบกองจั่ว
  // ลองขนาดการ์ดจากใหญ่ไปเล็ก เลือกขนาดแรกที่กองไม่ทับกัน ไม่ทับกองจั่ว และไม่ล้นกระดาน
  function boardLayout(n, W, H, bs) {
    const dcw = bs * .15, dh = dcw * 1.38;
    const mid = { l: -dcw / 2 - 6, r: dcw / 2 + 14, t: -dh / 2 - 6, b: dh / 2 + 16 };   // กองจั่วตรงกลาง (รวมป้ายจำนวน)
    const hit = (a, c, g) => a.l < c.r + g && c.l < a.r + g && a.t < c.b + g && c.t < a.b + g;
    // แบบเดิม (วงกลม) ใช้เมื่อหาขนาดที่ไม่ทับกันไม่ได้เลย (ลองถึงการ์ดกว้าง 40px)
    const old = Math.max(186, Math.min(W, H) - 30), legacy = { cw: Math.round(old * .165), rx: old * .37, ry: old * .37, dy: 0 };
    for (let cw = 170; cw >= 40; cw -= 2) {
      const ch = cw * .69, tab = Math.max(cw * .14, 10);
      const lw = Math.min(36, Math.max(24, cw * .38 + 10)), lh = 25;   // ป้ายรวมแต้มใต้การ์ด (เว้นห่างจากการ์ด 5px + สูงราว 18px)
      // หนึ่งกอง = ตัวการ์ด (รวมป้ายแต้มด้านบนและป้ายนับกองมุมขวา) + ป้ายรวมแต้มด้านล่าง
      const top = ch + tab, bot = ch + lh, halfW = Math.max(cw / 2 + 12, lw);
      const rxMax = W / 2 - halfW - 2, ryMax = H / 2 - (top + bot) / 2 - 2;
      if (rxMax <= 0 || ryMax <= 0) continue;
      const rx = Math.min(rxMax, ryMax * 2.2), ry = Math.min(ryMax, rxMax * 2.2), dy = (top - bot) / 2;
      const parts = [];
      for (let i = 0; i < n; i++) {
        const t = i * 2 * Math.PI / n, x = rx * Math.sin(t), y = dy - ry * Math.cos(t);
        parts.push([{ l: x - cw / 2, r: x + cw / 2 + 12, t: y - top, b: y + ch }, { l: x - lw, r: x + lw, t: y + ch, b: y + ch + lh }]);
      }
      let ok = parts.every(p => !p.some(r => hit(r, mid, 2)));
      for (let i = 0; ok && i < n; i++) for (let j = i + 1; ok && j < n; j++)
        for (const a of parts[i]) for (const c of parts[j]) if (hit(a, c, 2)) ok = false;
      if (ok) return { cw, rx, ry, dy };
    }
    return legacy;
  }
  function fitBoard() {
    const w = $('#gWrap'), b = $('#gBoard'); if (!w || !b) return;
    const W = Math.max(220, w.clientWidth - 4), H = Math.max(220, w.clientHeight - 4), bs = Math.min(W, H, 900);
    b.style.setProperty('--bw', W + 'px'); b.style.setProperty('--bh', H + 'px'); b.style.setProperty('--bs', bs + 'px');
    document.documentElement.style.setProperty('--bs', bs + 'px');
    const piles = $$('#gBoard .pile'), n = piles.length; if (!n) return;
    const L = boardLayout(n, W, H, bs);
    b.style.setProperty('--pcwpx', L.cw + 'px');
    piles.forEach((el, i) => {
      const t = i * 2 * Math.PI / n;
      el.style.left = (W / 2 + L.rx * Math.sin(t)) + 'px';
      el.style.top = (H / 2 + L.dy - L.ry * Math.cos(t)) + 'px';
    });
    fitCompare(L.cw);
    const ring = $('#gBoard .ring');
    if (ring) { const k = 1.12; ring.style.inset = `${Math.max(2, H / 2 + L.dy - L.ry * k)}px ${Math.max(2, W / 2 - L.rx * k)}px ${Math.max(2, H / 2 - L.dy - L.ry * k)}px`; }
  }
  // กล่องการ์ดเดิม-การ์ดใหม่กลางวง: ลองวางเรียงแนวนอนและแนวตั้ง เลือกแบบที่การ์ดใหญ่ที่สุดโดยไม่ทับกองรอบ ๆ
  // การ์ดเล็กสุด 44px ถ้าที่ไม่พอจริง ๆ ยอมทับขอบกองอื่นให้น้อยที่สุด (ทับกองที่การ์ดรอเฉลยอยู่ นับหนักกว่า)
  function fitCompare(pcw) {
    const cb = $('#gBoard .cmpbox'); if (!cb) return;
    const MIN = 44;
    const rects = sel => $$(sel).map(e => e.getBoundingClientRect());
    const parts = rects('#gBoard .pile .rcard, #gBoard .pile .pc, #gBoard .pile .psum');
    const pend = rects('#gBoard .pile.pending .rcard, #gBoard .pile.pending .pc, #gBoard .pile.pending .psum');
    const ov = (a, c, g) => Math.max(0, Math.min(a.right, c.right + g) - Math.max(a.left, c.left - g)) * Math.max(0, Math.min(a.bottom, c.bottom + g) - Math.max(a.top, c.top - g));
    const area = (list, r) => list.reduce((t, p) => t + ov(r, p, 3), 0);
    const tryAt = (col, w) => { cb.classList.toggle('col', col); cb.style.setProperty('--ccw', w + 'px'); return cb.getBoundingClientRect(); };
    let best = null;
    for (const col of [false, true]) {
      for (let w = Math.round(Math.min(pcw * 1.15, 120)); w >= MIN; w -= 2) {
        if (!area(parts, tryAt(col, w))) { if (!best || w > best.w) best = { col, w }; break; }
      }
    }
    if (!best) {   // ที่ไม่พอ: ใช้การ์ดขนาดเล็กสุด เลือกแนวที่ทับน้อยที่สุด
      const c = [false, true].map(col => { const r = tryAt(col, MIN); return { col, w: MIN, score: area(parts, r) + 2 * area(pend, r) }; });
      c.sort((x, y) => x.score - y.score);
      best = c[0];
    }
    tryAt(best.col, best.w);
  }
  window.addEventListener('resize', fitBoard);
  if (window.ResizeObserver) new ResizeObserver(fitBoard).observe($('#gWrap'));

  function renderGame(isNew, popPile, shakePile) {
    const s = G.state; if (!s) return;
    const n = s.seats.length, me = G.mySeat;
    const myTurn = isMyTurn();
    const must = myTurn && s.mustPlay >= 0;
    // หัวเกม
    const sc = s.score[me] || { pts: 0, piles: 0, pen: 0, chal: 0 };
    const M = curMatch();
    const tg = G.mode === 'online' && G.room && G.room.tour ? I('bracket') + ' ' : '';
    $('#gInfo').innerHTML = G.spectate
      ? `${I('eye')} ชมห้อง ${esc(G.code)}${M ? ` · เกม ${M.k + 1}/${M.n}` : ''}${s.endRound && s.phase === 'playing' ? ' <span class="tag">รอบสุดท้าย</span>' : ''}`
      : `${tg}${G.mode === 'online' ? 'ห้อง ' + esc(G.code) : 'เล่นเดี่ยว'}${M ? ` · เกม ${M.k + 1}/${M.n}` : ''} · <b class="myscore">${I('star')} ${sc.pts - (sc.pen || 0) + (sc.chal || 0)} แต้ม · ${I('layers')} ${sc.piles} กอง</b>${s.endRound && s.phase === 'playing' ? ' <span class="tag">รอบสุดท้าย</span>' : ''}`;
    const st = s.stats[me];
    $('#gStreak').innerHTML = st && st.streak >= 2 ? `${I('fire')}×${st.streak}` : '';
    $('#gStreak').classList.toggle('hot', !!(st && st.streak >= 3));
    // คู่แข่ง (เรียงตามเข็มนาฬิกาจากเรา)
    let opp = '';
    for (let k = me < 0 ? 0 : 1; k < n; k++) {
      const i = me < 0 ? k : (me + k) % n, x = s.seats[i];
      const out = s.out.includes(i);
      const off = G.mode === 'online' && !x.bot && !isOnlineSeat(x.id);
      opp += `<div class="opp ${s.turn === i && s.phase === 'playing' ? 'turn' : ''} ${out ? 'done' : ''} ${off ? 'off' : ''}">
        <div class="av">${x.bot ? I('robot') : I('user')}</div><span class="nm">${esc(x.name)}</span>
        <span class="cnt">${out ? I('check') : I('draw') + s.hands[i].length}</span><span class="osc">${I('star')}${s.score[i].pts - (s.score[i].pen || 0) + (s.score[i].chal || 0)}</span></div>`;
    }
    $('#gOpps').innerHTML = opp;
    // กระดาน: กองเรียงรอบวงห่างเท่ากัน (4–8 กอง)
    const canDrop = myTurn && G.selected !== null;
    let h = '<div class="ring"></div>';
    s.piles.forEach((p, i) => {
      const np = s.piles.length;
      const a = (E.pileAngle(i, np) - 90) * Math.PI / 180;
      const x = 50 + 37 * Math.cos(a), y = 50 + 37 * Math.sin(a);   // ตำแหน่งจริงจัดใน fitBoard()
      if (!p.length) {
        h += `<div class="pile empty" style="left:${x}%;top:${y}%"><div class="rcard emptyc">ว่าง</div></div>`;
        return;
      }
      const sum = E.pileSum(s, i);
      const pd = s.pend && s.pend.pile === i ? s.pend : null;   // โหมดท้าทาย: การ์ดที่วางรอเฉลยอยู่บนกองนี้
      const tc = pd ? pd.card : p[p.length - 1];
      h += `<div class="pile ${canDrop ? 'target' : ''} ${pd ? 'pending' : ''} ${p.length === s.collect - 1 ? 'ready' : ''} ${i === popPile ? 'pop' : ''} ${i === shakePile ? 'shake' : ''}" data-pile="${i}" style="left:${x}%;top:${y}%">
        ${D().cardHTML(tc, '', s.pts[tc])}<span class="pc">${p.length}/${s.collect}</span>
        ${pd ? `<span class="psum pcd">${I('target')} <b class="chalt"></b> วิ</span>` : `<span class="psum ${sum > 0 ? 'pos' : sum < 0 ? 'neg' : ''}">รวม ${sign(sum)}</span>`}</div>`;
    });
    if (s.pend && s.phase === 'playing') {   // โหมดท้าทาย: กลางวงแสดงการ์ดเดิมคู่กับการ์ดใหม่ (แทนกองจั่วชั่วคราว)
      const pd = s.pend;
      h += `<div class="cmpbox"><div class="cmpc"><span class="cl">การ์ดเดิม</span>${D().cardHTML(pd.top, '', s.pts[pd.top])}</div><span class="cq">?</span><div class="cmpc"><span class="cl">การ์ดใหม่</span>${D().cardHTML(pd.card, '', s.pts[pd.card])}</div></div>`;
    } else h += `<div class="drawpile" title="กองจั่ว"><div class="back"><img src="logo.svg" alt=""><span class="dc">กองจั่ว ${s.draw.length}</span></div></div>`;
    $('#gBoard').innerHTML = h;
    // มือเรา
    const hand = me >= 0 ? s.hands[me] : [];
    $('#gEye').classList.toggle('hide', !G.spectate);
    $('#gPause').classList.toggle('hide', !(G.mode === 'solo' && s.phase === 'playing'));   // ปุ่มพักเกม: เฉพาะเล่นกับบอท
    if (G.spectate) {
      $('#gEye').innerHTML = G.eye ? I('eyeoff') : I('eye');
      $('#gHand').innerHTML = G.eye
        ? `<div class="sphands">${s.seats.map((x, i) => `<div class="sph ${s.turn === i && s.phase === 'playing' ? 'turn' : ''}"><span class="nm">${esc(x.name)}</span><div class="cards">${s.hands[i].map(id => D().cardHTML(id, '', s.pts[id])).join('') || '<span class="mut">หมดมือ</span>'}</div></div>`).join('')}</div>`
        : '<div class="mut" style="text-align:center;padding:10px">โหมดผู้ชม · กด ' + I('eye') + ' ด้านบนเพื่อดูการ์ดในมือผู้เล่นทุกคน</div>';
    } else
    $('#gHand').innerHTML = hand.map((id, k) =>
      `<button class="hcard ${G.selected === id ? 'sel' : ''} ${must && id !== s.mustPlay ? 'lock' : ''} ${isNew ? 'deal' : ''}" data-card="${id}" style="${isNew ? `animation-delay:${k * 0.12}s` : ''}">${D().cardHTML(id, '', s.pts[id])}</button>`).join('');
    $('#gHand').classList.toggle('wait', !myTurn && !G.spectate);
    // ปุ่มจั่ว
    $('#gDraw').classList.toggle('hide', !(myTurn && !must));
    $('#gChal').classList.toggle('hide', !(s.pend && s.phase === 'playing' && !G.spectate && me >= 0 && s.pend.seat !== me));
    updateSkip();
    // ข้อความสถานะ
    const stEl = $('#gStatus');
    stEl.classList.toggle('me', myTurn);
    if (s.phase === 'ended') stEl.innerHTML = I('flag') + ' เกมจบแล้ว';
    else if (s.pend) {
      const pn = esc(s.seats[s.pend.seat].name), cd = ' <b class="chalt"></b> วินาที';
      stEl.innerHTML = s.pend.seat === me ? `${I('hourglass')} วางแล้ว รอดูว่ามีใครท้าทายไหม${cd}`
        : G.spectate || me < 0 ? `${I('target')} ${pn} วางการ์ดแล้ว รอการท้าทาย${cd}`
        : `${I('target')} ${pn} วางการ์ดแล้ว ถ้าคิดว่าไม่เท่ากัน กด "ท้าทาย!"${cd}`;
    }
    else if (G.spectate) stEl.innerHTML = `${I('hourglass')} ตาของ ${esc(s.seats[s.turn].name)}…`;
    else if (s.out.includes(me)) stEl.innerHTML = I('flag') + ' คุณลงหมดมือแล้ว (+3 แต้ม) — รอเพื่อนเล่นจนครบรอบ';
    else if (must) stEl.innerHTML = I('draw') + ' จั่วได้ใบที่ลงได้แล้ว! ต้องลงใบที่ไฮไลต์ทันที';
    else if (myTurn) stEl.innerHTML = G.selected === null ? I('chev') + ' ตาของคุณ! แตะเลือกการ์ด 1 ใบ (ถ้าไม่มีใบเท่ากัน กดจั่ว)' : I('chev') + ' แตะกองที่เท่ากัน (หรือลากการ์ดขึ้นไปวาง)';
    else stEl.innerHTML = `${I('hourglass')} ตาของ ${esc(s.seats[s.turn].name)}…`;
    fitBoard();
    updateTimer();
  }

  function updateTimer() {
    const s = G.state, bar = $('#gTimer');
    if (!s || !$('#sGame').classList.contains('on')) return;
    if (s.pend && s.phase === 'playing') {   // โหมดท้าทาย: แถบเวลาแสดงเวลาท้าทายที่เหลือ
      const left = Math.max(0, s.pend.until - (G.paused ? G.paused.at : nowMs()));
      bar.style.width = (left / (s.chal * 1000) * 100) + '%'; bar.style.background = 'var(--grad-v, #9b6bff)';
      const sec = String(Math.ceil(left / 1000));
      $$('.chalt').forEach(el => { if (el.textContent !== sec) el.textContent = sec; });
      return;
    }
    if (!s.turnTime || s.phase !== 'playing') { bar.style.width = '100%'; bar.style.background = 'rgba(255,255,255,.15)'; return; }
    const left = Math.max(0, s.turnStart + s.turnTime * 1000 - (G.paused ? G.paused.at : nowMs()));
    const pct = left / (s.turnTime * 1000);
    bar.style.width = (pct * 100) + '%';
    bar.style.background = pct > .5 ? 'var(--ok)' : pct > .25 ? 'var(--acc)' : 'var(--bad)';
    const sec = Math.ceil(left / 1000);
    if (isMyTurn() && sec <= 5 && sec > 0 && sec !== G.lastTick) { G.lastTick = sec; Snd.tick(); }
  }
  setInterval(updateTimer, 250);

  // ปุ่มข้ามตา: เฉพาะเจ้าของห้อง เมื่อเพื่อน (คนจริง) นิ่งเกิน 15 วินาที
  const SKIP_AFTER = 15000;
  function updateSkip() {
    const s = G.state, b = $('#gSkip');
    let showIt = false;
    if (s && G.mode === 'online' && isHostMe() && s.phase === 'playing') {
      const x = s.seats[s.turn];
      showIt = !!x && !x.bot && !s.pend && s.turn !== G.mySeat && nowMs() - s.turnStart > SKIP_AFTER;
    }
    b.classList.toggle('hide', !showIt);
  }
  setInterval(updateSkip, 500);
  function trySkip() {
    const s = G.state; if (!s) return;
    claimHost();
    const seq = s.turnSeq;
    doAction(st => E.skip(st, seq, nowMs()));
  }

  /* ---------------- การเล่นของเรา ---------------- */
  function selectCard(id) {
    if (G.state && G.state.pend) { toast('รอผลการท้าทายก่อน'); return; }
    if (!isMyTurn()) { toast('ยังไม่ถึงตาของคุณ'); return; }
    if (G.state.mustPlay >= 0 && id !== G.state.mustPlay) { toast('ต้องลงใบที่จั่วได้ก่อน (ใบที่ไฮไลต์)'); return; }
    G.selected = G.selected === id ? null : id;
    Snd.card();
    renderGame(false, -1, -1);
  }
  async function tryPlay(card, pile) {
    if (G.busy) return;
    if (!isMyTurn()) return toast('ยังไม่ถึงตาของคุณ');
    G.busy = true; G.selected = null;
    let res = null, err = null;
    const ok = await doAction(st => {
      const r = E.play(st, G.mySeat, card, pile, nowMs());
      if (r.error) { err = r.error; res = null; return null; }
      err = null; res = r.res; return r.state;
    });
    G.busy = false;
    if (!ok) { if (err) toast(err, 'bad'); renderGame(false, -1, -1); return; }
    const pEl = $(`.pile[data-pile="${pile}"]`);
    const rc = pEl ? pEl.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
    const cx = rc.left + rc.width / 2, cy = rc.top;
    if (res.pend) { Snd.card(); return; }   // โหมดท้าทาย: รอเฉลย (ผลแสดงตอนรับสถานะใหม่)
    if (res.ok) {
      Snd.ok();
      floatText('+10 XP' + (res.fast ? ' ' + I('bolt') + '+5' : ''), cx, cy);
      toast(I('check') + ' ' + D().explainOk(card, res.top), 'ok');
      if (res.collect) {
        setTimeout(() => floatText(`${I('layers')} เก็บกอง ${sign(res.collect.sum)} แต้ม`, cx, cy + 40, res.collect.sum >= 0 ? '#ffc85a' : '#ff5a52'), 300);
        toast(`${I('layers')} เก็บกองได้ ${sign(res.collect.sum)} แต้ม (${res.collect.cards.map(c => sign(G.state.pts[c])).join(' ')})`, 'ok');
      } else if (res.streak >= 3) setTimeout(() => floatText(`${I('fire')} ถูกติดกัน ${res.streak}!`, cx, cy + 40, '#ff7a1a'), 250);
      if (res.out) { Snd.win(); confetti(); toast(I('flag') + ' ลงหมดมือแล้ว +3 แต้ม! รอเพื่อนเล่นจนครบรอบ', 'ok'); }
    } else {
      Snd.bad();
      floatText(I('wrong') + ' -1 แต้ม', cx, cy, '#ff5a52');
      logMistake(card, res.top, res.mistake);
      showExplain(card, res);
    }
  }
  async function tryClaim() {
    if (G.busy) return;
    if (!isMyTurn()) return toast('ยังไม่ถึงตาของคุณ');
    G.busy = true; G.selected = null;
    let res = null, err = null;
    const ok = await doAction(st => {
      const r = E.claimNone(st, G.mySeat, nowMs());
      if (r.error) { err = r.error; res = null; return null; }
      err = null; res = r.res; return r.state;
    });
    G.busy = false;
    if (!ok) { if (err) toast(err, 'bad'); renderGame(false, -1, -1); return; }
    if (!res.ok) {
      Snd.bad();
      logMistake(res.card, res.top, res.mistake);
      openModal(`<h2>${I('wrong')} ยังมีใบที่ลงได้อยู่นะ</h2>
        <p style="margin:0 0 8px">ในมือของคุณยังมีการ์ดอย่างน้อย 1 ใบ ที่เท่ากับการ์ดบนกองใดกองหนึ่ง ลองหาเองอีกครั้งในตาหน้า</p>
        <div class="exp"><div>ทำการ์ดแต่ละใบในมือให้เป็นอย่างต่ำ แล้วเทียบกับการ์ดบนทุกกอง</div><div>หรือใช้การคูณไขว้ a : b = c : d เมื่อ a × d = b × c</div><div>การ์ดภาพ ให้นับจำนวนสิ่งของซ้ายและขวาก่อน</div></div>
        <p class="mut" style="margin:10px 0 0">${res.drew >= 0 ? 'จั่วโทษ 1 ใบ' : '(กองจั่วหมดแล้ว ไม่ต้องจั่ว)'} หัก 1 แต้ม และเสียตานี้</p>
        <div class="acts"><button class="btn" data-close>เข้าใจแล้ว</button></div>`);
    } else if (res.pass) {
      toast(`จั่ว ${res.drawn.length} ใบ ไม่เจอใบที่ลงได้ และกองจั่วหมดแล้ว — ผ่านตา`);
    } else {
      Snd.card();
      toast(`${I('draw')} จั่ว ${res.drawn.length} ใบ เจอใบที่ลงได้แล้ว! ลงใบที่ไฮไลต์ทันที`, 'ok');
    }
  }
  function showExplain(card, res, title) {
    openModal(`<h2>${I('wrong')} ${title || 'ยังไม่เท่ากันนะ'}</h2>
      <div class="vs">${D().cardHTML(card)}<span class="ne">≠</span>${D().cardHTML(res.top)}</div>
      <div class="exp">${res.lines.map(l => `<div>${esc(l)}</div>`).join('')}</div>
      <p class="mut" style="margin:10px 0 0">การ์ดกลับเข้ามือ ${res.drew >= 0 ? '+ จั่วโทษ 1 ใบ' : '(กองจั่วหมดแล้ว ไม่ต้องจั่ว)'} หัก 1 แต้ม และเสียตานี้</p>
      <p class="mut" style="margin:4px 0 0">${I('bulb')} เคล็ดลับ: ทำให้เป็นอย่างต่ำ หรือคูณไขว้ a × d = b × c</p>
      <div class="acts"><button class="btn" data-close>เข้าใจแล้ว</button></div>`);
  }

  /* โหมดท้าทาย: ผลการเฉลย (last.type === 'chal') */
  function chalFeedback(s, L, mine, who) {
    const me = G.mySeat, by = L.by >= 0 ? L.by : -1, byN = by >= 0 ? esc(s.seats[by].name) : '';
    const pEl = $(`.pile[data-pile="${L.pile}"]`);
    const rc = pEl ? pEl.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0 };
    const cx = rc.left + rc.width / 2, cy = rc.top;
    if (mine) {   // เราเป็นคนวาง
      if (L.ok) {
        Snd.ok();
        floatText('+10 XP' + (L.fast ? ' ' + I('bolt') + '+5' : ''), cx, cy);
        toast(I('check') + ' ' + D().explainOk(L.card, L.top), 'ok');
        if (by >= 0) toast(`${I('target')} ${byN} ท้าทายพลาด การ์ดของคุณถูกต้อง (${byN} หัก ${E.CHAL_LOSE} แต้ม)`, 'ok');
        if (L.collected) toast(`${I('layers')} เก็บกองได้ ${sign(L.csum)} แต้ม`, 'ok');
        else if (L.streak >= 3) setTimeout(() => floatText(`${I('fire')} ถูกติดกัน ${L.streak}!`, cx, cy + 40, '#ff7a1a'), 250);
        if (L.out) { Snd.win(); confetti(); toast(I('flag') + ' ลงหมดมือแล้ว +3 แต้ม! รอเพื่อนเล่นจนครบรอบ', 'ok'); }
      } else {
        Snd.bad();
        floatText(I('wrong') + ' -1 แต้ม', cx, cy, '#ff5a52');
        logMistake(L.card, L.top, D().classifyIds(L.card, L.top));
        showExplain(L.card, { top: L.top, drew: L.drew, lines: D().explain(L.card, L.top) }, by >= 0 ? `${byN} ท้าทายสำเร็จ การ์ดยังไม่เท่ากัน` : 'ยังไม่เท่ากันนะ');
      }
      return;
    }
    if (by >= 0 && by === me) {   // เราเป็นคนท้าทาย
      const win = !L.ok;
      win ? Snd.ok() : Snd.bad();
      floatText(win ? `${I('target')} +${E.CHAL_WIN} แต้ม` : `${I('target')} -${E.CHAL_LOSE} แต้ม`, cx, cy, win ? '#ffc85a' : '#ff5a52');
      const lines = win ? D().explain(L.card, L.top) : D().explainSame(L.card, L.top);
      openModal(`<h2>${win ? I('check') + ` ท้าทายสำเร็จ! +${E.CHAL_WIN} แต้ม` : I('wrong') + ` ท้าทายพลาด -${E.CHAL_LOSE} แต้ม`}</h2>
        <p style="margin:0 0 8px">${win ? `การ์ดที่ ${who} วาง ไม่เท่ากับการ์ดบนกอง จึงกลับเข้ามือ พร้อมจั่วโทษ 1 ใบ และหัก 1 แต้ม` : `การ์ดที่ ${who} วาง เท่ากับการ์ดบนกอง วางถูกแล้ว`}</p>
        <div class="vs">${D().cardHTML(L.card)}<span class="ne">${win ? '≠' : '='}</span>${D().cardHTML(L.top)}</div>
        <div class="exp">${lines.map(l => `<div>${esc(l)}</div>`).join('')}</div>
        <div class="acts"><button class="btn" data-close>เข้าใจแล้ว</button></div>`);
      return;
    }
    // ผู้เล่นอื่น / ผู้ชม
    Snd.card();
    if (by >= 0) toast(`${I('target')} ${byN} ท้าทาย${who} · ${L.ok ? `การ์ดถูกต้อง ${byN} หัก ${E.CHAL_LOSE} แต้ม` : `วางผิดจริง! ${byN} ได้ ${E.CHAL_WIN} แต้ม`}`, L.ok ? '' : 'bad');
    else if (!L.ok) toast(`${I('wrong')} ${who} วางผิดกอง ไม่มีใครท้าทาย ระบบจับได้ การ์ดกลับเข้ามือ จั่วโทษ 1 ใบ และหัก 1 แต้ม`, 'bad');
    if (L.ok && L.collected) toast(`${I('layers')} ${who} เก็บกองได้ ${sign(L.csum)} แต้ม`);
    if (L.ok && L.out) toast(`${I('flag')} ${who} ลงการ์ดหมดมือแล้ว! เล่นต่ออีกจนครบรอบ`);
  }
  async function tryChallenge() {
    const s = G.state;
    if (!s || !s.pend || G.spectate || G.mySeat < 0 || G.paused) return;
    if (s.pend.seat === G.mySeat) return toast('ท้าทายการ์ดของตัวเองไม่ได้');
    const id = s.pend.id, btn = $('#gChal');
    let err = null;
    btn.disabled = true;
    const ok = await doAction(st => {
      if (!st.pend || st.pend.id !== id) { err = 'มีคนท้าทายไปแล้ว หรือหมดเวลาท้าทายแล้ว'; return null; }
      const r = E.challenge(st, G.mySeat, nowMs());
      if (r.error) { err = r.error; return null; }
      err = null; return r.state;
    });
    btn.disabled = false;
    if (!ok && err) toast(err, 'bad');
  }

  // แตะเลือก / แตะกอง
  let suppressClick = false;
  $('#gHand').addEventListener('click', e => {
    if (suppressClick) return;
    const b = e.target.closest('.hcard'); if (b) selectCard(+b.dataset.card);
  });
  $('#gBoard').addEventListener('click', e => {
    const p = e.target.closest('.pile'); if (!p || G.spectate) return;
    if (G.state && G.state.pend) return toast('รอผลการท้าทายก่อน');
    if (!isMyTurn()) return toast('ยังไม่ถึงตาของคุณ');
    if (G.selected === null) return toast('เลือกการ์ดในมือก่อน 1 ใบ');
    tryPlay(G.selected, +p.dataset.pile);
  });
  // ลากการ์ดขึ้นไปวาง
  let drag = null;
  $('#gHand').addEventListener('pointerdown', e => {
    const el = e.target.closest('.hcard'); if (!el) return;
    drag = { el, id: +el.dataset.card, x: e.clientX, y: e.clientY, on: false, pid: e.pointerId };
  });
  window.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pid) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) {
      if (dy < -14 && Math.abs(dy) > Math.abs(dx)) {
        if (!isMyTurn() || (G.state.mustPlay >= 0 && drag.id !== G.state.mustPlay)) { drag = null; return; }
        drag.on = true; G.selected = drag.id; renderGame(false, -1, -1);
        const gh = document.createElement('div');
        gh.className = 'ghost'; gh.innerHTML = D().cardHTML(drag.id);
        document.body.appendChild(gh); drag.ghost = gh;
      } else return;
    }
    e.preventDefault();
    drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px';
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const p = under && under.closest('.pile');
    $$('.pile.hover').forEach(x => { if (x !== p) x.classList.remove('hover'); });
    if (p) p.classList.add('hover');
  }, { passive: false });
  function endDrag(e, cancel) {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.on) return;
    d.ghost.remove();
    suppressClick = true; setTimeout(() => { suppressClick = false; }, 80);
    $$('.pile.hover').forEach(x => x.classList.remove('hover'));
    if (cancel) return;
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const p = under && under.closest('.pile');
    if (p) tryPlay(d.id, +p.dataset.pile);
  }
  window.addEventListener('pointerup', e => endDrag(e, false));
  window.addEventListener('pointercancel', e => endDrag(e, true));

  /* ---------------- จบเกม ---------------- */
  function awardHTML(aw) {
    if (!aw) return '';
    if (aw.guest) return `<div class="xpsum"><b>${I('user')} ผู้เยี่ยมชมไม่ได้รับ XP และเหรียญ</b><div class="mut" style="font-size:.9rem">สมัครสมาชิกหรือเข้าสู่ระบบด้วยชื่อผู้เล่นและรหัสผ่าน เพื่อสะสม XP</div></div>`;
    return `<div class="xpsum"><div class="big">+${aw.xp} XP</div>
      ${aw.parts.filter(p => p[1] > 0).map(p => `<div class="ln"><span>${icoText(p[0])}</span><b>+${p[1]}</b></div>`).join('')}
      ${(aw.notes || []).map(t => `<div class="ln"><span>${icoText(t)}</span></div>`).join('')}
      ${aw.levelUp ? `<div class="lvup" style="margin-top:6px;font-weight:700">${I('up')} เลเวลอัป! ตอนนี้เลเวล ${aw.levelUp}</div>` : ''}
      ${aw.badges.length ? `<div style="margin-top:6px">${I('medal')} ได้เหรียญใหม่</div><div class="newb">${aw.badges.map(b => `<span>${esc(b)}</span>`).join('')}</div>` : ''}</div>`;
  }
  function showEnd(s) {
    if (G.state !== s && G.state && G.state.gid !== s.gid) return;
    const me = G.mySeat, M = curMatch();
    const sg = v => (v > 0 ? '+' : '') + v;
    const medal = r => ['🥇', '🥈', '🥉'][r - 1] || r;
    const nm = i => esc(s.seats[i].name) + (s.seats[i].bot ? ' ' + I('robot') : '');
    // ตารางเกมนี้
    const gameRows = s.order.map(i => {
      const f = s.final[i], r = s.ranks[i];
      const end = f.left ? `ค้างมือ ${f.left} ใบ ${sg(f.bonus)}` : `หมดมือ ${sg(f.bonus)}`;
      // จอแคบ: ซ่อนคอลัมน์รายละเอียด (.dcol) แล้วแสดงรายละเอียดเป็นบรรทัดเล็กใต้ชื่อ (.sub) แทน ตารางจึงพอดีจอ
      const sub = `เก็บ ${f.piles} กอง ${sg(f.pile)} · ${end}${f.pen ? ' · โทษ -' + f.pen : ''}${s.chal && f.chal ? ' · ท้าทาย ' + sg(f.chal) : ''}`;
      return `<tr class="${i === me ? 'me' : ''}"><td>${medal(r)}</td><td class="nmc">${nm(i)}<div class="sub">${sub}</div></td>
        <td class="dcol">${f.piles} กอง ${sg(f.pile)}</td><td class="dcol">${end}</td><td class="dcol">${f.pen ? '-' + f.pen : '0'}</td>${s.chal ? `<td class="dcol">${sg(f.chal || 0)}</td>` : ''}<td><b>${f.total}</b></td></tr>`;
    }).join('');
    const gameTable = `<div class="scroll"><table class="lbt endt"><tr><th>#</th><th>ชื่อ</th><th class="dcol">เก็บกอง</th><th class="dcol">จบเกม</th><th class="dcol">โทษ</th>${s.chal ? '<th class="dcol">ท้าทาย</th>' : ''}<th>รวม</th></tr>${gameRows}</table></div>`;
    let title, body, isFinal = true, myRank;
    if (M) {
      const ms = matchStanding(M, s);
      isFinal = M.k >= M.n - 1;
      myRank = ms.ranks[me];
      const head = ms.games.map((_, k) => `<th class="dcol">เกม ${k + 1}</th>`).join('');
      const rows = ms.order.map(i => `<tr class="${i === me ? 'me' : ''}"><td>${medal(ms.ranks[i])}</td><td class="nmc">${nm(i)}<div class="sub">${ms.games.map((g, k) => `เกม ${k + 1}: ${g.final[i] ? g.final[i].total : 0}`).join(' · ')}</div></td>
        ${ms.games.map(g => `<td class="dcol">${g.final[i] ? g.final[i].total : 0}</td>`).join('')}<td><b>${ms.tot[i]}</b></td><td>${ms.piles[i]}</td></tr>`).join('');
      const standTable = `<div class="scroll"><table class="lbt endt"><tr><th>#</th><th>ชื่อ</th>${head}<th>รวม</th><th>กอง</th></tr>${rows}</table></div>`;
      const nextStarter = !isFinal ? esc(s.seats[(M.k + 1) % s.seats.length].name) : '';
      title = isFinal ? (myRank === 1 ? I('trophy') + ' จบแมตช์ · คุณชนะ!' : `${I('flag')} จบแมตช์ · คุณได้อันดับ ${myRank}`) : `${I('flag')} จบเกมที่ ${M.k + 1} จาก ${M.n}`;
      body = `<h3 style="margin:0 0 6px">ผลเกมนี้</h3>${gameTable}
        <h3 style="margin:14px 0 6px">${isFinal ? 'สรุปแมตช์' : 'คะแนนสะสม'}</h3>${standTable}
        ${!isFinal ? `<p class="mut" style="margin:6px 0 0">เกมถัดไป: <b>${nextStarter}</b> เป็นคนเริ่ม (แจกการ์ด)</p>` : ''}`;
    } else {
      myRank = s.ranks[me] || 0;
      const tie = s.order.filter(i => s.ranks[i] === 1).length > 1;
      title = `${I('flag')} จบเกม · ${myRank === 1 ? (tie ? 'คุณได้อันดับ 1 ร่วม! ' + I('trophy') : 'คุณชนะ! ' + I('trophy')) : 'คุณได้อันดับ ' + myRank}`;
      body = gameTable;
    }
    if (G.spectate) title = M ? (isFinal ? I('flag') + ' จบแมตช์' : `${I('flag')} จบเกมที่ ${M.k + 1} จาก ${M.n}`) : I('flag') + ' จบเกม';
    if (isFinal && myRank === 1 && !G.spectate) { Snd.win(); confetti(); }
    let acts;
    const host = isHostMe();
    G.endHost = host;
    const exitLbl = G.mode === 'solo' ? 'หน้าหลัก' : 'ออกจากห้อง';
    const tourRoom = G.mode === 'online' && G.room && G.room.tour;
    if (G.spectate) acts = `<button class="btn gh" id="eHome">ออกจากการชม</button><button class="btn sec" data-close>${M && !isFinal ? 'ชมเกมถัดไป' : 'ดูกระดาน'}</button>`;
    else if (tourRoom) acts = M && !isFinal ? `<button class="btn sec" data-close>เกมที่ ${M.k + 2} จะเริ่มเองใน ${Math.round(TR.NEXT_GAME_MS / 1000)} วินาที</button>` : `<button class="btn" id="eHome">${I('bracket')} กลับหน้าทัวร์นาเมนต์</button>`;
    else if (M && !isFinal) acts = `<button class="btn gh" id="eHome">${exitLbl}</button>` + (host ? `<button class="btn" id="eNext">${I('play')} เกมถัดไป (${M.k + 2}/${M.n})</button>` : `<button class="btn sec" data-close>รอเจ้าของห้องเริ่มเกมถัดไป</button>`);
    else if (G.mode === 'solo') acts = `<button class="btn gh" id="eHome">หน้าหลัก</button><button class="btn" id="eAgain">${I('repeat')} เล่นอีกครั้ง</button>`;
    else if (host) acts = `<button class="btn gh" id="eHome">ออกจากห้อง</button><button class="btn" id="eAgain">${I('repeat')} เล่นอีกรอบ</button>`;
    else acts = `<button class="btn gh" id="eHome">ออกจากห้อง</button><button class="btn sec" data-close>รอเจ้าของห้องเริ่มรอบใหม่</button>`;
    const myKey = 'er_aw_' + (M ? M.id : s.gid);
    openModal(`<h2>${title}</h2>${body}
      <p class="mut" style="font-size:.85rem;margin:6px 0 0">แต้มเท่ากัน → เก็บกองได้มากกว่าชนะ ถ้ายังเท่ากันได้อันดับร่วม${M && !isFinal ? ' · XP ให้ตอนจบแมตช์' : ''}</p>
      ${isFinal && !G.spectate ? awardHTML(G.myAward && G.myAward.key === myKey ? G.myAward : null) : ''}
      <div class="acts">${acts}</div>`);
    const eh = $('#eHome');
    if (eh) eh.onclick = () => { if (G.mode === 'online') leaveRoom(); else { G.mode = null; resetGameLocal(); closeModal(); show('sHome'); } };
    const ag = $('#eAgain');
    if (ag) ag.onclick = () => { closeModal(); if (G.mode === 'solo') startSolo(); else playAgainOnline(); };
    const nx = $('#eNext');
    if (nx) nx.onclick = () => { nx.disabled = true; nextMatchGame(); };
  }

  /* ---------------- หน้าต่างอื่น ๆ ---------------- */
  function showHow() {
    openModal(`<h2>${I('book')} วิธีเล่น</h2><div class="howto"><ol>
      <li>ผู้เล่นคนแรก (เจ้าของห้อง) แจกการ์ดเริ่มจากตนเอง เวียนตามเข็มนาฬิกา คนละ 5 ใบ</li>
      <li>หงายการ์ดกลางวง 4–8 ใบตามที่ตั้งไว้ก่อนเริ่มเกม (ค่าเริ่มต้น 4 ใบ) ชุดละ 1 ใบ เกมใช้การ์ดเฉพาะชุดที่หงาย ชุดละ 10 ใบ การ์ดที่เหลือเป็นกองจั่วตรงกลาง</li>
      <li>การ์ดทุกใบมีแต้ม <b>1 ถึง 3</b> ตามความยาก (มุมซ้ายบนของการ์ด): ตัวเลขน้อย 1 แต้ม · ตัวเลขกลาง 2 แต้ม · ตัวเลขมากและการ์ดภาพ 3 แต้ม</li>
      <li>ผลัดกันเล่นตามเข็มนาฬิกา ถึงตาเรา เลือกการ์ด 1 ใบ วางบนกองที่เป็น <b>อัตราส่วนที่เท่ากัน</b></li>
      <li>${I('layers')} <b>เก็บกอง</b> กองไหนมีการ์ดครบตามจำนวนที่ตั้งไว้ก่อนเริ่มเกม (3–8 ใบ ค่าเริ่มต้น 6 ใบ ดูได้จากตัวเลขใต้กอง เช่น 5/6) คนที่ลงใบสุดท้ายได้เก็บกอง ได้แต้มรวมทั้งกอง แล้วเปิดใบใหม่จากกองจั่วมาแทน</li>
      <li>ไม่มีใบไหนเท่ากับกองใดเลย → กด <b>"ไม่มีใบเท่ากัน – จั่ว"</b> จั่วจนเจอใบที่ลงได้ แล้วต้องลงใบนั้นทันที (ถ้ากองจั่วหมด = ผ่านตา)</li>
      <li>${I('wrong')} วางผิดกอง หรือกดจั่วทั้งที่มีใบลงได้ → ระบบอธิบาย จั่วโทษ 1 ใบ <b>หัก 1 แต้ม</b> และเสียตา · หมดเวลา (หรือถูกเจ้าของห้องข้ามตา) → จั่วโทษ 1 ใบ และหัก 1 แต้ม</li>
      <li>มีคนลงหมดมือ → เล่นต่อจนครบรอบ (ทุกคนได้จำนวนตาเท่ากัน) แล้วจบเกม</li>
      <li>${I('calc')} <b>แต้มรวม</b> = แต้มกองที่เก็บได้ + หมดมือ +3 / ค้างมือ หักตามแต้มบนการ์ดที่ค้าง − แต้มโทษ (+ แต้มท้าทาย ถ้าเปิดโหมดท้าทาย) · แต้มเท่ากัน เก็บกองได้มากกว่าชนะ</li>
      <li>${I('shuffle')} อัตราส่วนของทุกชุดและภาพบนการ์ด สุ่มใหม่ทุกเกม ต้องคิดทุกครั้ง จำไม่ได้</li>
      <li>${I('target')} <b>โหมดท้าทาย</b> (เลือกเปิดได้ตอนตั้งค่าเกม 3 / 5 / 8 วินาที): วางการ์ดแล้วระบบยังไม่บอกว่าถูกหรือผิด ผู้เล่นคนอื่นกด <b>"ท้าทาย!"</b> ได้ภายในเวลาที่ตั้ง คนกดก่อนได้สิทธิ์ · ท้าทายถูก (วางผิดจริง) ผู้ท้าทาย <b>+${E.CHAL_WIN}</b> แต้ม · ท้าทายผิด (วางถูก) ผู้ท้าทาย <b>-${E.CHAL_LOSE}</b> แต้ม · วางผิดแต่ไม่มีใครท้าทาย ระบบจับได้ การ์ดกลับเข้ามือ จั่วโทษ 1 ใบ และหัก 1 แต้มตามปกติ · แต้มท้าทายรวมในแต้มรวม</li>
      <li>${I('trophy')} <b>โหมดแมตช์</b> (เลือกได้ทั้งเล่นเดี่ยวและในห้อง): เล่นเท่าจำนวนผู้เล่น ทุกคนได้เป็นคนเริ่มคนละครั้ง รวมแต้มทุกเกมหาผู้ชนะ</li>
      <li>การ์ดภาพ: นับจำนวนสิ่งของซ้ายและขวา เช่น 🍎🍎 : 🍊🍊🍊 คือ 2 : 3</li></ol>
      <p>${I('bulb')} <b>เคล็ดลับ</b> ทำให้เป็นอย่างต่ำก่อน หรือใช้การคูณไขว้ a : b = c : d เมื่อ a × d = b × c</p>
      <p>${I('star')} <b>XP</b> (เฉพาะผู้ที่สมัครสมาชิกแล้ว) ลงถูก +10 · ลงภายใน 3 วินาที +5 · ถูกติดกัน 3 ครั้งขึ้นไปได้โบนัส · อันดับ 1/2/3 ได้ +50/+30/+20<br>
      แล้วคูณตามคู่แข่ง (เฉลี่ยทุกคน): บอทง่าย ×0.5 · ปานกลาง ×1 · ยาก ×1.5 · เพื่อนจริง ×2 · เล่นกับบอทล้วนมีเพดาน XP ต่อวันตามที่ครูตั้ง</p></div>
      <div class="acts"><button class="btn" data-close>เข้าใจแล้ว</button></div>`);
  }
  function showBadges() {
    if (!isStudent()) { openModal(`<h2>${I('medal')} เหรียญของฉัน</h2><p>ผู้เยี่ยมชมยังไม่มีเหรียญ สมัครสมาชิกหรือเข้าสู่ระบบ เพื่อสะสมเหรียญและ XP</p><div class="acts"><button class="btn" data-close>ปิด</button></div>`); return; }
    openModal(`<h2>${I('medal')} เหรียญของฉัน (${BADGES.filter(b => P.badges[b.id]).length}/${BADGES.length})</h2>
      <div class="bgrid">${BADGES.map(b => `<div class="b ${P.badges[b.id] ? '' : 'lock'}"><div class="ic">${b.ic}</div><div class="t">${b.name}</div><div class="d">${b.desc}</div></div>`).join('')}</div>
      <div class="acts"><button class="btn" data-close>ปิด</button></div>`);
  }
  async function showBoard() {
    openModal(`<h2>${I('trophy')} กระดานจัดอันดับ</h2><div id="lbList" class="mut">กำลังโหลด…</div>
      <div class="acts"><button class="btn" data-close>ปิด</button></div>`);
    if (!db || !uid) { $('#lbList').innerHTML = 'ต้องเชื่อมต่อ Firebase ก่อนจึงจะดูอันดับรวมได้'; return; }
    try {
      const snap = await db.ref('profiles').orderByChild('xp').limitToLast(50).get();
      const rows = []; snap.forEach(c => { rows.push(Object.assign({ id: c.key }, c.val())); });
      rows.reverse();
      if (!rows.length) { $('#lbList').innerHTML = 'ยังไม่มีใครติดอันดับ — เล่นเกมแรกเลย!'; return; }
      $('#lbList').innerHTML = `<table class="lbt"><tr><th>#</th><th>ชื่อ</th><th>Lv</th><th>XP</th><th>ชนะ</th><th>${I('medal')}</th></tr>${rows.map((r, i) => `
        <tr class="${isStudent() && r.id === ACC.key ? 'me' : ''}"><td>${['🥇', '🥈', '🥉'][i] || i + 1}</td><td>${esc(r.player || r.name)}<div class="mut" style="font-size:.8rem">${esc(r.type === 'student' ? r.cls || '' : 'บุคคลทั่วไป')}</div></td><td>${levelOf(r.xp || 0).lv}</td><td>${r.xp || 0}</td><td>${r.wins || 0}</td><td>${Object.keys(r.badges || {}).length}</td></tr>`).join('')}</table>`;
    } catch (e) { $('#lbList').innerHTML = 'โหลดอันดับไม่ได้: ' + esc(e.message); }
  }

  /* ---------------- ทัวร์นาเมนต์ (ฝั่งผู้แข่ง) ---------------- */
  const TR = window.RatioTour;
  const TOUR = { tid: null, ref: null, T: null, tick: null, clock: null };
  G.tourSkip = {};
  function tourPrompt() {
    openModal(`<h2>${I('bracket')} ทัวร์นาเมนต์</h2>
      <p class="mut" style="margin:0 0 8px">ใส่รหัสทัวร์นาเมนต์ 6 หลักที่ครูให้ (หรือสแกน QR จากครู)</p>
      <input id="tCode" inputmode="numeric" maxlength="6" placeholder="รหัส 6 หลัก" style="font-size:1.6rem;text-align:center;letter-spacing:6px">
      <div class="acts"><button class="btn gh" data-close>ยกเลิก</button><button class="btn" id="tGo">เปิดดู</button></div>`);
    $('#tCode').focus();
    const go = () => { const c = $('#tCode').value.trim(); if (/^\d{6}$/.test(c)) { closeModal(); openTour(c); } else toast('รหัสทัวร์นาเมนต์ต้องเป็นตัวเลข 6 หลัก', 'bad'); };
    $('#tGo').onclick = go;
    $('#tCode').onkeydown = e => { if (e.key === 'Enter') go(); };
  }
  async function openTour(tid) {
    if (!db || !uid) return toast('ยังเชื่อมต่อ Firebase ไม่ได้', 'bad');
    if (TOUR.tid === tid && TOUR.ref) { show('sTour'); renderTour(); return; }
    try {
      const snap = await db.ref('tournaments/' + tid).get();
      if (!snap.exists()) return toast('ไม่พบทัวร์นาเมนต์ ' + esc(tid), 'bad');
    } catch (e) { return toast('เปิดทัวร์นาเมนต์ไม่ได้: ' + esc(e.message), 'bad'); }
    closeTour();
    TOUR.tid = tid; TOUR.ref = db.ref('tournaments/' + tid);
    TOUR.ref.on('value', sn => { TOUR.T = sn.exists() ? TR.normalize(sn.val()) : null; renderTour(); });
    // ทุกเครื่องที่เปิดหน้าทัวร์ช่วยเดินระบบ (เริ่มรอบ สร้างห้อง อ่านผล)
    TOUR.tick = setInterval(() => { const T = TOUR.T; if (T && T.status !== 'done') TR.tick(db, tid, uid, nowMs()).catch(e => console.warn(e)); }, 3000);
    TOUR.clock = setInterval(() => { $$('#sTour [data-count]').forEach(x => { x.textContent = 'เริ่มใน ' + Math.max(0, Math.ceil((+x.dataset.count - nowMs()) / 1000)) + ' วิ'; }); }, 1000);
    show('sTour');
  }
  function closeTour() {
    if (TOUR.ref) TOUR.ref.off();
    clearInterval(TOUR.tick); clearInterval(TOUR.clock);
    TOUR.tid = null; TOUR.ref = null; TOUR.T = null;
  }
  const myTourKey = () => isStudent() ? ACC.key : null;
  function renderTour() {
    const T = TOUR.T;
    if (!TOUR.tid) return;
    if (!T) { $('#tTitle').innerHTML = ''; $('#tMe').innerHTML = ''; $('#tBody').innerHTML = '<p class="mut">ทัวร์นาเมนต์นี้ถูกลบแล้ว</p>'; return; }
    const key = myTourKey(), joined = !!(key && T.players[key]);
    const n = TR.playerCount(T);
    const ST = { open: 'รับสมัคร', running: 'กำลังแข่ง', done: 'จบแล้ว' };
    $('#tTitle').innerHTML = `<div class="ttl">${I('bracket')} ${esc(T.name || 'ทัวร์นาเมนต์')}</div>
      <div class="mut" style="font-size:.9rem">รหัส ${esc(TOUR.tid)} · ${TR.TYPE_TH[T.type] || ''} · <span class="ttag ${T.status === 'running' ? 'live' : T.status === 'done' ? 'done' : 'wait'}">${ST[T.status] || ''}</span></div>
      <div class="mut" style="font-size:.85rem">${T.type === 'knock' ? `กลุ่มละไม่เกิน ${T.groupSize} คน · เข้ารอบกลุ่มละ ${T.advance} คน · เท่ากันดูวางผิดน้อยกว่า` : T.type === 'bracket' ? 'แพ้คัดออก 1 ต่อ 1 คู่ละ 2 เกม (สลับคนเริ่ม) รวมแต้ม ผู้ชนะเข้ารอบถัดไป · มีชิงที่ 3 · แต้มเท่ากันดูกองที่เก็บได้ แล้วดูวางผิดน้อยกว่า' : 'พบกันหมด คู่ละ 2 เกม (สลับคนเริ่ม) รวมแต้ม · ชนะ 3 เสมอ 1 แพ้ 0'} · ผู้เล่นไม่ลงตัวเติมบอทระดับ${TR.LV_TH[T.botLevel] || TR.LV_TH.medium} · การ์ดหงาย ${E.pilesOf(T.piles)} ใบ · เก็บกองเมื่อครบ ${E.collectOf(T.collect)} ใบ${E.chalOf(T.chal) ? ` · โหมดท้าทาย ${E.chalOf(T.chal)} วินาที` : ''}</div>`;
    let me = '';
    if (T.status === 'open') {
      me += `<div class="tbox"><b>ผู้สมัคร ${n}/${T.cap} คน</b> <span class="mut" style="font-size:.85rem">ครบแล้วระบบจัดตารางให้เอง รอบแรกเริ่มหลังครบ ${Math.round(TR.FIRST_MS / 1000)} วินาที</span>`;
      if (!isStudent()) me += `<p style="margin:8px 0">ต้องเข้าสู่ระบบหรือสมัครสมาชิกก่อน จึงสมัครแข่งได้</p><button class="btn" id="tLogin">${I('lock')} เข้าสู่ระบบ / สมัครสมาชิก</button>`;
      else if (joined) me += `<p style="margin:8px 0">${I('check')} คุณสมัครแข่งแล้ว รอให้ผู้สมัครครบ แล้วเปิดหน้านี้ค้างไว้ ระบบจะพาเข้าห้องแข่งเอง</p><button class="btn gh sm" id="tLeave">ยกเลิกการสมัคร</button>`;
      else me += `<p style="margin:8px 0"></p><button class="btn" id="tJoin" ${n >= T.cap ? 'disabled' : ''}>${n >= T.cap ? 'ผู้สมัครเต็มแล้ว' : I('pen') + ' สมัครแข่ง'}</button>`;
      me += `<div class="setcards" style="margin-top:8px">${Object.keys(T.players).sort((a, b) => (T.players[a].joinedAt || 0) - (T.players[b].joinedAt || 0)).map(k => `<span class="pool ${k === key ? 'mine' : ''}">${esc(T.players[k].name)}</span>`).join('')}</div></div>`;
    } else if (T.status === 'running' && joined) {
      const lm = TR.myLiveMatch(T, key);
      if (lm) me += `<div class="tbox mine"><b>ถึงคิวแข่งของคุณแล้ว!</b> <button class="btn" id="tEnter" data-room="${lm.room}">${I('play')} เข้าห้องแข่ง</button></div>`;
      else me += '<div class="tbox"><span class="mut">รอคิวแข่งรอบถัดไป · เปิดหน้านี้ค้างไว้ ระบบจะพาเข้าห้องแข่งเอง</span></div>';
      // ถึงคิวแล้ว พาเข้าห้องเอง (ยกเว้นเพิ่งกดออกจากห้องนั้น)
      if (lm && !G.mode && $('#sTour').classList.contains('on') && !G.tourSkip[lm.room]) { G.tourSkip[lm.room] = true; joinRoom(lm.room); }
    }
    $('#tMe').innerHTML = me;
    $('#tBody').innerHTML = TR.html(T, { me: key, now: nowMs() });
    const b1 = $('#tJoin'), b2 = $('#tLeave'), b3 = $('#tLogin'), b4 = $('#tEnter');
    if (b1) b1.onclick = () => tourRegister(true);
    if (b2) b2.onclick = () => tourRegister(false);
    if (b3) b3.onclick = () => { G.backToTour = true; show('sHome'); toast('เข้าสู่ระบบหรือสมัครเสร็จแล้ว ระบบจะพากลับหน้าทัวร์นาเมนต์ให้'); };
    if (b4) b4.onclick = () => joinRoom(b4.dataset.room);
  }
  async function tourRegister(on) {
    const key = myTourKey(); if (!key || !TOUR.ref) return;
    const info = { name: myName(), cls: P.type === 'student' ? (P.cls || '') : 'บุคคลทั่วไป', uid, joinedAt: nowMs() };
    let why = '';
    try {
      const r = await TOUR.ref.transaction(cur => {
        if (!cur) return;
        if (cur.status !== 'open') { why = 'ปิดรับสมัครแล้ว'; return; }
        const ps = cur.players || {};
        if (on) {
          if (ps[key]) return;
          if (Object.keys(ps).length >= cur.cap) { why = 'ผู้สมัครเต็มแล้ว'; return; }
          ps[key] = info;
        } else {
          if (!ps[key]) return;
          delete ps[key];
        }
        cur.players = ps;
        return cur;
      });
      if (r.committed) toast(on ? I('check') + ' สมัครแข่งแล้ว' : 'ยกเลิกการสมัครแล้ว', on ? 'ok' : '');
      else if (why) toast(why, 'bad');
    } catch (e) { toast('ทำรายการไม่ได้: ' + esc(e.message), 'bad'); }
  }

  /* ---------------- โหมดผู้ชม (?watch=รหัสห้อง) ---------------- */
  function watchRoom(code) {
    detachRoom(); resetGameLocal();
    G.mode = 'online'; G.spectate = true; G.eye = false; G.code = code; G.mySeat = -1;
    G.roomRef = db.ref('rooms/' + code);
    G.roomRef.on('value', onRoom);
    show('sGame');
  }
  function exitWatch() {
    if (G.roomRef) G.roomRef.off();
    G.roomRef = null; G.room = null; G.spectate = false; G.eye = false; G.mode = null;
    resetGameLocal(); closeModal();
    show(TOUR.ref ? 'sTour' : 'sHome');
  }

  /* ---------------- ปุ่มต่าง ๆ ---------------- */
  $('#inName').value = guestName;
  $('#inName').addEventListener('change', () => { const n = $('#inName').value.trim(); if (n) { guestName = n; try { localStorage.setItem('er_guest', n); } catch (e) { } } });
  $('#bSolo').onclick = soloSetup;
  $('#bCreate').onclick = createRoom;
  $('#bJoin').onclick = joinPrompt;
  $('#bBoard').onclick = showBoard;
  $('#bBadges').onclick = showBadges;
  $('#bHow').onclick = showHow;
  $('#bTour').onclick = tourPrompt;
  $('#tBack').onclick = () => { closeTour(); show('sHome'); };
  $('#gEye').onclick = () => { G.eye = !G.eye; renderGame(false, -1, -1); };
  /* พักเกม (เฉพาะเล่นกับบอท): หยุดเวลาและบอทไว้ เล่นต่อแล้วเวลาที่เหลือของตาเท่าเดิม */
  function pauseGame() {
    const s = G.state;
    if (G.mode !== 'solo' || !s || s.phase !== 'playing' || G.paused) return;
    G.paused = { at: nowMs() };
    openModal(`<h2>${I('pause')} พักเกม</h2>
      <p class="mut" style="margin:0 0 14px">เวลาและบอทหยุดรอไว้ กด "เล่นต่อ" เพื่อกลับไปเล่นจากจุดเดิม</p>
      <div class="acts"><button class="btn full" id="pzGo">${I('play')} เล่นต่อ</button></div>`);
    $('#pzGo').onclick = () => closeModal();
  }
  function resumeGame() {
    const p = G.paused; G.paused = null;
    if (!p) return;
    const s = G.state;
    const dt = Math.max(0, nowMs() - p.at);
    if (G.mode === 'solo' && s && s.phase === 'playing') {
      s.turnStart += dt;   // เลื่อนเวลาเริ่มตาออกไปเท่าที่พัก
      if (s.pend) { s.pend.at += dt; s.pend.until += dt; if (G.chalPlan && G.chalPlan.id === s.pend.id) G.chalPlan.t += dt; }   // เวลาท้าทายที่เหลือเท่าเดิม
    }
    G.botSeq = -1;
    updateTimer();
  }
  $('#gPause').onclick = pauseGame;
  $('#gHelp').onclick = showHow;
  $('#gDraw').onclick = tryClaim;
  $('#gChal').onclick = tryChallenge;
  $('#gSkip').onclick = trySkip;
  $('#lbMode').onchange = () => { if (G.roomRef) G.roomRef.child('settings/match').set($('#lbMode').value === 'match'); };
  $('#lbAddBot').onclick = addBot;
  $('#lbStart').onclick = startOnline;
  $('#lbLeave').onclick = leaveRoom;
  $('#lbShare').onclick = shareLink;
  $('#lbCopy').onclick = copyLink;
  $('#lbTimer').onchange = () => { if (G.roomRef) G.roomRef.child('settings/turnTime').set(+$('#lbTimer').value || 0); };
  $('#lbPiles').onchange = () => { if (G.roomRef) G.roomRef.child('settings/piles').set(E.pilesOf($('#lbPiles').value)); };
  $('#lbCollect').onchange = () => { if (G.roomRef) G.roomRef.child('settings/collect').set(E.collectOf($('#lbCollect').value)); };
  $('#lbChal').onchange = () => { if (G.roomRef) G.roomRef.child('settings/chal').set(E.chalOf($('#lbChal').value)); };
  $('#gSound').innerHTML = Snd.on ? I('sound') : I('mute');
  $('#gSound').onclick = () => { Snd.on = !Snd.on; localStorage.setItem('er_snd', Snd.on ? '1' : '0'); $('#gSound').innerHTML = Snd.on ? I('sound') : I('mute'); };
  $('#gExit').onclick = () => {
    if (G.spectate) return exitWatch();
    const playing = G.state && G.state.phase === 'playing';
    openModal(`<h2>ออกจากเกม?</h2><p>${playing ? (G.mode === 'online' ? 'ถ้าออกระหว่างเกม บอทจะเล่นแทนคุณ และคุณจะไม่ได้ XP จากเกมนี้ (กลับเข้าห้องเดิมด้วยรหัสเดิมได้)' : 'เกมนี้จะไม่ถูกบันทึก XP') : 'กลับไปหน้าหลัก'}</p>
      <div class="acts"><button class="btn gh" data-close>เล่นต่อ</button><button class="btn red" id="xGo">ออก</button></div>`);
    $('#xGo').onclick = () => { if (G.mode === 'online') leaveRoom(); else { G.mode = null; resetGameLocal(); closeModal(); show('sHome'); } };
  };

  renderProfile();
  setNet(false, 'กำลังเชื่อมต่อ…');
  initFirebase();
})();
