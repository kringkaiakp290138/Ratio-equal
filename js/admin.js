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
  let rooms = {}, profiles = {}, mistakes = {}, classes = {}, roster = {};

  auth.onAuthStateChanged(u => {
    const teacher = u && !u.isAnonymous;
    $('#vLogin').classList.toggle('hide', !!teacher);
    $('#vDash').classList.toggle('hide', !teacher);
    db.ref('rooms').off(); db.ref('profiles').off(); db.ref('mistakes').off(); db.ref('classes').off(); db.ref('roster').off(); db.ref('config').off();
    if (!teacher) return;
    $('#aWho').textContent = u.email;
    db.ref('rooms').on('value', s => { rooms = s.val() || {}; renderRooms(); renderKpi(); }, permErr);
    db.ref('profiles').on('value', s => { profiles = s.val() || {}; renderBoard(); renderKpi(); }, permErr);
    db.ref('mistakes').on('value', s => { mistakes = s.val() || {}; renderMistakes(); }, permErr);
    db.ref('classes').on('value', s => { classes = s.val() || {}; renderClassSelects(); renderRoster(); }, permErr);
    db.ref('roster').on('value', s => { roster = s.val() || {}; renderRoster(); }, permErr);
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
    const list = Object.keys(profiles).map(id => Object.assign({ id }, profiles[id])).filter(p => !f || p.cls === f).sort((a, b) => (b.xp || 0) - (a.xp || 0));
    if (!list.length) { $('#bdRows').innerHTML = '<tr><td colspan="12" class="mut">ยังไม่มีข้อมูลนักเรียน</td></tr>'; return; }
    $('#bdRows').innerHTML = list.map((p, i) => {
      const tot = (p.correct || 0) + (p.wrong || 0);
      const acc = tot ? Math.round((p.correct || 0) * 100 / tot) + '%' : '-';
      return `<tr><td>${['🥇', '🥈', '🥉'][i] || i + 1}</td><td>${esc(p.name)}</td><td>${esc(p.cls || '')}${p.no ? ' เลขที่ ' + esc(p.no) : ''}</td><td>${levelOf(p.xp || 0)}</td><td><b>${p.xp || 0}</b></td>
        <td>${p.games || 0}</td><td>${p.wins || 0}</td><td>${p.correct || 0}</td><td>${p.wrong || 0}</td><td>${acc}</td>
        <td>${Object.keys(p.badges || {}).length}</td><td><button class="btn gh sm" data-delp="${p.id}">ลบ</button></td></tr>`;
    }).join('');
    $$('[data-delp]').forEach(b => b.onclick = () => {
      const p = profiles[b.dataset.delp];
      if (confirm(`ลบคะแนนของ "${p && p.name}" ?`)) db.ref('profiles/' + b.dataset.delp).remove();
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
      s.name = m.name || s.name; s.total++; s[m.type] = (s[m.type] || 0) + 1; if (m.pic) s.pic++;
    });
    $('#msStudents').innerHTML = Object.values(st).sort((a, b) => b.total - a.total).map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.cls)}</td><td><b>${s.total}</b></td>
      <td>${s.reverse || 0}</td><td>${s.additive || 0}</td><td>${s.oneterm || 0}</td><td>${s.missed || 0}</td><td>${s.other || 0}</td><td>${s.pic}</td></tr>`).join('');
  }
  $('#msRange').onchange = renderMistakes;
  $('#msClear').onclick = async () => {
    if (!confirm('ล้างข้อมูลความเข้าใจผิดทั้งหมด? (ย้อนกลับไม่ได้)')) return;
    await db.ref('mistakes').remove(); toast('ล้างข้อมูลแล้ว');
  };

  // ---------- รายชื่อนักเรียน ----------
  const pad = n => String(n).padStart(2, '0');
  const newPin = () => String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  const clsSorted = () => Object.keys(classes).sort((a, b) => String(classes[a].name).localeCompare(String(classes[b].name), 'th'));
  function renderClassSelects() {
    const keep = $('#rsCls').value;
    const ids = clsSorted();
    $('#rsCls').innerHTML = ids.length ? ids.map(id => `<option value="${esc(id)}">${esc(classes[id].name)}</option>`).join('') : '<option value="">— ยังไม่มีห้อง กด "+ เพิ่มห้อง" —</option>';
    if (keep && classes[keep]) $('#rsCls').value = keep;
    const kb = $('#bdCls').value;
    $('#bdCls').innerHTML = '<option value="">ทุกห้อง</option>' + ids.map(id => `<option value="${esc(classes[id].name)}">${esc(classes[id].name)}</option>`).join('');
    $('#bdCls').value = kb;
  }
  function studentsOf(cid) {
    const r = roster[cid] || {};
    return Object.keys(r).map(k => Object.assign({ k }, r[k])).sort((a, b) => a.no - b.no);
  }
  function renderRoster() {
    const cid = $('#rsCls').value;
    if (!cid || !classes[cid]) { $('#rsBody').innerHTML = '<p class="mut">เพิ่มห้องเรียนก่อน เช่น ม.1/1 แล้วจึงเพิ่มรายชื่อนักเรียน</p>'; return; }
    const list = studentsOf(cid);
    $('#rsBody').innerHTML = `
      <div class="rsadd"><div><label for="rsNames">เพิ่มรายชื่อนักเรียน ${esc(classes[cid].name)} (บรรทัดละ 1 คน เรียงตามเลขที่ · ระบบสุ่มรหัส 4 หลักให้)</label>
        <textarea id="rsNames" placeholder="เด็กชายสมชาย ใจดี&#10;เด็กหญิงสมหญิง รักเรียน"></textarea></div>
        <button class="btn" id="rsAdd">เพิ่มรายชื่อ</button></div>
      <div class="scroll"><table><thead><tr><th>เลขที่</th><th>ชื่อ</th><th>รหัส</th><th>XP</th><th></th></tr></thead><tbody>
      ${list.length ? list.map(st => `<tr><td>${st.no}</td><td>${esc(st.name)}</td><td class="pin">${esc(st.pin)}</td><td>${(profiles[st.sid] && profiles[st.sid].xp) || 0}</td>
        <td><button class="btn gh sm" data-repin="${esc(st.k)}">สุ่มรหัสใหม่</button> <button class="btn gh sm" data-delst="${esc(st.k)}">ลบ</button></td></tr>`).join('')
        : '<tr><td colspan="5" class="mut">ยังไม่มีนักเรียนในห้องนี้</td></tr>'}</tbody></table></div>`;
    $('#rsAdd').onclick = () => addStudents(cid);
    $$('[data-repin]').forEach(b => b.onclick = () => repin(cid, b.dataset.repin));
    $$('[data-delst]').forEach(b => b.onclick = () => delStudent(cid, b.dataset.delst));
  }
  $('#rsCls').onchange = renderRoster;
  $('#bdCls').onchange = renderBoard;
  $('#rsAddCls').onclick = async () => {
    const name = (prompt('ชื่อห้องเรียน เช่น ม.1/1') || '').trim();
    if (!name) return;
    if (Object.values(classes).some(c => c.name === name)) return toast('มีห้องนี้แล้ว');
    const id = 'c' + Date.now().toString(36);
    await db.ref('classes/' + id).set({ name, createdAt: Date.now() });
    $('#rsCls').value = id; renderRoster(); toast('เพิ่มห้อง ' + esc(name) + ' แล้ว');
  };
  async function addStudents(cid) {
    const names = $('#rsNames').value.split('\n').map(x => x.trim()).filter(Boolean);
    if (!names.length) return toast('พิมพ์รายชื่ออย่างน้อย 1 คน');
    const cur = studentsOf(cid);
    let no = cur.reduce((m, x) => Math.max(m, x.no || 0), 0);
    const clsName = classes[cid].name, upd = {};
    names.forEach(name => {
      no++;
      const pin = newPin(), sid = `${cid}_${no}`;
      upd[`roster/${cid}/s${pad(no)}`] = { name, no, pin, sid };
      upd[`logins/${cid}_${no}_${pin}`] = { sid, name, clsName, no };
    });
    await db.ref().update(upd);
    toast(`เพิ่ม ${names.length} คนแล้ว`);
  }
  async function repin(cid, k) {
    const st = roster[cid][k]; if (!st) return;
    if (!confirm(`สุ่มรหัสใหม่ให้ ${st.name}? รหัสเดิมจะใช้ไม่ได้ทันที`)) return;
    const pin = newPin();
    await db.ref().update({
      [`logins/${cid}_${st.no}_${st.pin}`]: null,
      [`logins/${cid}_${st.no}_${pin}`]: { sid: st.sid, name: st.name, clsName: classes[cid].name, no: st.no },
      [`roster/${cid}/${k}/pin`]: pin
    });
    toast(`รหัสใหม่ของ ${esc(st.name)}: <b>${pin}</b>`);
  }
  async function delStudent(cid, k) {
    const st = roster[cid][k]; if (!st) return;
    if (!confirm(`ลบ ${st.name} ออกจากรายชื่อ? XP และเหรียญของนักเรียนคนนี้จะถูกลบด้วย`)) return;
    await db.ref().update({ [`logins/${cid}_${st.no}_${st.pin}`]: null, [`roster/${cid}/${k}`]: null, [`profiles/${st.sid}`]: null });
  }
  $('#rsDelCls').onclick = async () => {
    const cid = $('#rsCls').value; if (!cid || !classes[cid]) return;
    const list = studentsOf(cid);
    if (!confirm(`ลบห้อง ${classes[cid].name} และนักเรียน ${list.length} คน พร้อม XP ทั้งหมด? (ย้อนกลับไม่ได้)`)) return;
    const upd = { [`classes/${cid}`]: null, [`roster/${cid}`]: null };
    list.forEach(st => { upd[`logins/${cid}_${st.no}_${st.pin}`] = null; upd[`profiles/${st.sid}`] = null; });
    await db.ref().update(upd); toast('ลบห้องแล้ว');
  };
  $('#rsPrint').onclick = () => {
    const cid = $('#rsCls').value; if (!cid || !classes[cid]) return toast('เลือกห้องก่อน');
    const list = studentsOf(cid); if (!list.length) return toast('ห้องนี้ยังไม่มีนักเรียน');
    const url = location.href.replace(/admin\.html.*$/, '');
    const w = window.open('', '_blank');
    if (!w) return toast('เบราว์เซอร์บล็อกหน้าต่างใหม่ กรุณาอนุญาตป๊อปอัป');
    w.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8"><title>บัตรรหัส ${esc(classes[cid].name)}</title>
      <style>body{font-family:'Sarabun',sans-serif;margin:10mm}.g{display:grid;grid-template-columns:1fr 1fr;gap:6mm}
      .c{border:1.5px dashed #555;border-radius:4mm;padding:4mm 5mm;break-inside:avoid}.t{font-size:12pt;color:#444}
      .n{font-size:15pt;font-weight:700;margin:2mm 0}.p{font-size:26pt;font-weight:800;letter-spacing:4px}.u{font-size:9pt;color:#555;word-break:break-all}
      @media print{button{display:none}}</style></head><body>
      <button onclick="print()" style="font-size:14pt;padding:6px 16px;margin-bottom:6mm">🖨️ พิมพ์</button>
      <div class="g">${list.map(st => `<div class="c"><div class="t">⚖️ เกมการ์ดอัตราส่วนที่เท่ากัน</div>
        <div class="n">${esc(st.name)}</div><div>ห้อง <b>${esc(classes[cid].name)}</b> · เลขที่ <b>${st.no}</b></div>
        <div>รหัส <span class="p">${esc(st.pin)}</span></div><div class="u">${esc(url)}</div></div>`).join('')}</div></body></html>`);
    w.document.close();
  };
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
