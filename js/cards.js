/* =========================================================
   การ์ดอัตราส่วนที่เท่ากัน 8 ชุด ชุดละ 10 ใบ (รวม 80 ใบ)
   - ทุกเกมสุ่มอัตราส่วนอย่างต่ำ 8 แบบ จากคลัง 16 แบบ (ต่างชุดกันไม่เท่ากันเลย)
   - ใบที่ 1–8 ของแต่ละชุด : ตัวเลข a : b (คูณ 1,2,3,4,5,6,8,10)
   - ใบที่ 9–10 ของแต่ละชุด : ภาพสิ่งของ (สุ่มคู่ภาพใหม่ทุกเกม ไม่ผูกกับชุด)
   ========================================================= */
(function (g) {
  'use strict';

  // คลังอัตราส่วนอย่างต่ำ 16 แบบ (ไม่มีคู่ไหนเท่ากัน มีคู่สลับลำดับปนอยู่)
  const POOL = [[1, 2], [2, 1], [1, 3], [3, 1], [1, 4], [4, 1], [2, 3], [3, 2],
    [3, 4], [4, 3], [2, 5], [5, 2], [3, 5], [5, 3], [4, 5], [5, 4]];
  const DEFAULT_BASES = [[1, 2], [2, 3], [3, 4], [1, 3], [2, 5], [3, 5], [4, 5], [3, 2]];
  const NUM_K = [1, 2, 3, 4, 5, 6, 8, 10];
  const PICS = [
    [{ e: '🍎', n: 'แอปเปิล' }, { e: '🍊', n: 'ส้ม' }],
    [{ e: '🐶', n: 'สุนัข' }, { e: '🐱', n: 'แมว' }],
    [{ e: '⭐', n: 'ดาว' }, { e: '🌙', n: 'พระจันทร์' }],
    [{ e: '🚗', n: 'รถยนต์' }, { e: '🚲', n: 'จักรยาน' }],
    [{ e: '🍩', n: 'โดนัท' }, { e: '🧁', n: 'คัพเค้ก' }],
    [{ e: '🐟', n: 'ปลา' }, { e: '🦀', n: 'ปู' }],
    [{ e: '⚽', n: 'ลูกฟุตบอล' }, { e: '🏀', n: 'ลูกบาสเกตบอล' }],
    [{ e: '🌸', n: 'ดอกไม้' }, { e: '🍀', n: 'ใบโคลเวอร์' }],
    [{ e: '🐔', n: 'ไก่' }, { e: '🐷', n: 'หมู' }],
    [{ e: '✏️', n: 'ดินสอ' }, { e: '📘', n: 'หนังสือ' }]
  ];
  const TOTAL = 80;

  function gcd(x, y) { while (y) { [x, y] = [y, x % y]; } return x; }
  function lowest(c) { const d = gcd(c.a, c.b); return [c.a / d, c.b / d]; }
  const rnd = n => Math.floor(Math.random() * n);
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // สุ่มชุดการ์ดของเกมใหม่: อัตราส่วน 8 แบบ + คู่ภาพของการ์ดภาพ 16 ใบ [ลำดับคู่ภาพ, สลับซ้าย-ขวา]
  function randomSetup() {
    const bases = shuffle(POOL.slice()).slice(0, 8);
    const pics = Array.from({ length: 16 }, () => [rnd(PICS.length), rnd(2)]);
    return { bases, pics };
  }

  // สร้างสำรับ 80 ใบ จากอัตราส่วน 8 แบบ (pics ไม่ส่ง = คู่ภาพตามลำดับ)
  function makeDeck(bases, pics) {
    const CARDS = [];
    bases.forEach(([a, b], s) => {
      NUM_K.forEach((k, i) => CARDS.push({ id: s * 10 + i, set: s, a: a * k, b: b * k, pic: null }));
      const k2 = (a + b) * 2 <= 10 ? 2 : 1;
      [1, k2].forEach((k, j) => {
        const pp = pics ? pics[s * 2 + j] : [(s * 2 + j) % PICS.length, 0];
        const pair = PICS[pp[0]];
        CARDS.push({ id: s * 10 + 8 + j, set: s, a: a * k, b: b * k, pic: pp[1] ? [pair[1], pair[0]] : pair });
      });
    });
    const same = (x, y) => CARDS[x].set === CARDS[y].set;
    const nb = l => l.replace(/ ([:×]) /g, ' $1 ');

    function explain(cardId, topId) {
      const x = CARDS[cardId], y = CARDS[topId];
      const lx = lowest(x), ly = lowest(y);
      const lines = [];
      if (x.pic) lines.push(`การ์ดของเรา: นับ${x.pic[0].n}ได้ ${x.a} และ${x.pic[1].n}ได้ ${x.b} → ${x.a} : ${x.b}`);
      if (y.pic) lines.push(`การ์ดบนกอง: นับ${y.pic[0].n}ได้ ${y.a} และ${y.pic[1].n}ได้ ${y.b} → ${y.a} : ${y.b}`);
      const rx = (lx[0] === x.a) ? `${x.a} : ${x.b} เป็นอย่างต่ำแล้ว` : `${x.a} : ${x.b} = ${lx[0]} : ${lx[1]}`;
      const ry = (ly[0] === y.a) ? `${y.a} : ${y.b} เป็นอย่างต่ำแล้ว` : `${y.a} : ${y.b} = ${ly[0]} : ${ly[1]}`;
      lines.push(`ทำให้เป็นอย่างต่ำ: ${rx} ส่วน ${ry}`);
      lines.push(`คูณไขว้: ${x.a} × ${y.b} = ${x.a * y.b} แต่ ${x.b} × ${y.a} = ${x.b * y.a} ไม่เท่ากัน`);
      const t = classify(x, y);
      if (TIPS[t]) lines.push(TIPS[t](x, y));
      lines.push(`ดังนั้น ${x.a} : ${x.b} ≠ ${y.a} : ${y.b}`);
      return lines.map(nb);
    }
    function explainSame(cardId, topId) {
      const x = CARDS[cardId], y = CARDS[topId], lx = lowest(x);
      const lines = [];
      if (x.pic) lines.push(`การ์ดของเรา: นับ${x.pic[0].n}ได้ ${x.a} และ${x.pic[1].n}ได้ ${x.b} → ${x.a} : ${x.b}`);
      if (y.pic) lines.push(`การ์ดบนกอง: นับ${y.pic[0].n}ได้ ${y.a} และ${y.pic[1].n}ได้ ${y.b} → ${y.a} : ${y.b}`);
      lines.push(`ทำให้เป็นอย่างต่ำ: ทั้ง ${x.a} : ${x.b} และ ${y.a} : ${y.b} ได้ ${lx[0]} : ${lx[1]} เหมือนกัน`);
      lines.push(`คูณไขว้: ${x.a} × ${y.b} = ${x.a * y.b} และ ${x.b} × ${y.a} = ${x.b * y.a} เท่ากัน`);
      lines.push(`ดังนั้น ${x.a} : ${x.b} = ${y.a} : ${y.b} ลงกองนี้ได้`);
      return lines.map(nb);
    }
    function explainOk(cardId, topId) {
      const x = CARDS[cardId], y = CARDS[topId], l = lowest(x);
      return `${x.a} : ${x.b} = ${y.a} : ${y.b} (อย่างต่ำคือ ${l[0]} : ${l[1]})`;
    }
    function ptsHTML(pts) {
      if (pts === undefined || pts === null) return '';
      const cls = pts > 0 ? 'pos' : pts < 0 ? 'neg' : 'zero';
      return `<span class="cpt ${cls}">${pts > 0 ? '+' : ''}${pts}<small>แต้ม</small></span>`;
    }
    // HTML ของการ์ด 1 ใบ (ขนาดกำหนดด้วยตัวแปร CSS --cw)  pts = แต้มบนการ์ด (ไม่ส่ง = ไม่แสดง)
    function cardHTML(id, cls, pts) {
      const c = CARDS[id];
      cls = (cls || '') + (pts >= 1 && pts <= 3 ? ' pt' + pts : '');  // สีกรอบตามแต้ม (ไม่บอกว่าใบไหนชุดเดียวกัน)
      if (!c.pic) {
        const len = String(c.a).length + String(c.b).length;
        const sz = len <= 2 ? 'n1' : len === 3 ? 'n2' : 'n3';
        return `<div class="rcard ${cls}" data-id="${id}"><div class="rnum ${sz}"><span>${c.a}</span><i>:</i><span>${c.b}</span></div>${ptsHTML(pts)}</div>`;
      }
      const m = Math.max(c.a, c.b);
      const sz = m <= 2 ? 'p1' : m <= 4 ? 'p2' : 'p3';
      const grp = (e, n) => Array(n).fill(`<b>${e}</b>`).join('');
      return `<div class="rcard pic ${sz} ${cls}" data-id="${id}"><div class="pg">${grp(c.pic[0].e, c.a)}</div><div class="pcolon">:</div><div class="pg">${grp(c.pic[1].e, c.b)}</div>${ptsHTML(pts)}</div>`;
    }
    return { CARDS, bases, TOTAL, byId: id => CARDS[id], same, explain, explainSame, explainOk, cardHTML, classifyIds: (x, y) => classify(CARDS[x], CARDS[y]) };
  }

  /* จำแนกความเข้าใจผิด เมื่อวาง x (a:b) บนกอง y (c:d) แล้วไม่เท่ากัน */
  const MISTAKES = {
    reverse: 'สลับลำดับ (เช่น 2 : 3 กับ 3 : 2)',
    additive: 'บวก/ลบด้วยจำนวนเดียวกัน แทนการคูณ/หาร',
    oneterm: 'คูณ/หารแค่พจน์เดียว',
    other: 'อื่น ๆ (เทียบไม่ถูก)',
    missed: 'มองไม่ออกว่าเท่ากัน (กดจั่วทั้งที่มีใบลงได้)'
  };
  function classify(x, y) {
    if (x.a * y.a === x.b * y.b) return 'reverse';
    if (x.b - x.a === y.b - y.a) return 'additive';
    if (x.a === y.a || x.b === y.b) return 'oneterm';
    return 'other';
  }
  const TIPS = {
    reverse: (x, y) => `ระวัง: ${x.a} : ${x.b} กับ ${y.a} : ${y.b} สลับตำแหน่งกัน ลำดับของอัตราส่วนสำคัญ`,
    additive: (x, y) => `ระวัง: บวกหรือลบจำนวนเดียวกันทั้งสองพจน์ไม่ได้อัตราส่วนที่เท่ากัน ต้องคูณหรือหารด้วยจำนวนเดียวกัน`,
    oneterm: (x, y) => `ระวัง: ต้องคูณหรือหารทั้งสองพจน์ด้วยจำนวนเดียวกัน ไม่ใช่เปลี่ยนแค่พจน์เดียว`
  };

  const DEF = makeDeck(DEFAULT_BASES, null);
  g.RatioCards = Object.assign({}, DEF, { POOL, PICS, MISTAKES, makeDeck, randomSetup, lowest, gcd });
})(typeof window !== 'undefined' ? window : globalThis);
