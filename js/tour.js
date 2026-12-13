/* =========================================================
   ทัวร์นาเมนต์ (ใช้ร่วมกันทั้งหน้าเกมและหลังบ้านครู)
   แบบ knock : แบ่งกลุ่ม (กลุ่มละ groupSize คน เกลี่ยให้ใกล้เคียงกัน) แข่งกลุ่มละ 1 เกม
               อันดับต้น advance คนของแต่ละกลุ่มเข้ารอบ จนเหลือโต๊ะเดียว = รอบชิงชนะเลิศ
   แบบ league: เจอกันทุกคน 1 ครั้ง (1 ต่อ 1) คู่ละ 2 เกมสลับคนเริ่ม รวมแต้ม
   แบบ bracket: แพ้คัดออก 1 ต่อ 1 คู่ละ 2 เกมสลับคนเริ่ม รวมแต้ม ผู้ชนะเข้ารอบถัดไป
               จำนวนไม่ลงตัว 2, 4, 8, 16… ให้บาย (ผ่านเลย) ในรอบแรก · รอบสุดท้ายมีคู่ชิงชนะเลิศและคู่ชิงที่ 3
               ชนะ 3 เสมอ 1 แพ้ 0 · เท่ากันดูผลต่างแต้มเกม แล้วแต้มเกมที่ทำได้
   เติมบอท (ระดับตามที่ครูเลือก) ตอนเริ่ม: ลีกจำนวนคี่ +1 · แพ้คัดออกให้ครบ 2, 4, 8, 16… · แบ่งกลุ่มให้ทุกกลุ่มรอบแรกเต็ม
   คู่/โต๊ะที่มีแต่บอท ระบบจำลองผลให้ทันที ไม่ต้องสร้างห้อง
   ทุกคู่/ทุกโต๊ะในรอบเดียวกันแข่งพร้อมกัน · รอบจบแล้วพัก 30 วินาที เริ่มรอบถัดไปเอง
   ไม่มีเซิร์ฟเวอร์: ทุกเครื่องที่เปิดหน้าทัวร์ (ครูและผู้แข่ง) ช่วยกันเดินระบบด้วย transaction
   ========================================================= */
