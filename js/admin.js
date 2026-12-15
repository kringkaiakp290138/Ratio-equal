/* =========================================================
   หลังบ้านครู: ดู/ลบห้อง, กระดานอันดับ, ดูชุดการ์ด
   ========================================================= */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const C = window.RatioCards;
  const I = n => `<i class="ico i-${n}"></i>`;   // ไอคอนเส้นแบน (css/icons.css)
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SIX_HOURS = 6 * 3600 * 1000;

  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = msg;
    $('#toasts').appendChild(t); setTimeout(() => t.remove(), 3000);
  }
  // ---------- กล่องข้อความแบบเดียวกับหน้าเกม (แทน confirm / prompt ของเบราว์เซอร์) ----------
  // dlg({ icon, title, html, input: { value, placeholder, readonly }, ok, cancel, danger }) → Promise<string|true|null>
  function dlg(o) {
    return new Promise(res => {
      const inp = o.input ? `<input id="dlgIn" value="${esc(o.input.value || '')}" placeholder="${esc(o.input.placeholder || '')}" ${o.input.readonly ? 'readonly' : ''} maxlength="60" style="margin-top:6px">` : '';
      $('#mbox').innerHTML = `<h2>${o.icon || ''} ${esc(o.title)}</h2>${o.html ? `<p class="mut" style="margin:0 0 6px">${o.html}</p>` : ''}${inp}
        <div class="acts">${o.cancel === false ? '' : `<button class="btn gh" id="dlgNo">${esc(o.cancel || 'ยกเลิก')}</button>`}<button class="btn ${o.danger ? 'red' : ''}" id="dlgOk">${esc(o.ok || 'ตกลง')}</button></div>`;
      const box = $('#modal'); box.classList.add('on');
      const done = v => { box.classList.remove('on'); box.onclick = null; document.removeEventListener('keydown', key); res(v); };
      const ok = () => done(o.input ? $('#dlgIn').value.trim() : true);
      const key = e => { if (e.key === 'Escape') done(null); else if (e.key === 'Enter') ok(); };
      document.addEventListener('keydown', key);
      box.onclick = e => { if (e.target === box) done(null); };
      $('#dlgOk').onclick = ok;
      const no = $('#dlgNo'); if (no) no.onclick = () => done(null);
      const fi = $('#dlgIn'); if (fi) { fi.focus(); fi.select(); } else $('#dlgOk').focus();
    });
  }
  const ask = (title, html, ok, icon) => dlg({ icon: icon || I('trash'), title, html, ok: ok || 'ลบ', danger: true }).then(v => !!v);
  const showCopy = (title, text) => dlg({ icon: I('copy'), title, html: 'กดค้างที่ข้อความแล้วเลือกคัดลอก', input: { value: text, readonly: true }, ok: 'ปิด', cancel: false });
  function copyText(text, title) {
    (navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(text) : Promise.reject())
      .then(() => toast(I('copy') + ' คัดลอกแล้ว'), () => showCopy(title || 'คัดลอกข้อความนี้', text));
  }
  // บันทึกไม่สำเร็จ → บอกสาเหตุแทนการเงียบ
  function failMsg(e) {
    const m = String((e && (e.code || e.message)) || e);
    return /permission/i.test(m) ? I('stop') + ' ไม่มีสิทธิ์บันทึก: ตรวจกฎฐานข้อมูลใน Firebase ว่าใส่อีเมลครูครบทุกจุดแล้วกด Publish' : I('warn') + ' บันทึกไม่สำเร็จ: ' + esc(m);
  }
  function save(promise, okMsg) {
    let fin = false;
    const t = setTimeout(() => { if (!fin) toast(I('hourglass') + ' ยังบันทึกไม่ได้ ตรวจการเชื่อมต่ออินเทอร์เน็ต'); }, 8000);
    return Promise.resolve(promise).then(v => { fin = true; clearTimeout(t); if (okMsg) toast(okMsg); return true; },
      e => { fin = true; clearTimeout(t); toast(failMsg(e)); return false; });
  }
  function levelOf(xp) { let lv = 1; while (xp >= 50 * lv * (lv + 1)) lv++; return lv; }
  function thaiTime(ms) { return ms ? new Date(ms).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' }) : '-'; }

  // คลังอัตราส่วน + ตัวอย่างสำรับ (ไม่ต้องล็อกอินก็แสดงได้)
  function renderCards() {
    $('#poolList').innerHTML = C.POOL.map(([a, b]) => `<span class="pool">${a} : ${b}</span>`).join('');
    const st = C.randomSetup(), D = C.makeDeck(st.bases, st.pics);
    let h = '';
    st.bases.forEach(([a, b], s) => {
      const cards = D.CARDS.filter(c => c.set === s);
      h += `<div class="setbox"><h3>ชุดที่ ${s + 1} · อัตราส่วนอย่างต่ำ ${a} : ${b}</h3><div class="setcards">${cards.map(c => D.cardHTML(c.id)).join('')}</div></div>`;
    });
    $('#cardSets').innerHTML = h;
  }
  $('#cdRand').onclick = renderCards;
  renderCards();

  /* ---------- ด่านรหัส 6 หลัก: ต้องผ่านทุกครั้งที่เปิดหน้านี้ ก่อนเห็นหน้าเข้าสู่ระบบ ----------
     เก็บเฉพาะค่าแฮช (ไม่เก็บตัวรหัส) · ผิด 5 ครั้ง ล็อก 5 นาที
     หมายเหตุ: เป็นด่านกันคนทั่วไปที่ทำงานในเบราว์เซอร์ ความปลอดภัยของข้อมูลจริงยังอยู่ที่บัญชีครู + กฎฐานข้อมูล */
  const GATE_HASH = '02837765212eaed688d310fe0288d8db1ada390fbb264d798d60031633f5fa9c';
  const GATE_SALT = 'ratio-equal-admin-gate-v1:';
  const GATE_KEY = 'reAdminGate', GATE_MAX = 5, GATE_LOCK = 5 * 60 * 1000;
  let gateOk = false, onUnlock = () => {}, gateTimer = null;
  const gateRead = () => { try { return JSON.parse(localStorage.getItem(GATE_KEY)) || {}; } catch (e) { return {}; } };
  const gateWrite = v => { try { localStorage.setItem(GATE_KEY, JSON.stringify(v)); } catch (e) { /* ไม่มีที่เก็บ */ } };
  async function sha256(t) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  function gateLockUI() {
    const g = gateRead(), left = (g.until || 0) - Date.now();
    const locked = left > 0;
    $('#gPin').disabled = locked; $('#gGo').disabled = locked;
    clearTimeout(gateTimer);
    if (locked) {
      const sec = Math.ceil(left / 1000);
      $('#gErr').textContent = `กรอกผิด ${GATE_MAX} ครั้ง ลองใหม่ได้ในอีก ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} นาที`;
      gateTimer = setTimeout(gateLockUI, 1000);
    } else if (g.until) { gateWrite({ fails: 0 }); $('#gErr').textContent = ''; $('#gPin').focus(); }
    return locked;
  }
  async function gateTry() {
    if (gateOk || gateLockUI()) return;
    const v = $('#gPin').value.trim();
    if (!/^\d{6}$/.test(v)) { $('#gErr').textContent = 'กรอกรหัสเป็นตัวเลข 6 หลัก'; return; }
    let h = '';
    try { h = await sha256(GATE_SALT + v); } catch (e) { $('#gErr').textContent = 'เบราว์เซอร์นี้ตรวจรหัสไม่ได้ (ต้องเปิดผ่าน https)'; return; }
    if (h === GATE_HASH) {
      gateOk = true; gateWrite({ fails: 0 });
      $('#gPin').value = ''; $('#vGate').classList.add('hide');
      onUnlock();
      return;
    }
    const g = gateRead(), fails = (g.fails || 0) + 1;
    $('#gPin').value = '';
    if (fails >= GATE_MAX) { gateWrite({ fails: 0, until: Date.now() + GATE_LOCK }); gateLockUI(); }
    else { gateWrite({ fails }); $('#gErr').textContent = `รหัสไม่ถูกต้อง (เหลือ ${GATE_MAX - fails} ครั้ง)`; $('#gPin').focus(); }
  }
  $('#gGo').onclick = gateTry;
  $('#gPin').onkeydown = e => { if (e.key === 'Enter') gateTry(); };
  $('#gPin').oninput = () => { $('#gPin').value = $('#gPin').value.replace(/\D/g, '').slice(0, 6); };
  if (!gateLockUI()) $('#gPin').focus();

  const cfg = window.FIREBASE_CONFIG || {};
  if (!cfg.apiKey || !cfg.databaseURL || typeof firebase === 'undefined') {
    onUnlock = () => $('#vLogin').classList.remove('hide');
    $('#aErr').textContent = 'ยังไม่ได้ใส่ค่า Firebase ในไฟล์ js/firebase-config.js';
    $('#aLogin').disabled = true;
    return;
  }
  firebase.initializeApp(cfg);
  const auth = firebase.auth(), db = firebase.database();
  let rooms = {}, profiles = {}, mistakes = {}, classes = {}, tours = {};

  let authUser, authKnown = false;
  auth.onAuthStateChanged(u => { authUser = u; authKnown = true; if (gateOk) applyUser(u); });
  onUnlock = () => { if (authKnown) applyUser(authUser); };   // ยังไม่รู้สถานะบัญชี: รอ onAuthStateChanged
  function applyUser(u) {
    const teacher = u && !u.isAnonymous && !/@players\.ratio-equal\.app$/.test(u.email || '');
    $('#vLogin').classList.toggle('hide', !!teacher);
    $('#vDash').classList.toggle('hide', !teacher);
    db.ref('rooms').off(); db.ref('profiles').off(); db.ref('mistakes').off(); db.ref('classes').off(); db.ref('config').off(); db.ref('tournaments').off();
    $('#aCheck').classList.add('hide');
    if (!teacher) return;
    $('#aWho').textContent = u.email;
    checkAccess(u);
    db.ref('rooms').on('value', s => { rooms = s.val() || {}; renderRooms(); renderKpi(); }, permErr);
    db.ref('profiles').on('value', s => { profiles = s.val() || {}; renderBoard(); renderPlayers(); renderKpi(); }, permErr);
    db.ref('mistakes').on('value', s => { mistakes = s.val() || {}; renderMistakes(); }, permErr);
    db.ref('classes').on('value', s => { classes = s.val() || {}; renderClassSelects(); renderPlayers(); }, permErr);
    db.ref('tournaments').on('value', s => { tours = s.val() || {}; renderTours(); }, permErr);
    db.ref('config').on('value', s => { const v = s.val() || {}; $('#setCap').value = typeof v.soloCap === 'number' ? v.soloCap : 300; }, permErr);
  }
  // ตรวจสิทธิ์ของบัญชีครูทันทีที่เข้าสู่ระบบ: ถ้ากฎฐานข้อมูลไม่ตรง ข้อมูลที่เพิ่มจะ "ขึ้นมาแล้วหายไป"
  async function checkAccess(u) {
    const email = String(u.email || '').toLowerCase();
    const err = e => String((e && (e.code || e.message)) || e);
    let write = '', tour = '';
    try { await db.ref('config/adminCheck').set({ email, at: firebase.database.ServerValue.TIMESTAMP }); } catch (e) { write = err(e); }
    try { await db.ref('tournaments').limitToFirst(1).once('value'); } catch (e) { tour = err(e); }
    const box = $('#aCheck');
    if (!write && !tour) { box.classList.add('hide'); return; }
    const why = write
      ? `บัญชีที่เข้าสู่ระบบอยู่ (<b>${esc(email)}</b>) ยังไม่มีสิทธิ์บันทึกข้อมูล อีเมลครูในกฎฐานข้อมูลไม่ตรงกับอีเมลนี้ หรือยังไม่ได้กด Publish`
      : 'กฎฐานข้อมูลที่ Publish ไว้ยังเป็นรุ่นเก่า ยังไม่มีส่วนทัวร์นาเมนต์ (<code>tournaments</code>)';
    box.innerHTML = `<h3>${I('stop')} หลังบ้านยังบันทึกข้อมูลไม่ได้</h3>
      <div>${why} ข้อมูลที่เพิ่ม เช่น ห้องเรียน ทัวร์นาเมนต์ ค่าตั้งค่า จะขึ้นมาแวบหนึ่งแล้วหายไป</div>
      <b>วิธีแก้</b>
      <ol>
        <li>เปิด Firebase Console แล้วเลือกโปรเจกต์ของเกมนี้ <a class="btn gh sm" href="https://console.firebase.google.com/" target="_blank" rel="noopener">${I('share')} เปิด Firebase Console</a></li>
        <li>เมนูซ้าย Build → <b>Realtime Database</b> → แท็บ <b>Rules</b></li>
        <li>ลบกฎเดิมทั้งหมด แล้ววางเนื้อหาจากไฟล์ <code>database.rules.json</code> รุ่นล่าสุด</li>
        <li>แทนคำว่า <code>TEACHER_EMAIL</code> ให้ครบทั้ง <b>8 จุด</b> ด้วยอีเมล <b>${esc(email)}</b> (ตัวพิมพ์เล็กทั้งหมด) <button class="btn gh sm" id="acCopy">${I('copy')} คัดลอกอีเมล</button></li>
        <li>กด <b>Publish</b> แล้วกลับมากดปุ่มด้านล่าง</li>
      </ol>
      <button class="btn sm" id="acRetry">${I('refresh')} ตรวจสิทธิ์อีกครั้ง</button>
      <div class="mut" style="font-size:.8rem;margin-top:6px">รายละเอียด: ${esc(write || tour)}</div>`;
    box.classList.remove('hide');
    $('#acCopy').onclick = () => copyText(email, 'คัดลอกอีเมลนี้');
    $('#acRetry').onclick = async () => {
      await checkAccess(u);
      if (box.classList.contains('hide')) { toast(I('check') + ' สิทธิ์ถูกต้องแล้ว บันทึกข้อมูลได้'); setTimeout(() => location.reload(), 1200); }
    };
  }
  function permErr(e) {
    toast(I('warn') + ' อ่านข้อมูลไม่ได้: ' + esc(e.message) + '<br>ตรวจว่าใส่อีเมลครูในกฎฐานข้อมูล (Rules) ถูกต้อง');
  }

  $('#aLogin').onclick = async () => {
    $('#aErr').textContent = '';
    try { await auth.signInWithEmailAndPassword($('#aEmail').value.trim(), $('#aPass').value); }
    catch (e) { $('#aErr').textContent = 'เข้าสู่ระบบไม่ได้: อีเมลหรือรหัสผ่านไม่ถูกต้อง'; }
  };
  $('#aPass').onkeydown = e => { if (e.key === 'Enter') $('#aLogin').click(); };
  $('#aOut').onclick = () => auth.signOut();
  $$('[data-tab]').forEach(b => b.onclick = () => {
    $$('[data-tab]').forEach(x => x.classList.toggle('on', x === b));
    if (b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });   // จอแคบ: เลื่อนแท็บที่เลือกให้อยู่ในจอ
    $$('.tab').forEach(t => t.classList.toggle('hide', t.id !== b.dataset.tab));
  });

  function roomStatus(r) {
    if (r.game) return r.game.phase === 'ended' ? 'ended' : 'playing';
    return 'lobby';
  }
  const ST_TH = { lobby: 'รอผู้เล่น', playing: 'กำลังเล่น', ended: 'จบแล้ว' };

  function renderRooms() {
    const list = Object.keys(rooms).map(code => Object.assign({ code }, rooms[code])).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (!list.length) { $('#roomRows').innerHTML = '<tr><td colspan="5" class="mut">ยังไม่มีห้อง</td></tr>'; return; }
    $('#roomRows').innerHTML = list.map(r => {
      const st = roomStatus(r);
      const m = r.members || {};
      const ppl = Object.keys(m).map(id => `<i class="ico i-dot ${m[id].online ? 'on' : 'off'}"></i> ${esc(m[id].name)}${id === r.host ? ' ' + I('crown') : ''}`)
        .concat(Object.values(r.bots || {}).map(b => `${I('robot')} ${esc(b.name)}`));
      let extra = '';
      if (r.game && r.game.phase === 'ended' && r.game.order) {
        const ord = Array.isArray(r.game.order) ? r.game.order : Object.values(r.game.order);
        const seats = Array.isArray(r.game.seats) ? r.game.seats : Object.values(r.game.seats || {});
        const fin = r.game.final || {};
        const w = seats[ord[0]], f = fin[ord[0]];
        if (w) extra = `<div class="mut" style="font-size:.85rem">🥇 ${esc(w.name)}${f ? ` (${f.total} แต้ม)` : ''}</div>`;
      }
      if (r.match) extra += `<div class="mut" style="font-size:.85rem">แมตช์ เกม ${(r.match.k || 0) + 1}/${r.match.n}</div>`;
      return `<tr><td><b class="ff" style="font-size:1.2rem;letter-spacing:2px">${r.code}</b></td>
        <td><span class="st ${st}">${ST_TH[st]}</span>${extra}</td>
        <td style="font-size:.9rem">${ppl.join('<br>') || '-'}</td>
        <td class="mut" style="font-size:.85rem">${thaiTime(r.createdAt)}</td>
        <td><button class="btn gh sm" data-delroom="${r.code}">ลบ</button></td></tr>`;
    }).join('');
    $$('[data-delroom]').forEach(b => b.onclick = async () => {
      if (await ask('ลบห้อง ' + b.dataset.delroom + ' ?', 'นักเรียนในห้องจะถูกพากลับหน้าหลัก')) save(db.ref('rooms/' + b.dataset.delroom).remove(), 'ลบห้องแล้ว');
    });
  }
  $('#rmOld').onclick = async () => {
    const now = Date.now(), upd = {};
    Object.keys(rooms).forEach(code => {
      const r = rooms[code];
      if (roomStatus(r) === 'ended' || now - (r.createdAt || 0) > SIX_HOURS) upd[code] = null;
    });
    const n = Object.keys(upd).length;
    if (!n) return toast('ไม่มีห้องที่ต้องลบ');
    if (!(await ask(`ลบ ${n} ห้อง ?`, 'ลบห้องที่จบแล้วหรือค้างนานเกิน 6 ชั่วโมง'))) return;
    save(db.ref('rooms').update(upd), `ลบแล้ว ${n} ห้อง`);
  };
  $('#rmAll').onclick = async () => {
    if (!(await ask('ลบทุกห้อง?', 'นักเรียนที่กำลังเล่นอยู่จะถูกพากลับหน้าหลัก', 'ลบทุกห้อง'))) return;
    save(db.ref('rooms').remove(), 'ลบทุกห้องแล้ว');
  };

  function renderBoard() {
    const f = $('#bdCls').value;
    const list = Object.keys(profiles).map(id => Object.assign({ id }, profiles[id]))
      .filter(p => !f || (f === '__general' ? p.type !== 'student' : p.cls === f)).sort((a, b) => (b.xp || 0) - (a.xp || 0));
    if (!list.length) { $('#bdRows').innerHTML = '<tr><td colspan="12" class="mut">ยังไม่มีข้อมูลนักเรียน</td></tr>'; return; }
    $('#bdRows').innerHTML = list.map((p, i) => {
      const tot = (p.correct || 0) + (p.wrong || 0);
      const acc = tot ? Math.round((p.correct || 0) * 100 / tot) + '%' : '-';
      return `<tr><td>${['🥇', '🥈', '🥉'][i] || i + 1}</td><td>${esc(p.player || p.name)}${p.type === 'student' ? `<div class="mut" style="font-size:.8rem">${esc(p.prefix)}${esc(p.fullname)}</div>` : ''}</td><td>${p.type === 'student' ? esc(p.cls || '') : 'บุคคลทั่วไป'}</td><td>${levelOf(p.xp || 0)}</td><td><b>${p.xp || 0}</b></td>
        <td>${p.games || 0}</td><td>${p.wins || 0}</td><td>${p.correct || 0}</td><td>${p.wrong || 0}</td><td>${acc}</td>
        <td>${Object.keys(p.badges || {}).length}</td><td><button class="btn gh sm" data-delp="${p.id}">ลบ</button></td></tr>`;
    }).join('');
    $$('[data-delp]').forEach(b => b.onclick = async () => {
      const p = profiles[b.dataset.delp];
      if (await ask(`ลบคะแนนของ "${p && (p.player || p.name)}" ?`, 'XP เหรียญ และสถิติของผู้เล่นคนนี้จะหายไป')) save(db.ref('profiles/' + b.dataset.delp).remove(), 'ลบแล้ว');
    });
  }
  $('#bdReset').onclick = async () => {
    if (!(await ask('รีเซ็ตคะแนนทุกคน?', 'XP เหรียญ และสถิติของนักเรียนทุกคนจะหายไป <b>ย้อนกลับไม่ได้</b>', 'รีเซ็ต', I('warn')))) return;
    save(db.ref('profiles').remove(), 'รีเซ็ตแล้ว');
  };

  // ---------- ความเข้าใจผิด ----------
  const MT = C.MISTAKES;
  const TYPE_ORDER = ['reverse', 'additive', 'oneterm', 'missed', 'other'];
  function lowStr(r) { const [a, b] = String(r).split(':').map(Number); if (!a || !b) return r; const g = C.gcd(a, b); return `${a / g}:${b / g}`; }
  function renderMistakes() {
    const days = +$('#msRange').value;
    const from = days ? Date.now() - days * 86400000 : 0;
    const list = Object.values(mistakes).filter(m => (m.at || 0) >= from);
    if (!list.length) {
      $('#msTypes').innerHTML = '<p class="mut">ยังไม่มีข้อมูลในช่วงเวลานี้</p>';
      $('#msPairs').innerHTML = ''; $('#msStudents').innerHTML = ''; return;
    }
    const byType = {}; list.forEach(m => { byType[m.type] = (byType[m.type] || 0) + 1; });
    const max = Math.max(...Object.values(byType));
    $('#msTypes').innerHTML = TYPE_ORDER.filter(t => byType[t]).map(t => `<div class="tbar"><span class="lb">${esc(MT[t] || t)}</span>
      <span class="bar"><i style="width:${Math.round(byType[t] * 100 / max)}%"></i></span><span class="n">${byType[t]} (${Math.round(byType[t] * 100 / list.length)}%)</span></div>`).join('');
    // คู่ที่สับสน (เทียบเป็นอย่างต่ำ)
    const pairs = {};
    list.forEach(m => {
      const k = lowStr(m.card) + ' | ' + lowStr(m.pile) + ' | ' + m.type;
      const e = pairs[k] = pairs[k] || { n: 0, ex: `${m.card} กับ ${m.pile}` };
      e.n++;
    });
    const sp = r => String(r).replace(':', ' : ');
    $('#msPairs').innerHTML = Object.entries(pairs).sort((a, b) => b[1].n - a[1].n).slice(0, 10).map(([k, e]) => {
      const [c, p, t] = k.split(' | ');
      return `<tr><td>${sp(c)}</td><td>${sp(p)}</td><td>${esc(MT[t] || t)}<div class="mut" style="font-size:.85rem">ตัวอย่าง: ${esc(e.ex.replace(/:/g, ' : '))}</div></td><td><b>${e.n}</b></td></tr>`;
    }).join('');
    // รายนักเรียน
    const st = {};
    list.forEach(m => {
      const k = m.sid || m.uid;
      const s = st[k] = st[k] || { name: m.name, cls: m.cls || '', total: 0, pic: 0 };
      s.name = (m.name || s.name) + (m.full ? ` (${m.full})` : ''); s.total++; s[m.type] = (s[m.type] || 0) + 1; if (m.pic) s.pic++;
    });
    $('#msStudents').innerHTML = Object.values(st).sort((a, b) => b.total - a.total).map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.cls)}</td><td><b>${s.total}</b></td>
      <td>${s.reverse || 0}</td><td>${s.additive || 0}</td><td>${s.oneterm || 0}</td><td>${s.missed || 0}</td><td>${s.other || 0}</td><td>${s.pic}</td></tr>`).join('');
  }
  $('#msRange').onchange = renderMistakes;
  $('#msClear').onclick = async () => {
    if (!(await ask('ล้างข้อมูลความเข้าใจผิดทั้งหมด?', '<b>ย้อนกลับไม่ได้</b>', 'ล้างข้อมูล', I('warn')))) return;
    save(db.ref('mistakes').remove(), 'ล้างข้อมูลแล้ว');
  };

  // ---------- ทัวร์นาเมนต์ ----------
  const TR = window.RatioTour;
  let openTid = null;
  const ST_T = { open: 'รับสมัคร', running: 'กำลังแข่ง', done: 'จบแล้ว' };
  const gameUrl = () => location.href.replace(/admin\.html.*$/, '');
  function tfHint() {
    const knock = $('#tfType').value === 'knock';
    const nb = TR.botsNeeded($('#tfType').value, +$('#tfCap').value || 0, +$('#tfGroup').value), lvb = TR.LV_TH[$('#tfBot').value];
    const botTxt = nb ? ` · เติมบอท${lvb} ${nb} ตัว (ถ้าเริ่มก่อนครบ ระบบคำนวณจำนวนบอทใหม่ตามผู้สมัครจริง)` : '';
    $$('.knockOnly').forEach(x => { x.style.display = knock ? '' : 'none'; });
    const n = +$('#tfCap').value || 0;
    if (knock) {
      const gs = +$('#tfGroup').value, adv = +$('#tfAdv').value;
      let left = n + nb, rounds = 0, desc = [];
      while (left > 1 && rounds < 10) {
        if (left <= gs) { desc.push(`รอบชิง ${left} คน`); rounds++; break; }
        const sizes = TR.groupSizes(left, gs);
        desc.push(`${sizes.length} กลุ่ม (${sizes.join('+')})`);
        left = sizes.reduce((a, z) => a + Math.max(1, Math.min(adv, z - 1)), 0); rounds++;
      }
      $('#tfHint').textContent = n >= 2 ? `ประมาณการ: ${desc.join(' → ')} · ${rounds} รอบ ทุกกลุ่มในรอบเดียวกันแข่งพร้อมกัน${botTxt}` : '';
    } else if ($('#tfType').value === 'bracket') {
      let P = 1; while (P < n) P *= 2;
      const rounds = Math.round(Math.log2(P));
      $('#tfHint').textContent = n >= 2 ? `ประมาณการ: ${rounds} รอบ (คู่ละ 2 เกม)${P >= 4 ? ' · รอบสุดท้ายแข่งชิงชนะเลิศและชิงที่ 3 พร้อมกัน' : ''}${botTxt}${nb ? ' · บอทไม่เจอกันเองในรอบแรก' : ''}` : '';
    } else {
      const m = n + nb, days = m - 1;
      $('#tfHint').textContent = n >= 2 ? `ประมาณการ: ${days} นัด นัดละ ${m / 2} คู่พร้อมกัน (คู่ละ 2 เกม) รวม ${m * (m - 1) / 2} คู่${botTxt}` : '';
    }
  }
  ['#tfType', '#tfCap', '#tfGroup', '#tfAdv', '#tfBot'].forEach(id => { $(id).oninput = tfHint; $(id).onchange = tfHint; });
  tfHint();
  $('#tfCreate').onclick = async () => {
    const name = $('#tfName').value.trim() || 'ทัวร์นาเมนต์';
    const cap = Math.max(2, Math.min(60, parseInt($('#tfCap').value, 10) || 0));
    const T = { name, type: $('#tfType').value, cap, turnTime: +$('#tfTimer').value, collect: +$('#tfCollect').value, piles: +$('#tfPiles').value, chal: window.RatioEngine.chalOf($('#tfChal').value), groupSize: +$('#tfGroup').value, advance: +$('#tfAdv').value, botLevel: $('#tfBot').value, status: 'open', createdAt: Date.now() };
    try {
      for (let i = 0; i < 10; i++) {
        const tid = String(100000 + Math.floor(Math.random() * 900000));
        const r = await db.ref('tournaments/' + tid).transaction(cur => (cur ? undefined : T));
        if (r.committed) { toast('สร้างแล้ว รหัส ' + tid); openTour(tid); return; }
      }
    } catch (e) { return toast(failMsg(e)); }
    toast('สร้างไม่สำเร็จ ลองใหม่');
  };
  function renderTours() {
    const list = Object.keys(tours).map(id => Object.assign({ id }, tours[id])).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    $('#tourList').innerHTML = list.length ? list.map(t => `<div class="tcard"><span class="nm"><b>${esc(t.name)}</b><div class="mut" style="font-size:.85rem">รหัส ${t.id} · ${TR.TYPE_TH[t.type]} · ${Object.keys(t.players || {}).length}/${t.cap} คน</div></span>
      <span class="st ${t.status === 'running' ? 'playing' : t.status === 'done' ? 'ended' : 'lobby'}">${ST_T[t.status] || ''}</span>
      <button class="btn sec sm" data-topen="${t.id}">เปิด</button><button class="btn gh sm" data-tdel="${t.id}">ลบ</button></div>`).join('')
      : '<p class="mut">ยังไม่มีทัวร์นาเมนต์</p>';
    $$('[data-topen]').forEach(b => b.onclick = () => openTour(b.dataset.topen));
    $$('[data-tdel]').forEach(b => b.onclick = async () => { if (await ask('ลบทัวร์นาเมนต์นี้?', 'ห้องแข่งที่ค้างอยู่ลบได้ที่แท็บห้องเล่น')) { if (openTid === b.dataset.tdel) closeTour(); save(db.ref('tournaments/' + b.dataset.tdel).remove(), 'ลบทัวร์นาเมนต์แล้ว'); } });
    if (openTid) renderTourDetail();
  }
  let tickTimer = null, clockTimer = null;
  function openTour(tid) {
    openTid = tid;
    $('#tourHome').classList.add('hide');
    renderTourDetail();
    clearInterval(tickTimer); clearInterval(clockTimer);
    // เครื่องครูช่วยเดินระบบ (เริ่มรอบ สร้างห้อง อ่านผล) ทุก 3 วินาที
    tickTimer = setInterval(() => { const t = tours[openTid]; if (t && t.status !== 'done') TR.tick(db, openTid, 'admin-' + auth.currentUser.uid, Date.now()).catch(e => console.warn(e)); }, 3000);
    clockTimer = setInterval(() => { $$('[data-count]').forEach(x => { x.textContent = 'เริ่มใน ' + Math.max(0, Math.ceil((+x.dataset.count - Date.now()) / 1000)) + ' วิ'; }); }, 1000);
  }
  function closeTour() { openTid = null; clearInterval(tickTimer); clearInterval(clockTimer); $('#tourDetail').innerHTML = ''; $('#tourHome').classList.remove('hide'); }
  function renderTourDetail() {
    const raw = tours[openTid];
    if (!raw) { closeTour(); return; }
    const T = TR.normalize(JSON.parse(JSON.stringify(raw)));
    const link = gameUrl() + '?tour=' + openTid;
    const ps = Object.keys(T.players).map(k => Object.assign({ k }, T.players[k])).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
    let qr = '';
    try { const q = qrcode(0, 'M'); q.addData(link); q.make(); qr = q.createSvgTag(4, 2); } catch (e) { }
    let h = `<div class="tools"><button class="btn gh sm" id="tdBack">${I('back')} กลับรายการ</button></div>
      <div class="thead"><div class="qr">${qr}</div><div>
        <div class="mut">ให้นักเรียนสแกน QR หรือกดลิงก์ แล้วกดสมัครแข่ง (ต้องสมัครสมาชิกก่อน)</div>
        <div><b style="font-size:1.3rem">${esc(T.name)}</b> · ${TR.TYPE_TH[T.type]} · <span class="st ${T.status === 'running' ? 'playing' : T.status === 'done' ? 'ended' : 'lobby'}">${ST_T[T.status]}</span></div>
        <div>รหัสทัวร์ <span class="tcode">${openTid}</span></div>
        <div class="mut" style="font-size:.85rem;word-break:break-all">${esc(link)}</div>
        <div class="tools" style="margin-top:8px"><button class="btn sec sm" id="tdCopy">${I('copy')} คัดลอกลิงก์</button>
        ${T.status === 'open' ? `<button class="btn sm" id="tdStart" ${ps.length < 2 ? 'disabled' : ''}>${I('play')} เริ่มแข่งเลยด้วยผู้สมัคร ${ps.length} คน</button>` : ''}</div>
        <div class="mut" style="font-size:.85rem">${T.type === 'knock' ? `กลุ่มละ ${T.groupSize} คน · เข้ารอบกลุ่มละ ${T.advance} คน` : T.type === 'bracket' ? 'แพ้คัดออก คู่ละ 2 เกมสลับคนเริ่ม รวมแต้ม ผู้ชนะเข้ารอบ · มีชิงที่ 3' : 'ชนะ 3 เสมอ 1 แพ้ 0 · คู่ละ 2 เกมสลับคนเริ่ม'} · บอทเติมที่ระดับ${TR.LV_TH[T.botLevel] || TR.LV_TH.medium} · จับเวลาต่อตา ${T.turnTime ? T.turnTime + ' วินาที' : 'ไม่จับ'} · การ์ดหงาย ${window.RatioEngine.pilesOf(T.piles)} ใบ · เก็บกองเมื่อครบ ${window.RatioEngine.collectOf(T.collect)} ใบ${window.RatioEngine.chalOf(T.chal) ? ` · โหมดท้าทาย ${window.RatioEngine.chalOf(T.chal)} วินาที` : ''}</div>
      </div></div>
      <h3>ผู้สมัคร ${ps.length}/${T.cap} คน</h3>
      <div class="setcards" style="margin-bottom:10px">${ps.map(p => `<span class="pool">${esc(p.name)} <span class="mut" style="font-size:.8rem">${esc(p.cls || '')}</span>${T.status === 'open' ? ` <button class="btn gh sm" data-kick="${esc(p.k)}" title="เอาออก" aria-label="เอาออก">${I('close')}</button>` : ''}</span>`).join('') || '<span class="mut">ยังไม่มีผู้สมัคร</span>'}</div>`;
    h += TR.html(T, { now: Date.now(), watch: code => ` <a class="btn gh sm" href="${gameUrl()}?watch=${code}" target="_blank" rel="noopener">${I('eye')} ชม</a>` });
    $('#tourDetail').innerHTML = h;
    $('#tdBack').onclick = closeTour;
    $('#tdCopy').onclick = () => copyText(link, 'คัดลอกลิงก์ทัวร์นาเมนต์');
    const st = $('#tdStart');
    if (st) st.onclick = async () => {
      if (!(await dlg({ icon: I('play'), title: `เริ่มแข่งด้วยผู้สมัคร ${ps.length} คน?`, html: 'หลังเริ่มแล้วจะรับสมัครเพิ่มไม่ได้', ok: 'เริ่มแข่ง' }))) return;
      await db.ref('tournaments/' + openTid).transaction(cur => { if (!cur) return; const X = TR.normalize(cur); if (X.status !== 'open') return; const out = TR.start(X, Date.now()); return out ? JSON.parse(JSON.stringify(out)) : undefined; });
    };
    $$('[data-kick]').forEach(b => b.onclick = async () => { if (await ask('เอาผู้เล่นคนนี้ออกจากรายการ?', '', 'เอาออก')) save(db.ref(`tournaments/${openTid}/players/${b.dataset.kick}`).remove()); });
  }

  // ---------- ห้องเรียน + ผู้เล่นที่สมัคร ----------
  const DOMAIN = 'players.ratio-equal.app';
  const clsSorted = () => Object.keys(classes).sort((a, b) => String(classes[a].name).localeCompare(String(classes[b].name), 'th'));
  function renderClassSelects() {
    const ids = clsSorted();
    $('#rsClasses').innerHTML = ids.length ? ids.map(id => `<span class="pool">${esc(classes[id].name)} <button class="btn gh sm" data-delcls="${esc(id)}" title="ลบห้อง" aria-label="ลบห้อง">${I('close')}</button></span>`).join('')
      : '<p class="mut">ยังไม่มีห้อง กด "+ เพิ่มห้อง" เช่น ม.1/1 ม.1/2 นักเรียนจะเลือกห้องได้ตอนสมัคร</p>';
    $$('[data-delcls]').forEach(b => b.onclick = async () => {
      const c = classes[b.dataset.delcls];
      if (!(await ask(`ลบห้อง ${c.name} ออกจากรายการ?`, 'ข้อมูลและ XP ของนักเรียนไม่ถูกลบ'))) return;
      save(db.ref('classes/' + b.dataset.delcls).remove(), 'ลบห้อง ' + esc(c.name) + ' แล้ว');
    });
    const opts = ids.map(id => `<option value="${esc(classes[id].name)}">${esc(classes[id].name)}</option>`).join('');
    const kb = $('#bdCls').value, kp = $('#plCls').value;
    $('#bdCls').innerHTML = '<option value="">ทุกห้อง/ประเภท</option>' + opts + '<option value="__general">บุคคลทั่วไป</option>';
    $('#plCls').innerHTML = '<option value="">ทุกห้อง</option>' + opts;
    $('#bdCls').value = kb; $('#plCls').value = kp;
  }
  $('#rsAddCls').onclick = async () => {
    const name = await dlg({ icon: I('school'), title: 'เพิ่มห้องเรียน', html: 'นักเรียนจะเลือกห้องนี้ได้ตอนสมัครสมาชิก', input: { placeholder: 'เช่น ม.1/1' }, ok: 'เพิ่มห้อง' });
    if (!name) return;
    if (Object.values(classes).some(c => c.name === name)) return toast('มีห้อง ' + esc(name) + ' แล้ว');
    save(db.ref('classes/c' + Date.now().toString(36)).set({ name, createdAt: Date.now() }), I('check') + ' เพิ่มห้อง ' + esc(name) + ' แล้ว');
  };
  function renderPlayers() {
    const ft = $('#plType').value, fc = $('#plCls').value;
    const list = Object.keys(profiles).map(id => Object.assign({ id }, profiles[id]))
      .filter(p => (!ft || (ft === 'student' ? p.type === 'student' : p.type !== 'student')) && (!fc || p.cls === fc))
      .sort((a, b) => String(a.cls || 'ฮ').localeCompare(String(b.cls || 'ฮ'), 'th') || String(a.fullname || a.player).localeCompare(String(b.fullname || b.player), 'th'));
    $('#plRows').innerHTML = list.length ? list.map(p => `<tr><td><b>${esc(p.player || p.name)}</b></td>
      <td>${p.type === 'student' ? 'นักเรียน' : 'บุคคลทั่วไป'}</td><td>${esc((p.prefix || '') + (p.fullname || ''))}</td><td>${esc(p.cls || '')}</td><td>${p.xp || 0}</td>
      <td><button class="btn gh sm" data-copy="p${esc(p.id)}@${DOMAIN}">คัดลอกอีเมล</button></td>
      <td><button class="btn gh sm" data-delpl="${esc(p.id)}">ลบข้อมูล</button></td></tr>`).join('')
      : '<tr><td colspan="7" class="mut">ยังไม่มีผู้เล่นสมัคร</td></tr>';
    $$('[data-copy]').forEach(b => b.onclick = () => {
      const t = b.dataset.copy;
      copyText(t, 'คัดลอกอีเมลนี้');
    });
    $$('[data-delpl]').forEach(b => b.onclick = async () => {
      const p = profiles[b.dataset.delpl];
      if (await ask(`ลบข้อมูล XP และเหรียญของ "${p && (p.player || p.name)}"?`, 'บัญชีเข้าสู่ระบบยังอยู่ ลบได้ที่ Firebase Console')) save(db.ref('profiles/' + b.dataset.delpl).remove(), 'ลบข้อมูลแล้ว');
    });
  }
  $('#plType').onchange = renderPlayers;
  $('#plCls').onchange = renderPlayers;
  $('#bdCls').onchange = renderBoard;
  $('#setSave').onclick = async () => {
    const v = parseInt($('#setCap').value, 10);
    if (!(v >= 0)) return toast('ใส่ตัวเลข 0 ขึ้นไป');
    save(db.ref('config/soloCap').set(v), 'บันทึกแล้ว');
  };

  function renderKpi() {
    const rl = Object.values(rooms);
    $('#kRooms').textContent = rl.length;
    $('#kPlaying').textContent = rl.filter(r => roomStatus(r) === 'playing').length;
    const pl = Object.values(profiles);
    $('#kPlayers').textContent = pl.length;
    const c = pl.reduce((a, p) => a + (p.correct || 0), 0), w = pl.reduce((a, p) => a + (p.wrong || 0), 0);
    $('#kAcc').textContent = c + w ? Math.round(c * 100 / (c + w)) + '%' : '–';
  }
})();
