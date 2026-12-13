/* =========================================================
   กลไกเกม (ใช้ร่วมกันทั้งโหมดเดี่ยวและออนไลน์) — กติกา "เก็บกอง"
   - แจกคนละ 5 ใบ, หงายกลางวง 4–8 ใบตามที่ตั้งก่อนเริ่มเกม (ค่าเริ่มต้น 4) ชุดละ 1 ใบ ใช้การ์ดเฉพาะชุดที่หงาย
   - การ์ดมีแต้ม 1 ถึง 3 ตามความยาก (คงที่): ตัวเลขคูณ 1–2 = 1 แต้ม, คูณ 3–5 = 2 แต้ม, คูณ 6–10 และการ์ดภาพ = 3 แต้ม
   - กองครบตามจำนวนที่ตั้งก่อนเริ่มเกม (3–8 ใบ ค่าเริ่มต้น 6) → คนลงใบสุดท้ายเก็บกอง ได้แต้มรวมทั้งกอง แล้วเปิดใบใหม่จากกองจั่ว
   - ไม่มีใบเท่ากัน → กด "จั่ว" เอง จั่วจนเจอแล้วต้องลงใบนั้นทันที
     (กดทั้งที่มีใบลงได้ = ผิด: จั่วโทษ 1 ใบ เสียตา)
   - มีคนลงหมดมือ → เล่นต่อให้ครบรอบ (ทุกคนได้จำนวนตาเท่ากัน) แล้วจบเกม
   - จบเกม: หมดมือ +3 / ค้างมือ หักตามแต้มบนการ์ดที่ค้าง
   - แต้มเท่ากัน → เก็บกองได้มากกว่าชนะ → ยังเท่าอีก = อันดับร่วม
   - วางผิด / กดจั่วทั้งที่มีใบลงได้ / หมดเวลา / ถูกข้ามตา → หัก 1 แต้ม
   - อัตราส่วนของแต่ละชุดและคู่ภาพ สุ่มใหม่ทุกเกม · คนเริ่ม (start) หมุนได้ในโหมดแมตช์
   - โหมดท้าทาย (เลือก 3/5/8 วินาที ตอนตั้งค่าเกม): วางการ์ดแล้วระบบยังไม่บอกถูกผิด คนอื่นกด "ท้าทาย!" ได้ในเวลาที่ตั้ง
     ท้าทายถูก (วางผิดจริง) ผู้ท้าทาย +2 · ท้าทายผิด ผู้ท้าทาย -1 · วางผิด (ถูกท้าทายหรือไม่ก็ตาม) = วางผิดตามปกติ การ์ดกลับเข้ามือ
   ========================================================= */