(function (g) {
  'use strict';
  const E = g.RatioEngine;
  const ico = n => '<i class="ico i-' + n + '"></i>';   // ไอคอนเส้นแบน (css/icons.css)
  const FIRST_MS = 45000;      // ผู้สมัครครบ → เริ่มรอบแรกใน 45 วินาที
  const BREAK_MS = 30000;      // พักระหว่างรอบ
  const NEXT_GAME_MS = 5000;   // ลีก: จบเกมแรกแล้วเริ่มเกมที่ 2 ใน 5 วินาที
  const LOCK_MS = 20000;
  const rnd = n => Math.floor(Math.random() * n);
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const arr = x => x == null ? [] : Array.isArray(x) ? x.filter(v => v != null) : Object.keys(x).sort((p, q) => p - q).map(k => x[k]).filter(v => v != null);
  const clone = o => JSON.parse(JSON.stringify(o));

  function normalize(T) {
    if (!T) return T;
    T.players = T.players || {};
    T.rounds = arr(T.rounds).map(r => {
      r.matches = arr(r.matches).map(m => {
        m.seats = arr(m.seats);
        if (m.result) ['order', 'keys', 'totals', 'piles', 'wrong', 'adv'].forEach(k => { m.result[k] = arr(m.result[k]); });
        return m;
      });
      r.rest = arr(r.rest);
      return r;
    });
    T.final = arr(T.final);
    T.current = T.current || 0;
    return T;
  }
  const playerCount = T => Object.keys(T.players || {}).length;

  // แบ่ง N คนเป็นกลุ่ม ขนาดไม่เกิน size และใกล้เคียงกันที่สุด
  function groupSizes(N, size) {
    const k = Math.ceil(N / size), base = Math.floor(N / k), extra = N % k;
    return Array.from({ length: k }, (_, i) => base + (i < extra ? 1 : 0));
  }
  function makeGroups(keys, size) {
    const ks = shuffle(keys.slice()), out = [];
    let p = 0;
    groupSizes(ks.length, size).forEach(n => { out.push(ks.slice(p, p + n)); p += n; });
    return out;
  }
  // ตารางพบกันหมด (วิธีวงกลม) จำนวนคี่ = มีคนพักรอบละ 1 คน
  function circle(keys) {
    const ks = shuffle(keys.slice());
    if (ks.length % 2) ks.push(null);
    const n = ks.length, rounds = [];
    let a = ks.slice();
    for (let r = 0; r < n - 1; r++) {
      const pairs = [], rest = [];
      for (let i = 0; i < n / 2; i++) {
        const x = a[i], y = a[n - 1 - i];
        if (x == null || y == null) rest.push(x == null ? y : x);
        else pairs.push(r % 2 ? [y, x] : [x, y]);
      }
      rounds.push({ pairs, rest });
      a = [a[0], a[n - 1]].concat(a.slice(1, n - 1));
    }
    return rounds;
  }
  function knockRound(keys, T, idx, startAt) {
    const isFinal = keys.length <= T.groupSize;
    const groups = isFinal ? [shuffle(keys.slice())] : makeGroups(keys, T.groupSize);
    return {
      i: idx, status: 'pending', startAt, final: isFinal,
      matches: groups.map(s => {
        const m = { seats: s, adv: isFinal ? s.length : Math.max(1, Math.min(T.advance, s.length - 1)) };
        if (s.length === 1) m.result = { bye: true, keys: s, totals: [0], piles: [0], wrong: [0], order: s.slice() };  // คนเดียว = บาย เข้ารอบเลย
        return m;
      })
    };
  }

  /* ---------- บอทเติมที่ ---------- */
  const LV_TH = { easy: 'ง่าย', medium: 'ปานกลาง', hard: 'ยาก' };
  const isBot = (T, k) => !!(T.players[k] && T.players[k].bot);
  // จำนวนบอทที่ต้องเติมตามรูปแบบ (N = ผู้เล่นจริง)
  function botsNeeded(type, N, groupSize) {
    if (N < 2) return 0;
    if (type === 'league') return N % 2;
    if (type === 'bracket') { let P = 1; while (P < N) P *= 2; return P - N; }
    const gs = Math.max(2, +groupSize || 4);
    return N <= gs ? (gs - N) : (gs - N % gs) % gs;
  }
  function addBots(T, n, now) {
    const lv = LV_TH[T.botLevel] ? T.botLevel : 'medium', keys = [];
    for (let i = 1; i <= n; i++) {
      const k = 'bot' + i;
      T.players[k] = { name: `บอท ${i} (${LV_TH[lv]})`, cls: 'บอท', uid: k, bot: true, level: lv, joinedAt: now + i };
      keys.push(k);
    }
    return keys;
  }
  // จำลองผลคู่/โต๊ะที่มีแต่บอท (เล่นจนจบจริงด้วยตัวเกม ไม่ต้องสร้างห้อง)
  function simMatch(T, m) {
    const seats = m.seats.map(k => ({ id: T.players[k].uid, name: T.players[k].name, bot: true, level: T.players[k].level || 'medium' }));
    const n = seats.length, games = (T.type === 'league' || T.type === 'bracket') ? 2 : 1;
    const tot = Array(n).fill(0), piles = Array(n).fill(0), wrong = Array(n).fill(0);
    for (let g = 0; g < games; g++) {
      let st = E.normalize(E.newGame(seats, { turnTime: 0, collect: T.collect, piles: T.piles, chal: T.chal, now: 0, start: games > 1 ? g : rnd(n) }));
      let guard = 0;
      while (st.phase === 'playing' && guard++ < 5000) {
        if (st.pend) {   // โหมดท้าทาย: บอทที่กดเร็วที่สุดได้ท้าทาย ไม่มีใครกด = ระบบเฉลย
          let by = -1, bt = 2;
          seats.forEach((x, i) => { const t = E.botChallenge(st, i, x.level); if (t >= 0 && t < bt) { bt = t; by = i; } });
          st = E.normalize(by >= 0 ? E.challenge(st, by, st.pend.at).state : E.settle(st, st.pend.id, st.pend.until));
          continue;
        }
        const mv = E.botMove(st, st.turn, seats[st.turn].level);
        const r = mv && mv.card != null ? E.play(st, st.turn, mv.card, mv.pile, 0) : E.claimNone(st, st.turn, 0);
        if (!r || r.error || !r.state) break;
        st = E.normalize(r.state);
      }
      (st.final || []).forEach((f, i) => { tot[i] += (f && f.total) || 0; piles[i] += (f && f.piles) || 0; });
      st.stats.forEach((x, i) => { wrong[i] += x.wrong || 0; });
    }
    const keys = m.seats.slice(), tie = keys.map(() => Math.random());
    const order = keys.map((_, i) => i).sort((a, b) => tot[b] - tot[a] || piles[b] - piles[a] || wrong[a] - wrong[b] || tie[a] - tie[b]);
    return { keys, totals: tot, piles, wrong, order: order.map(i => keys[i]), sim: true };
  }

  // แพ้คัดออก รอบแรก: บอทที่เติมมาจับคู่กับผู้เล่นจริงเสมอ (บอทไม่เจอกันเองในรอบแรก)
  // ถ้าไม่มีบอทเติมและจำนวนไม่ลงตัว จะใช้บายแทน (กันไว้กรณีข้อมูลเก่า)
  function bracketFirst(keys, startAt, bots) {
    if (bots && bots.length) {
      const hs = shuffle(keys.slice()), pairs = [];
      bots.forEach((b, i) => pairs.push(shuffle([hs[i], b])));
      for (let i = bots.length; i < hs.length; i += 2) pairs.push([hs[i], hs[i + 1]]);
      const matches = shuffle(pairs).map(p => ({ seats: p }));
      return { i: 0, status: 'pending', startAt, final: matches.length === 1, matches };
    }
    const ks = shuffle(keys.slice()), N = ks.length;
    let P = 1; while (P < N) P *= 2;
    const byes = P - N, slots = P / 2, matches = [];
    // สาย 1..slots: สายที่ i < byes เป็นบาย ที่เหลือเป็นคู่ · สลับตำแหน่งบายกับคู่ให้กระจาย
    const kinds = Array.from({ length: slots }, (_, i) => i < byes);
    const order = [];
    for (let i = 0; i < slots; i += 2) order.push(i);
    for (let i = 1; i < slots; i += 2) order.push(i);
    const kind = Array(slots); order.forEach((pos, j) => { kind[pos] = kinds[j]; });
    let p = 0;
    for (let i = 0; i < slots; i++) {
      if (kind[i]) { const k = ks[p++]; matches.push({ seats: [k], result: { bye: true, keys: [k], totals: [0], piles: [0], wrong: [0], order: [k], adv: [k] } }); }
      else { matches.push({ seats: [ks[p++], ks[p++]] }); }
    }
    return { i: 0, status: 'pending', startAt, final: slots === 1, matches };
  }
  // แพ้คัดออก รอบถัดไป: ผู้ชนะสายติดกันมาเจอกัน · เหลือ 2 คน = รอบชิง (+ คู่ชิงที่ 3)
  function bracketNext(T, prev, idx, startAt) {
    const win = prev.matches.map(m => m.result.order[0]);
    if (win.length === 2) {
      const losers = prev.matches.filter(m => !m.result.bye).map(m => m.result.order[1]);
      const r = { i: idx, status: 'pending', startAt, final: true, matches: [{ seats: win, kind: 'final' }] };
      if (losers.length === 2) r.matches.push({ seats: losers, kind: 'third' });
      else if (losers.length === 1) r.third = losers[0];
      return r;
    }
    const matches = [];
    for (let i = 0; i < win.length; i += 2) matches.push({ seats: [win[i], win[i + 1]] });
    return { i: idx, status: 'pending', startAt, final: false, matches };
  }

  // เริ่มทัวร์ (ผู้สมัครครบ หรือครูกดเริ่ม)
  function start(T, now) {
    const keys = Object.keys(T.players).filter(k => !isBot(T, k));
    if (keys.length < 2) return null;
    T.status = 'running'; T.current = 0; T.startedAt = now;
    const bots = addBots(T, botsNeeded(T.type, keys.length, T.groupSize), now);
    if (T.type === 'bracket') {
      T.rounds = [bracketFirst(keys, now + FIRST_MS, bots)];
    } else if (T.type === 'league') {
      T.rounds = circle(keys.concat(bots)).map((r, i) => ({ i, status: 'pending', startAt: i === 0 ? now + FIRST_MS : 0, rest: r.rest, matches: r.pairs.map(p => ({ seats: p })) }));
    } else {
      T.rounds = [knockRound(keys.concat(bots), T, 0, now + FIRST_MS)];
    }
    return T;
  }

  // ผลของห้องแข่ง 1 ห้อง (ยังไม่จบ = null)
  function roomResult(room, T) {
    const gm = room && room.game;
    if (!gm || gm.phase !== 'ended') return null;
    const s = E.normalize(clone(gm));
    const uid2key = {};
    Object.keys(T.players).forEach(k => { uid2key[T.players[k].uid] = k; });
    const keys = s.seats.map(x => uid2key[x.id] || x.id);
    const n = keys.length;
    const tot = Array(n).fill(0), piles = Array(n).fill(0), wrong = Array(n).fill(0);
    const M = room.match;
    if (M) {
      if ((M.k || 0) < M.n - 1) return null;
      arr(M.results).slice(0, M.k).forEach(r => {
        arr(r.final).forEach((f, i) => { tot[i] += (f && f.total) || 0; piles[i] += (f && f.piles) || 0; });
        arr(r.stats).forEach((x, i) => { wrong[i] += (x && x.wrong) || 0; });
      });
    }
    s.final.forEach((f, i) => { tot[i] += f.total || 0; piles[i] += f.piles || 0; });
    s.stats.forEach((x, i) => { wrong[i] += x.wrong || 0; });
    const tie = keys.map(() => Math.random());
    const order = keys.map((_, i) => i).sort((a, b) => tot[b] - tot[a] || piles[b] - piles[a] || wrong[a] - wrong[b] || tie[a] - tie[b]);
    return { keys, totals: tot, piles, wrong, order: order.map(i => keys[i]) };
  }
  const isDone = r => r.matches.every(m => !!m.result);

  // ตารางคะแนนลีก
  function table(T) {
    const rows = {};
    Object.keys(T.players).forEach(k => { rows[k] = { key: k, name: T.players[k].name, cls: T.players[k].cls || '', P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, GD: 0, Pts: 0 }; });
    T.rounds.forEach(r => r.matches.forEach(m => {
      const res = m.result; if (!res) return;
      const [a, b] = res.keys, ta = res.totals[0], tb = res.totals[1];
      [[a, ta, tb], [b, tb, ta]].forEach(([k, f, ag]) => {
        const x = rows[k]; if (!x) return;
        x.P++; x.GF += f; x.GA += ag;
        if (f > ag) { x.W++; x.Pts += 3; } else if (f === ag) { x.D++; x.Pts += 1; } else x.L++;
      });
    }));
    const list = Object.values(rows);
    list.forEach(x => { x.GD = x.GF - x.GA; });
    return list.sort((p, q) => q.Pts - p.Pts || q.GD - p.GD || q.GF - p.GF || String(p.name).localeCompare(String(q.name), 'th'));
  }

  // หลังรอบจบ: จัดรอบถัดไป หรือจบทัวร์
  function afterRound(T, now) {
    const r = T.rounds[T.current];
    if (T.type === 'league') {
      if (T.current + 1 < T.rounds.length) { T.current++; T.rounds[T.current].startAt = now + BREAK_MS; }
      else { T.status = 'done'; T.endedAt = now; T.final = table(T).map(x => x.key); }
      return T;
    }
    if (T.type === 'bracket') {
      r.matches.forEach(m => { if (!m.result.bye) m.result.adv = [m.result.order[0]]; });
      if (r.final) {
        const fin = r.matches.find(m => m.kind === 'final') || r.matches[0], th = r.matches.find(m => m.kind === 'third');
        T.final = fin.result.order.slice(0, 2).concat(th ? th.result.order.slice(0, 2) : (r.third ? [r.third] : []));
        T.status = 'done'; T.endedAt = now; return T;
      }
      T.rounds.push(bracketNext(T, r, T.rounds.length, now + BREAK_MS));
      T.current = T.rounds.length - 1;
      return T;
    }
    if (r.final) { T.status = 'done'; T.endedAt = now; T.final = r.matches[0].result.order; return T; }
    const adv = [];
    r.matches.forEach(m => { m.result.adv = m.result.order.slice(0, m.adv); adv.push(...m.result.adv); });
    if (adv.length === 1) { T.status = 'done'; T.endedAt = now; T.final = adv; return T; }
    T.rounds.push(knockRound(adv, T, T.rounds.length, now + BREAK_MS));
    T.current = T.rounds.length - 1;
    return T;
  }

  /* ---------- ห้องแข่งของแต่ละคู่/โต๊ะ ---------- */
  function roomFor(T, tid, ri, mi, m, now) {
    const seats = m.seats.map(k => { const p = T.players[k]; return { id: p.uid, name: p.name, bot: !!p.bot, level: p.bot ? (p.level || 'medium') : '' }; });
    const members = {};
    seats.forEach((x, i) => { if (!x.bot) members[x.id] = { name: x.name, joinedAt: now + i, online: false, lv: 0 }; });
    const host = (seats.find(x => !x.bot) || seats[0]).id;
    const league = T.type === 'league' || T.type === 'bracket';   // คู่ละ 2 เกม สลับคนเริ่ม
    const game = E.newGame(seats, { turnTime: T.turnTime || 0, collect: T.collect, piles: T.piles, chal: T.chal, now, start: league ? 0 : rnd(seats.length) });
    return clone({
      host, createdAt: now, status: 'playing', members,
      settings: { turnTime: T.turnTime || 0, collect: E.collectOf(T.collect), piles: E.pilesOf(T.piles), chal: E.chalOf(T.chal), match: league },
      tour: { tid, r: ri, m: mi, name: T.name || '' },
      match: league ? { id: 'T' + tid + '_' + ri + '_' + mi + '_' + now.toString(36), n: 2, k: 0, seats } : null,
      game
    });
  }
  async function createRoom(db, room) {
    for (let i = 0; i < 12; i++) {
      const code = String(10000 + rnd(90000));
      const r = await db.ref('rooms/' + code).transaction(cur => (cur ? undefined : room));
      if (r.committed) return code;
    }
    throw new Error('สร้างห้องแข่งไม่ได้');
  }

  /* ---------- เดินระบบ (เรียกทุก ~3 วินาที จากเครื่องที่เปิดหน้าทัวร์) ---------- */
  async function tick(db, tid, me, now) {
    const ref = db.ref('tournaments/' + tid);
    const T0 = normalize((await ref.get()).val());
    if (!T0) return;
    // 1) ผู้สมัครครบ → เริ่ม
    if (T0.status === 'open' && T0.cap && playerCount(T0) >= T0.cap) {
      await ref.transaction(cur => { if (!cur) return; const T = normalize(cur); if (T.status !== 'open' || playerCount(T) < T.cap) return; return clone(start(T, now)); });
      return;
    }
    if (T0.status !== 'running') return;
    const ri = T0.current, r0 = T0.rounds[ri];
    if (!r0) return;
    // 2) ถึงเวลาเริ่มรอบ → สร้างห้องแข่งทุกคู่พร้อมกัน (เครื่องเดียวที่ได้สิทธิ์)
    if ((r0.status === 'pending' && now >= r0.startAt) || (r0.status === 'creating' && now - (r0.lockAt || 0) > LOCK_MS)) {
      const claim = await ref.transaction(cur => {
        if (!cur) return; const T = normalize(cur); const r = T.rounds[ri];
        if (!r || T.current !== ri) return;
        if (r.status === 'pending' && now >= r.startAt || (r.status === 'creating' && now - (r.lockAt || 0) > LOCK_MS)) { r.status = 'creating'; r.lock = me; r.lockAt = now; return clone(T); }
      });
      if (!claim.committed) return;
      const T = normalize(claim.snapshot.val());
      const codes = [], sims = [];
      for (let mi = 0; mi < T.rounds[ri].matches.length; mi++) {
        const m = T.rounds[ri].matches[mi];
        const allBots = !m.result && m.seats.every(k => isBot(T, k));
        sims.push(allBots ? simMatch(T, m) : null);
        codes.push(m.result || allBots ? '' : (m.room || await createRoom(db, roomFor(T, tid, ri, mi, m, now))));
      }
      await ref.transaction(cur => {
        if (!cur) return; const X = normalize(cur); const r = X.rounds[ri];
        if (!r || r.lock !== me) return;
        r.matches.forEach((m, mi) => { if (codes[mi]) m.room = codes[mi]; if (sims[mi] && !m.result) m.result = sims[mi]; });
        r.status = 'live'; r.liveAt = now; delete r.lock;
        return clone(X);
      });
      return;
    }
    if (r0.status !== 'live') return;
    // 3) อ่านผลห้องที่จบแล้ว
    for (let mi = 0; mi < r0.matches.length; mi++) {
      const m = r0.matches[mi];
      if (m.result || !m.room) continue;
      const room = (await db.ref('rooms/' + m.room).get()).val();
      const res = roomResult(room, T0);
      if (!res) continue;
      await ref.transaction(cur => {
        if (!cur) return; const T = normalize(cur); const mm = T.rounds[ri] && T.rounds[ri].matches[mi];
        if (!mm || mm.result) return; mm.result = res; return clone(T);
      });
    }
    // 4) ทุกคู่จบ → ปิดรอบ จัดรอบถัดไป
    await ref.transaction(cur => {
      if (!cur) return; const T = normalize(cur); const r = T.rounds[ri];
      if (!r || T.current !== ri || r.status !== 'live' || !isDone(r)) return;
      r.status = 'done'; r.doneAt = now;
      return clone(afterRound(T, now));
    });
  }

  // ห้องแข่งที่ผู้เล่นคนนี้ต้องเข้าตอนนี้ (ถ้ามี)
  function myLiveMatch(T, key) {
    if (!T || T.status !== 'running') return null;
    const r = T.rounds[T.current];
    if (!r || r.status !== 'live') return null;
    const mi = r.matches.findIndex(m => m.seats.includes(key));
    if (mi < 0) return null;
    const m = r.matches[mi];
    return m.result || !m.room ? null : { room: m.room, r: T.current, m: mi };
  }

  /* ---------- แสดงผล (HTML) ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TYPE_TH = { knock: 'แบ่งกลุ่ม แข่งเป็นรอบ', league: 'ลีก พบกันหมด', bracket: 'แพ้คัดออก 1 ต่อ 1' };
  function nm(T, k) { const p = T.players[k]; return p ? esc(p.name) : '?'; }
  function roundTitle(T, r) {
    if (T.type === 'league') return `นัดที่ ${r.i + 1}`;
    if (T.type === 'bracket') {
      if (r.final) return ico('trophy') + ' รอบชิงชนะเลิศ';
      const n = r.matches.length * 2;
      if (r.i === 0 && r.matches.some(m => m.result && m.result.bye)) return 'รอบแรก (มีบาย)';
      return n === 4 ? 'รอบรองชนะเลิศ' : n === 8 ? 'รอบก่อนรองชนะเลิศ' : `รอบ ${n} คนสุดท้าย`;
    }
    return r.final ? ico('trophy') + ' รอบชิงชนะเลิศ' : `รอบที่ ${r.i + 1}`;
  }
  function statusTag(r, now) {
    if (r.status === 'done') return '<span class="ttag done">จบแล้ว</span>';
    if (r.status === 'live' || r.status === 'creating') return '<span class="ttag live">กำลังแข่ง</span>';
    if (r.startAt) return `<span class="ttag wait" data-count="${r.startAt}">เริ่มใน ${Math.max(0, Math.ceil((r.startAt - now) / 1000))} วิ</span>`;
    return '<span class="ttag">รอคิว</span>';
  }
  // opts: { me: key ของผู้ดู, watch: (code)=>html ปุ่มชม, now }
  function html(T, opts) {
    opts = opts || {};
    const now = opts.now || Date.now();
    const me = opts.me;
    let h = '';
    if (T.status === 'done' && T.final.length) {
      h += `<div class="tchamp">${ico('trophy')} แชมป์: <b>${nm(T, T.final[0])}</b>${T.final[1] ? ` · 🥈 ${nm(T, T.final[1])}` : ''}${T.final[2] ? ` · 🥉 ${nm(T, T.final[2])}` : ''}</div>`;
    }
    if (T.type === 'league' && T.status !== 'open') {
      h += `<h3>ตารางคะแนน</h3><div class="scroll"><table class="ttable"><tr><th>#</th><th>ผู้เล่น</th><th>แข่ง</th><th>ชนะ</th><th>เสมอ</th><th>แพ้</th><th>ได้</th><th>เสีย</th><th>+/-</th><th>แต้ม</th></tr>
        ${table(T).map((x, i) => `<tr class="${x.key === me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(x.name)}</td><td>${x.P}</td><td>${x.W}</td><td>${x.D}</td><td>${x.L}</td><td>${x.GF}</td><td>${x.GA}</td><td>${x.GD > 0 ? '+' : ''}${x.GD}</td><td><b>${x.Pts}</b></td></tr>`).join('')}</table></div>`;
    }
    if (T.rounds.length) {
      h += `<h3>${T.type === 'league' ? 'ตารางการแข่งขัน' : 'สายการแข่งขัน'}</h3>`;
      T.rounds.forEach(r => {
        h += `<div class="tround ${r.i === T.current && T.status === 'running' ? 'cur' : ''}"><div class="trhead"><b>${roundTitle(T, r)}</b>${statusTag(r, now)}</div>`;
        r.matches.forEach((m, mi) => {
          const res = m.result;
          const mine = m.seats.includes(me);
          const label = T.type === 'league' ? '' : T.type === 'bracket' ? `<span class="tlabel">${m.kind === 'final' ? 'ชิงชนะเลิศ' : m.kind === 'third' ? 'ชิงที่ 3' : 'คู่ที่ ' + (mi + 1)}</span>`
            : `<span class="tlabel">${r.final ? 'โต๊ะชิง' : 'กลุ่ม ' + String.fromCharCode(65 + mi)}</span>`;
          let body;
          if (T.type === 'bracket' && !(res && res.bye)) {
            const [a, b] = m.seats;
            const ia = res ? res.keys.indexOf(a) : -1, ib = res ? res.keys.indexOf(b) : -1;
            const wa = res && res.order[0] === a, wb = res && res.order[0] === b;
            const score = res ? `<b>${res.totals[ia]} – ${res.totals[ib]}</b>` : '<span class="mut">vs</span>';
            body = `<span class="${res ? (wa ? 'win' : 'out') : ''}">${nm(T, a)}${wa ? ' ' + ico('check') : ''}</span> ${score} <span class="${res ? (wb ? 'win' : 'out') : ''}">${nm(T, b)}${wb ? ' ' + ico('check') : ''}</span>`;
          } else if (T.type === 'league') {
            const [a, b] = m.seats;
            const score = res ? `<b>${res.totals[0]} – ${res.totals[1]}</b>` : '<span class="mut">vs</span>';
            body = `<span class="${res && res.totals[0] > res.totals[1] ? 'win' : ''}">${nm(T, a)}</span> ${score} <span class="${res && res.totals[1] > res.totals[0] ? 'win' : ''}">${nm(T, b)}</span>`;
          } else if (res && res.bye) {
            body = `${nm(T, m.seats[0])} <span class="mut">(บาย เข้ารอบอัตโนมัติ)</span>`;
          } else if (res) {
            body = res.order.map((k, i) => { const idx = res.keys.indexOf(k); const ad = !r.final && i < m.adv; return `<span class="${ad ? 'win' : 'out'}">${i + 1}. ${nm(T, k)} (${res.totals[idx]})${ad ? ' ' + ico('check') : ''}</span>`; }).join(' ');
          } else body = m.seats.map(k => nm(T, k)).join(' · ') + (r.final ? '' : ` <span class="mut">(เข้ารอบ ${m.adv} คน)</span>`);
          const w = m.room && !res && opts.watch ? opts.watch(m.room) : '';
          h += `<div class="tmatch ${mine ? 'mine' : ''}">${label}<span class="tbody">${body}</span>${w}</div>`;
        });
        if (r.third) h += `<div class="tmatch rest">อันดับ 3: ${nm(T, r.third)} (แพ้รอบรองฯ คนเดียว ไม่ต้องแข่งชิงที่ 3)</div>`;
        if (r.rest && r.rest.length) h += `<div class="tmatch rest">พักรอบนี้: ${r.rest.map(k => nm(T, k)).join(', ')}</div>`;
        h += '</div>';
      });
    }
    return h;
  }

  g.RatioTour = { FIRST_MS, BREAK_MS, NEXT_GAME_MS, TYPE_TH, normalize, start, tick, table, roomResult, afterRound, groupSizes, makeGroups, circle, knockRound, bracketFirst, bracketNext, botsNeeded, simMatch, LV_TH, myLiveMatch, html, playerCount, roomFor };
})(typeof window !== 'undefined' ? window : globalThis);
