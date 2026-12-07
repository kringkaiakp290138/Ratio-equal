/* =========================================================
   หลังบ้านครู: ดู/ลบห้อง, กระดานอันดับ, ดูชุดการ์ด
   ========================================================= */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const C = window.RatioCards;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SIX_HOURS = 6 * 3600 * 1000;

  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = msg;
    $('#toasts').appendChild(t); setTimeout(() => t.remove(), 3000);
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

  const cfg = window.FIREBASE_CONFIG || {};
  if (!cfg.apiKey || !cfg.databaseURL || typeof firebase === 'undefined') {
    $('#vLogin').classList.remove('hide');
    $('#aErr').textContent = 'ยังไม่ได้ใส่ค่า Firebase ในไฟล์ js/firebase-config.js';
    $('#aLogin').disabled = true;
    return;
  }
  firebase.initializeApp(cfg);
  const auth = firebase.auth(), db = firebase.database();
  let rooms = {}, profiles = {}, mistakes = {}, classes = {};

  auth.onAuthStateChanged(u => {
    const teacher = u && !u.isAnonymous && !/@players\.ratio-equal\.app$/.test(u.email || '');
    $('#vLogin').classList.toggle('hide', !!teacher);
    $('#vDash').classList.toggle('hide', !teacher);
    db.ref('rooms').off(); db.ref('profiles').off(); db.ref('mistakes').off(); db.ref('classes').off(); db.ref('config').off();
    if (!teacher) return;
    $('#aWho').textContent = u.email;
    db.ref('rooms').on('value', s => { rooms = s.val() || {}; renderRooms(); renderKpi(); }, permErr);
    db.ref('profiles').on('value', s => { profiles = s.val() || {}; renderBoard(); renderPlayers(); renderKpi(); }, permErr);
    db.ref('mistakes').on('value', s => { mistakes = s.val() || {}; renderMistakes(); }, permErr);
    db.ref('classes').on('value', s => { classes = s.val() || {}; renderClassSelects(); renderPlayers(); }, permErr);
    db.ref('config').on('value', s => { const v = s.val() || {}; $('#setCap').value = typeof v.soloCap === 'number' ? v.soloCap : 300; }, permErr);
  });
  function permErr(e) {
    toast('⚠️ อ่านข้อมูลไม่ได้: ' + esc(e.message) + '<br>ตรวจว่าใส่อีเมลครูในกฎฐานข้อมูล (Rules) ถูกต้อง');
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
      const ppl = Object.keys(m).map(id => `${m[id].online ? '🟢' : '🔴'} ${esc(m[id].name)}${id === r.host ? ' 👑' : ''}`)
        .concat(Object.values(r.bots || {}).map(b => `🤖 ${esc(b.name)}`));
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
    $$('[data-delroom]').forEach(b => b.onclick = () => {
      if (confirm('ลบห้อง ' + b.dataset.delroom + ' ? นักเรียนในห้องจะถูกพากลับหน้าหลัก')) db.ref('rooms/' + b.dataset.delroom).remove();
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
    if (!confirm(`ลบ ${n} ห้อง ?`)) return;
    await db.ref('rooms').update(upd); toast(`ลบแล้ว ${n} ห้อง`);
  };
  $('#rmAll').onclick = async () => {
    if (!confirm('ลบทุกห้อง? นักเรียนที่กำลังเล่นอยู่จะถูกพากลับหน้าหลัก')) return;
    await db.ref('rooms').remove(); toast('ลบทุกห้องแล้ว');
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
    $$('[data-delp]').forEach(b => b.onclick = () => {
      const p = profiles[b.dataset.delp];
      if (confirm(`ลบคะแนนของ "${p && (p.player || p.name)}" ?`)) db.ref('profiles/' + b.dataset.delp).remove();
    });
  }
  $('#bdReset').onclick = async () => {
    if (!confirm('รีเซ็ตคะแนน XP เหรียญ และสถิติของนักเรียนทุกคน? (ย้อนกลับไม่ได้)')) return;
    await db.ref('profiles').remove(); toast('รีเซ็ตแล้ว');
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
    if (!confirm('ล้างข้อมูลความเข้าใจผิดทั้งหมด? (ย้อนกลับไม่ได้)')) return;
    await db.ref('mistakes').remove(); toast('ล้างข้อมูลแล้ว');
  };

  // ---------- ห้องเรียน + ผู้เล่นที่สมัคร ----------
  const DOMAIN = 'players.ratio-equal.app';
  const clsSorted = () => Object.keys(classes).sort((a, b) => String(classes[a].name).localeCompare(String(classes[b].name), 'th'));
  function renderClassSelects() {
    const ids = clsSorted();
    $('#rsClasses').innerHTML = ids.length ? ids.map(id => `<span class="pool">${esc(classes[id].name)} <button class="btn gh sm" data-delcls="${esc(id)}" title="ลบห้อง">✕</button></span>`).join('')
      : '<p class="mut">ยังไม่มีห้อง กด "+ เพิ่มห้อง" เช่น ม.1/1 ม.1/2 นักเรียนจะเลือกห้องได้ตอนสมัคร</p>';
    $$('[data-delcls]').forEach(b => b.onclick = async () => {
      const c = classes[b.dataset.delcls];
      if (!confirm(`ลบห้อง ${c.name} ออกจากรายการ? (ข้อมูลและ XP ของนักเรียนไม่ถูกลบ)`)) return;
      await db.ref('classes/' + b.dataset.delcls).remove();
    });
    const opts = ids.map(id => `<option value="${esc(classes[id].name)}">${esc(classes[id].name)}</option>`).join('');
    const kb = $('#bdCls').value, kp = $('#plCls').value;
    $('#bdCls').innerHTML = '<option value="">ทุกห้อง/ประเภท</option>' + opts + '<option value="__general">บุคคลทั่วไป</option>';
    $('#plCls').innerHTML = '<option value="">ทุกห้อง</option>' + opts;
    $('#bdCls').value = kb; $('#plCls').value = kp;
  }
  $('#rsAddCls').onclick = async () => {
    const name = (prompt('ชื่อห้องเรียน เช่น ม.1/1') || '').trim();
    if (!name) return;
    if (Object.values(classes).some(c => c.name === name)) return toast('มีห้องนี้แล้ว');
    await db.ref('classes/c' + Date.now().toString(36)).set({ name, createdAt: Date.now() });
    toast('เพิ่มห้อง ' + esc(name) + ' แล้ว');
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
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('คัดลอกแล้ว: ' + esc(t)), () => prompt('คัดลอกอีเมลนี้', t));
    });
    $$('[data-delpl]').forEach(b => b.onclick = () => {
      const p = profiles[b.dataset.delpl];
      if (confirm(`ลบข้อมูล XP และเหรียญของ "${p && (p.player || p.name)}"? (บัญชีเข้าสู่ระบบยังอยู่ ลบได้ที่ Firebase Console)`)) db.ref('profiles/' + b.dataset.delpl).remove();
    });
  }
  $('#plType').onchange = renderPlayers;
  $('#plCls').onchange = renderPlayers;
  $('#bdCls').onchange = renderBoard;
  $('#setSave').onclick = async () => {
    const v = parseInt($('#setCap').value, 10);
    if (!(v >= 0)) return toast('ใส่ตัวเลข 0 ขึ้นไป');
    await db.ref('config/soloCap').set(v); toast('บันทึกแล้ว');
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