(function (g) {
  'use strict';
  const C = g.RatioCards;
  const HAND = 5;
  const PILES = 8, PILES_MIN = 4, PILES_DEF = 4;
  const pilesOf = v => { v = Math.round(+v); return v >= PILES_MIN && v <= PILES ? v : PILES_DEF; };
  // ตำแหน่งกองบนกระดาน: เรียงห่างเท่ากันรอบวง เริ่มจากทิศเหนือ ชื่อทิศ = ทิศที่ใกล้ที่สุดใน 8 ทิศ
  const pileAngle = (i, n) => i * 360 / n;
  const dirName = (i, n) => DIRS[Math.round(pileAngle(i, n) / 45) % 8];
  const COLLECT = 6, COLLECT_MIN = 3, COLLECT_MAX = 8;
  const collectOf = v => { v = Math.round(+v); return v >= COLLECT_MIN && v <= COLLECT_MAX ? v : COLLECT; };
  const OUT_BONUS = 3;
  // แต้มตามตำแหน่งการ์ดในชุด (ใบที่ 1–8 = ตัวเลขคูณ 1,2,3,4,5,6,8,10 · ใบที่ 9–10 = การ์ดภาพ)
  const PTS_BY_INDEX = [1, 1, 2, 2, 2, 3, 3, 3, 3, 3];
  const FAST_MS = 3000;
  const CHAL_SECS = [3, 5, 8], CHAL_WIN = 2, CHAL_LOSE = 1, CHAL_GRACE = 700;
  const chalOf = v => { v = Math.round(+v); return CHAL_SECS.includes(v) ? v : 0; };   // 0 = ปิดโหมดท้าทาย
  const DIRS = ['เหนือ', 'อีสาน', 'ตะวันออก', 'อาคเนย์', 'ใต้', 'หรดี', 'ตะวันตก', 'พายัพ'];

  const rnd = n => Math.floor(Math.random() * n);
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function arr(x) {
    if (x === null || x === undefined) return [];
    if (Array.isArray(x)) return x.filter(v => v !== null && v !== undefined);
    return Object.keys(x).sort((p, q) => p - q).map(k => x[k]).filter(v => v !== null && v !== undefined);
  }
  const PENALTY = 1;
  // สำรับของเกมนี้ (สร้างจากอัตราส่วนที่สุ่มไว้ใน state) — เก็บแคชตาม gid
  const deckCache = {};
  function deck(s) {
    if (!s || !s.bases || !s.bases.length) return C;
    if (!deckCache[s.gid]) deckCache[s.gid] = C.makeDeck(s.bases, s.pics && s.pics.length ? s.pics : null);
    return deckCache[s.gid];
  }
  const ZERO = () => ({ correct: 0, wrong: 0, streak: 0, best: 0, pic: 0, fast: 0, timeouts: 0, collects: 0, chalOk: 0, chalBad: 0 });

  function normalize(s) {
    if (!s) return s;
    s.seats = arr(s.seats).map(x => ({ id: x.id, name: x.name || '', bot: !!x.bot, level: x.level || '' }));
    const n = s.seats.length;
    s.hands = Array.from({ length: n }, (_, i) => arr(s.hands && s.hands[i]));
    s.bases = arr(s.bases).map(b => arr(b));
    const np = s.bases.length || PILES;
    s.piles = Array.from({ length: np }, (_, i) => arr(s.piles && s.piles[i]));
    s.draw = arr(s.draw);
    const p = s.pts || {};
    s.pts = Array.from({ length: C.TOTAL }, (_, i) => +(p[i] || 0));
    s.pics = arr(s.pics).map(b => arr(b).map(Number));
    s.start = s.start || 0;
    s.out = arr(s.out);
    s.stats = Array.from({ length: n }, (_, i) => Object.assign(ZERO(), (s.stats && s.stats[i]) || {}));
    s.score = Array.from({ length: n }, (_, i) => Object.assign({ pts: 0, piles: 0, pen: 0, chal: 0 }, (s.score && s.score[i]) || {}));
    s.chal = chalOf(s.chal);
    s.pend = s.pend && s.pend.card !== undefined && s.pend.card !== null ? s.pend : null;
    s.final = s.final ? Array.from({ length: n }, (_, i) => s.final[i] || {}) : null;
    s.ranks = arr(s.ranks);
    s.order = arr(s.order);
    s.turnTime = s.turnTime || 0;
    s.collect = collectOf(s.collect);
    s.seq = s.seq || 0;
    s.passStreak = s.passStreak || 0;
    s.endRound = !!s.endRound;
    s.mustPlay = (s.mustPlay === undefined || s.mustPlay === null) ? -1 : s.mustPlay;
    s.last = s.last || { seq: 0, type: 'start' };
    return s;
  }

  function newGame(seats, opts) {
    opts = opts || {};
    const now = opts.now || Date.now();
    const pts = [];
    for (let id = 0; id < C.TOTAL; id++) pts[id] = PTS_BY_INDEX[id % 10];
    let setup = opts.bases ? { bases: opts.bases, pics: opts.pics || [] } : C.randomSetup();
    if (!opts.bases) { const np = pilesOf(opts.piles); setup = { bases: setup.bases.slice(0, np), pics: setup.pics.slice(0, np * 2) }; }
    const nSets = setup.bases.length;
    const n = seats.length;
    const start = ((opts.start || 0) % n + n) % n;
    const piles = shuffle([...Array(nSets).keys()]).map(set => [set * 10 + rnd(10)]);
    const used = new Set(piles.map(p => p[0]));
    // ใช้เฉพาะการ์ดของชุดที่หงายอยู่กลางวง
    const pile = shuffle([...Array(nSets * 10).keys()].filter(i => !used.has(i)));
    const hands = seats.map(() => []);
    // แจกเริ่มจากคนเริ่ม (ผู้แจก) เวียนตามเข็มนาฬิกา
    for (let r = 0; r < HAND; r++) for (let k = 0; k < n; k++) hands[(start + k) % n].push(pile.pop());
    return {
      gid: Math.random().toString(36).slice(2, 9) + now.toString(36),
      phase: 'playing',
      seats: seats.map(x => ({ id: x.id, name: x.name || '', bot: !!x.bot, level: x.level || '' })),
      hands, piles, draw: pile, pts, bases: setup.bases, pics: setup.pics,
      start, turn: start, turnSeq: 1, turnStart: now, turnTime: opts.turnTime || 0, collect: collectOf(opts.collect), chal: chalOf(opts.chal), pend: null,
      out: [], endRound: false, passStreak: 0, mustPlay: -1,
      stats: seats.map(ZERO), score: seats.map(() => ({ pts: 0, piles: 0, pen: 0, chal: 0 })),
      final: null, ranks: [], order: [],
      seq: 0, last: { seq: 0, type: 'start' }, startedAt: now
    };
  }

  const topOf = (s, i) => { const p = s.piles[i]; return p.length ? p[p.length - 1] : -1; };
  const pileSum = (s, i) => s.piles[i].reduce((a, c) => a + s.pts[c], 0);
  function matchPile(s, card) { const D = deck(s); return s.piles.findIndex(p => p.length && D.same(card, p[p.length - 1])); }
  function moves(s, seat) {
    const D = deck(s);
    const cards = s.mustPlay >= 0 ? [s.mustPlay] : s.hands[seat];
    const m = [];
    cards.forEach(c => s.piles.forEach((p, i) => { if (p.length && D.same(c, p[p.length - 1])) m.push({ card: c, pile: i }); }));
    return m;
  }

  // สรุปแต้มและจัดอันดับ
  function endGame(s, now) {
    s.phase = 'ended'; s.endedAt = now; s.mustPlay = -1; s.turnSeq++;
    s.final = s.seats.map((_, i) => {
      const hand = s.hands[i];
      const handPts = hand.reduce((a, c) => a + s.pts[c], 0);
      const bonus = hand.length ? -handPts : OUT_BONUS;
      const pen = s.score[i].pen || 0, chal = s.score[i].chal || 0;
      return { pile: s.score[i].pts, piles: s.score[i].piles, left: hand.length, handPts, bonus, pen, chal, total: s.score[i].pts + bonus - pen * PENALTY + chal };
    });
    const F = s.final;
    const better = (a, b) => F[a].total > F[b].total || (F[a].total === F[b].total && F[a].piles > F[b].piles);
    s.ranks = s.seats.map((_, i) => 1 + s.seats.filter((__, j) => better(j, i)).length);
    s.order = s.seats.map((_, i) => i).sort((a, b) => s.ranks[a] - s.ranks[b] || a - b);
  }

  // ส่งตาให้คนถัดไปตามเข็มนาฬิกา
  function advance(s, now) {
    s.mustPlay = -1;
    const n = s.seats.length;
    const activeCount = n - s.out.length;
    if (activeCount <= 0) return endGame(s, now);
    if (s.passStreak >= activeCount) return endGame(s, now); // ทุกคนลงไม่ได้แล้ว
    let t = s.turn, wrapped = false;
    do { t = (t + 1) % n; if (t === s.start) wrapped = true; } while (s.out.includes(t));  // ครบรอบ = วนกลับมาถึงคนเริ่ม
    if (s.endRound && wrapped) return endGame(s, now);       // ครบรอบแล้ว
    s.turn = t; s.turnSeq++; s.turnStart = now;
  }

  function penalty(s, seat) {
    s.score[seat].pen = (s.score[seat].pen || 0) + 1;   // หัก 1 แต้ม
    const drew = s.draw.length ? s.draw.pop() : -1;
    if (drew >= 0) s.hands[seat].push(drew);
    return drew;
  }

  // ลงการ์ดถูก (การ์ดออกจากมือแล้ว) → ขึ้นกอง / เก็บกอง / หมดมือ
  function placeOk(s, seat, card, pile, fast) {
    const D = deck(s), st = s.stats[seat], hand = s.hands[seat];
    s.piles[pile].push(card);
    st.correct++; st.streak++; st.best = Math.max(st.best, st.streak);
    if (D.byId(card).pic) st.pic++;
    if (fast) st.fast++;
    let collect = null;
    if (s.piles[pile].length >= s.collect) {
      const got = s.piles[pile].slice();
      const sum = got.reduce((a, c) => a + s.pts[c], 0);
      s.score[seat].pts += sum; s.score[seat].piles++; st.collects++;
      s.piles[pile] = s.draw.length ? [s.draw.pop()] : [];
      collect = { sum, cards: got, refill: s.piles[pile].length ? s.piles[pile][0] : -1 };
    }
    const out = hand.length === 0;
    if (out) { s.out.push(seat); s.endRound = true; }
    s.passStreak = 0;
    return { out, collect, streak: st.streak };
  }
  // ลงการ์ดผิด: การ์ดอยู่ในมือ จั่วโทษ 1 ใบ หัก 1 แต้ม
  function placeBad(s, seat) {
    const st = s.stats[seat];
    st.wrong++; st.streak = 0;
    return penalty(s, seat);
  }

  // ลงการ์ด
  function play(s, seat, card, pile, now) {
    if (s.phase !== 'playing') return { error: 'เกมจบแล้ว' };
    if (s.pend) return { error: 'รอผลการท้าทายก่อน' };
    if (s.turn !== seat) return { error: 'ยังไม่ถึงตาของคุณ' };
    const hand = s.hands[seat];
    const hi = hand.indexOf(card);
    if (hi < 0) return { error: 'ไม่มีการ์ดใบนี้ในมือ' };
    if (s.mustPlay >= 0 && card !== s.mustPlay) return { error: 'ต้องลงใบที่จั่วได้ก่อน' };
    if (!(pile >= 0 && pile < s.piles.length)) return { error: 'ไม่พบกองการ์ดนี้' };
    if (!s.piles[pile].length) return { error: 'กองนี้ว่างแล้ว' };
    const D = deck(s);
    const top = topOf(s, pile);
    const fast = (now - s.turnStart) <= FAST_MS;
    s.seq++;
    if (s.chal) {
      // โหมดท้าทาย: วางไว้บนกองก่อน ยังไม่บอกถูกผิด รอคนท้าทายตามเวลาที่ตั้ง
      hand.splice(hi, 1);
      s.pend = { id: s.seq, seat, card, pile, top, fast, at: now, until: now + s.chal * 1000 };
      s.turnSeq++;
      s.last = { seq: s.seq, type: 'pend', seat, card, pile };
      return { state: s, res: { pend: true } };
    }
    const ok = D.same(card, top);
    let res;
    if (ok) {
      hand.splice(hi, 1);
      const r = placeOk(s, seat, card, pile, fast);
      s.last = { seq: s.seq, type: 'play', seat, card, pile, top, out: r.out, fast, streak: r.streak, csum: r.collect ? r.collect.sum : 0, collected: !!r.collect };
      res = { ok: true, top, fast, out: r.out, streak: r.streak, collect: r.collect };
    } else {
      const drew = placeBad(s, seat);
      s.last = { seq: s.seq, type: 'wrong', seat, card, pile, top, drew };
      res = { ok: false, top, drew, lines: D.explain(card, top), mistake: D.classifyIds(card, top) };
    }
    advance(s, now);
    return { state: s, res };
  }

  // โหมดท้าทาย: เฉลยการ์ดที่วางค้างไว้ (by = ที่นั่งผู้ท้าทาย, -1 = ไม่มีใครท้าทาย)
  function resolvePend(s, by, now) {
    const p = s.pend; s.pend = null;
    const D = deck(s), seat = p.seat;
    const ok = D.same(p.card, p.top);
    s.seq++;
    const L = { seq: s.seq, type: 'chal', seat, card: p.card, pile: p.pile, top: p.top, ok, by, fast: !!p.fast };
    if (by >= 0) {
      if (ok) { s.score[by].chal -= CHAL_LOSE; s.stats[by].chalBad++; L.cpts = -CHAL_LOSE; }
      else { s.score[by].chal += CHAL_WIN; s.stats[by].chalOk++; L.cpts = CHAL_WIN; }
    }
    if (ok) {
      const r = placeOk(s, seat, p.card, p.pile, !!p.fast);
      Object.assign(L, { out: r.out, streak: r.streak, csum: r.collect ? r.collect.sum : 0, collected: !!r.collect });
    } else {
      s.hands[seat].push(p.card);            // การ์ดกลับเข้ามือ
      L.drew = placeBad(s, seat);
    }
    s.last = L;
    advance(s, now);
    return { state: s, res: L };
  }
  // กด "ท้าทาย!" (คนแรกที่กดได้สิทธิ์ · คนวางท้าทายตัวเองไม่ได้)
  function challenge(s, seat, now) {
    if (s.phase !== 'playing') return { error: 'เกมจบแล้ว' };
    const p = s.pend;
    if (!p) return { error: 'มีคนท้าทายไปแล้ว หรือหมดเวลาท้าทายแล้ว' };
    if (!(seat >= 0 && seat < s.seats.length)) return { error: 'ผู้ชมท้าทายไม่ได้' };
    if (seat === p.seat) return { error: 'ท้าทายการ์ดของตัวเองไม่ได้' };
    if (now > p.until + CHAL_GRACE) return { error: 'หมดเวลาท้าทายแล้ว' };
    return resolvePend(s, seat, now);
  }
  // หมดเวลาท้าทาย ไม่มีใครกด → ระบบเฉลยเอง
  function settle(s, id, now) {
    if (s.phase !== 'playing' || !s.pend || s.pend.id !== id || now < s.pend.until) return null;
    return resolvePend(s, -1, now).state;
  }

  // กด "ไม่มีใบเท่ากัน – จั่ว"
  function claimNone(s, seat, now) {
    if (s.phase !== 'playing') return { error: 'เกมจบแล้ว' };
    if (s.pend) return { error: 'รอผลการท้าทายก่อน' };
    if (s.turn !== seat) return { error: 'ยังไม่ถึงตาของคุณ' };
    if (s.mustPlay >= 0) return { error: 'จั่วได้ใบที่ลงได้แล้ว ลงใบนั้นเลย' };
    const st = s.stats[seat], hand = s.hands[seat];
    const m = moves(s, seat);
    s.seq++;
    if (m.length) {
      // มีใบลงได้แต่กดจั่ว = ผิด
      st.wrong++; st.streak = 0;
      const ex = m[0], top = topOf(s, ex.pile);
      const drew = penalty(s, seat);
      s.last = { seq: s.seq, type: 'badclaim', seat, drew };
      advance(s, now);
      return { state: s, res: { ok: false, claim: true, card: ex.card, pile: ex.pile, top, drew, lines: deck(s).explainSame(ex.card, top), mistake: 'missed' } };
    }
    const drawn = [];
    let found = -1;
    while (s.draw.length) {
      const c = s.draw.pop(); hand.push(c); drawn.push(c);
      if (matchPile(s, c) >= 0) { found = c; break; }
    }
    if (found >= 0) {
      s.mustPlay = found; s.turnStart = now; s.turnSeq++; s.passStreak = 0;
      s.last = { seq: s.seq, type: 'drawfound', seat, n: drawn.length };
      return { state: s, res: { ok: true, found, drawn } };
    }
    s.passStreak++;
    s.last = { seq: s.seq, type: 'pass', seat, n: drawn.length };
    advance(s, now);
    return { state: s, res: { ok: true, pass: true, drawn } };
  }

  // หมดเวลา: จั่วโทษ 1 ใบ เสียตา
  function timeout(s, seq, now) {
    if (s.phase !== 'playing' || s.pend || s.turnSeq !== seq || !s.turnTime) return null;
    if (now < s.turnStart + s.turnTime * 1000) return null;
    return passTurn(s, 'timeout', now);
  }
  // เจ้าของห้องกดข้ามตาคนที่นั่งเฉย (ผลเหมือนหมดเวลา)
  function skip(s, seq, now) {
    if (s.phase !== 'playing' || s.pend || s.turnSeq !== seq) return null;
    return passTurn(s, 'skip', now);
  }
  function passTurn(s, type, now) {
    const seat = s.turn, st = s.stats[seat];
    st.timeouts++; st.streak = 0;
    const drew = penalty(s, seat);
    s.passStreak++;
    s.seq++;
    s.last = { seq: s.seq, type, seat, drew };
    advance(s, now);
    return s;
  }

  /* บอท 3 ระดับ
     ง่าย: สุ่มใบที่ลงได้ · ปานกลาง: เลือกเก็บกองที่ได้แต้มบวก
     ยาก: คิดแต้ม + ไม่ลงใบที่ 3 ให้คนถัดไปเก็บกองแต้มดี */
  const BOT_ACC = { easy: 0.6, medium: 0.8, hard: 0.95 };
  function botMove(s, seat, level) {
    const m = moves(s, seat), D = deck(s);
    if (!m.length) return { claim: true };
    if (Math.random() > (BOT_ACC[level] || 0.6)) {
      const cards = s.mustPlay >= 0 ? [s.mustPlay] : s.hands[seat];
      const c = cards[rnd(cards.length)];
      const wrong = s.piles.map((p, i) => i).filter(i => s.piles[i].length && !D.same(c, topOf(s, i)));
      if (wrong.length) return { card: c, pile: wrong[rnd(wrong.length)] };
    }
    if (level === 'easy') return m[rnd(m.length)];
    let best = null, bv = -Infinity;
    m.forEach(x => {
      const len = s.piles[x.pile].length + 1;
      const sum = pileSum(s, x.pile) + s.pts[x.card];
      let v;
      if (len >= s.collect) v = sum;
      else if (level === 'hard') v = (len === s.collect - 1 ? -Math.max(0, sum + 1) * 0.7 : 0) - s.pts[x.card] * 0.3;
      else v = 0;
      v += Math.random() * 0.2;
      if (v > bv) { bv = v; best = x; }
    });
    return best;
  }
  /* บอทท้าทาย: คืนจังหวะที่จะกด (สัดส่วนของเวลาท้าทาย 0–1) หรือ -1 = ไม่ท้าทาย
     ง่าย: จับผิดได้น้อยและกดช้า · ยาก: จับผิดได้บ่อยและกดเร็ว · บางครั้งท้าทายพลาด (การ์ดถูกแต่กด) */
  const BOT_CHAL = { easy: [0.35, 0.05, 0.55, 0.4], medium: [0.6, 0.04, 0.35, 0.45], hard: [0.85, 0.02, 0.15, 0.4] };
  function botChallenge(s, seat, level) {
    const p = s.pend; if (!p || seat === p.seat) return -1;
    const [hit, miss, t0, tw] = BOT_CHAL[level] || BOT_CHAL.easy;
    const wrong = !deck(s).same(p.card, p.top);
    if (Math.random() >= (wrong ? hit : miss)) return -1;
    return Math.min(0.95, t0 + Math.random() * tw);
  }
  function botDelay(level) {
    if (level === 'hard') return 900 + rnd(900);
    if (level === 'medium') return 1500 + rnd(1200);
    return 2200 + rnd(1800);
  }

  g.RatioEngine = {
    HAND, PILES, PILES_MIN, PILES_DEF, pilesOf, pileAngle, dirName, COLLECT, COLLECT_MIN, COLLECT_MAX, collectOf, OUT_BONUS, PENALTY, DIRS, FAST_MS,
    CHAL_SECS, CHAL_WIN, CHAL_LOSE, chalOf,
    deck, normalize, newGame, play, claimNone, timeout, skip, challenge, settle, botMove, botChallenge, botDelay, moves, pileSum, topOf, shuffle
  };
})(typeof window !== 'undefined' ? window : globalThis);
