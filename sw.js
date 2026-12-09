/* เกมการ์ดอัตราส่วนที่เท่ากัน — ตัวช่วยให้ติดตั้งเป็นแอป (ชื่อที่เก็บข้อมูลไม่ซ้ำกับเกมอื่น)
   ไฟล์ของเกม: ดึงจากเน็ตก่อนเสมอ (อัปเดตทันทีเมื่อแก้ไฟล์บน GitHub) ถ้าไม่มีเน็ตจึงใช้ที่เก็บไว้ในเครื่อง
   Firebase และไฟล์จากเว็บอื่น: ไม่ยุ่ง */
var CACHE = 'ratio-equal-v1';
var CORE = ["./", "./index.html", "./css/style.css", "./css/icons.css", "./css/theme-esports.css", "./js/firebase-config.js", "./js/qrcode.js", "./js/cards.js", "./js/engine.js", "./js/tour.js", "./js/app.js", "./logo.svg", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return Promise.all(CORE.map(function (u) { return c.add(u).catch(function () {}); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  // ลบเฉพาะที่เก็บเก่าของเกมนี้เอง ไม่แตะของเกมอื่นที่อยู่บนเว็บเดียวกัน
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('ratio-equal-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.indexOf(new URL(self.registration.scope).pathname) !== 0) return;
  e.respondWith(fetch(req).then(function (res) {
    if (res && res.ok) { var cp = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, cp); }); }
    return res;
  }).catch(function () { return caches.match(req, { ignoreSearch: true }).then(function (m) { return m || caches.match(new URL('./index.html', self.registration.scope).href); }); }));
});
