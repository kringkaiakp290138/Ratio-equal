# ⚖️ เกมการ์ดอัตราส่วนที่เท่ากัน (ม.1)

เกมการ์ดออนไลน์ เล่นเดี่ยวกับบอท หรือแข่งกับเพื่อนต่างเครื่อง (ใช้ Firebase + GitHub Pages)

## ไฟล์ทั้งหมด (ต้องอยู่ในโฟลเดอร์ตามนี้)

```
index.html              ← หน้าเกมนักเรียน
admin.html              ← หลังบ้านครู
database.rules.json     ← กฎฐานข้อมูล (คัดลอกไปวางใน Firebase)
README.md               ← คู่มือนี้
css/style.css
js/firebase-config.js   ← ต้องใส่ค่า Firebase ของครู
js/cards.js             ← การ์ด 8 ชุด ชุดละ 10 ใบ
js/engine.js            ← กติกาเกม
js/app.js               ← ระบบหน้านักเรียน
js/admin.js             ← ระบบหลังบ้านครู
```

> ยังไม่ตั้งค่า Firebase ก็เปิด `index.html` เล่นเดี่ยวกับบอทได้เลย

---

## ขั้นที่ 1 สร้างโปรเจกต์ Firebase ใหม่

1. เข้า https://console.firebase.google.com แล้วล็อกอินด้วย Gmail ของครู
2. กด **Add project** (หรือ **Create a project**)
3. ตั้งชื่อ เช่น `equal-ratio-card` → กด **Continue**
4. หน้า Google Analytics ให้ปิดสวิตช์ได้ → กด **Create project** → รอสักครู่ → กด **Continue**

## ขั้นที่ 2 เปิดระบบล็อกอิน

1. เมนูซ้าย **Build → Authentication** → กด **Get started**
2. แท็บ **Sign-in method**
   - กด **Anonymous** → เปิดสวิตช์ **Enable** → **Save** (ให้นักเรียนเข้าเล่นได้โดยไม่ต้องสมัคร)
   - กด **Add new provider** → **Email/Password** → เปิด **Enable** (ช่องแรก) → **Save**
3. แท็บ **Users** → กด **Add user** → ใส่อีเมลและรหัสผ่านสำหรับครู → **Add user**
   (จดอีเมลนี้ไว้ ใช้ในขั้นที่ 3)

## ขั้นที่ 3 สร้างฐานข้อมูล

1. เมนูซ้าย **Build → Realtime Database** → กด **Create Database**
2. เลือกที่ตั้ง **Singapore (asia-southeast1)** → **Next**
3. เลือก **Start in locked mode** → **Enable**
4. แท็บ **Rules** → ลบข้อความเดิมทั้งหมด
5. เปิดไฟล์ `database.rules.json` คัดลอกทั้งหมดไปวาง
6. แก้คำว่า `TEACHER_EMAIL` **ให้ครบทุกจุด (6 จุด)** เป็นอีเมลครูจากขั้นที่ 2 (ต้องอยู่ในเครื่องหมาย `' '` เหมือนเดิม)
   วิธีง่าย: กด Ctrl+H ในโปรแกรมแก้ข้อความ ค้นหา `TEACHER_EMAIL` แทนที่ด้วยอีเมลครู แล้วกด "แทนที่ทั้งหมด"
   ตัวอย่าง: `auth.token.email == 'kru@gmail.com'`
7. กด **Publish**

## ขั้นที่ 4 เอาค่าเชื่อมต่อมาใส่ในเกม

1. กดรูปเฟือง ⚙️ ข้าง **Project Overview** → **Project settings**
2. เลื่อนลงไปที่ **Your apps** → กดไอคอน **`</>`** (Web)
3. ตั้งชื่อแอป เช่น `equal-ratio-web` (ไม่ต้องติ๊ก Hosting) → **Register app**
4. จะเห็นโค้ด `const firebaseConfig = { ... }` ให้คัดลอกค่าในวงเล็บปีกกา
5. เปิดไฟล์ `js/firebase-config.js` แล้วใส่ค่าให้ครบทุกบรรทัด เช่น
   ```js
   window.FIREBASE_CONFIG = {
     apiKey: "AIza....",
     authDomain: "equal-ratio-card.firebaseapp.com",
     databaseURL: "https://equal-ratio-card-default-rtdb.asia-southeast1.firebasedatabase.app",
     projectId: "equal-ratio-card",
     storageBucket: "equal-ratio-card.appspot.com",
     messagingSenderId: "1234567890",
     appId: "1:1234567890:web:abcdef"
   };
   ```
   ⚠️ ต้องมี `databaseURL` ถ้าในโค้ดที่คัดลอกมาไม่มี ให้ไปคัดลอกลิงก์จากหน้า **Realtime Database** (ลิงก์ด้านบนที่ขึ้นต้นด้วย `https://`)
6. บันทึกไฟล์

## ขั้นที่ 5 อัปโหลดขึ้น GitHub Pages

1. เข้า https://github.com → กด **+** มุมขวาบน → **New repository**
2. ตั้งชื่อ เช่น `equal-ratio-card` → เลือก **Public** → **Create repository**
3. กดลิงก์ **uploading an existing file**
4. ลากไฟล์ `index.html`, `admin.html`, `database.rules.json`, `README.md` **และลากโฟลเดอร์ `css` กับ `js` ทั้งโฟลเดอร์** ลงไป (ใช้ Chrome จะเก็บโครงสร้างโฟลเดอร์ให้)
5. กด **Commit changes**
6. ไปที่ **Settings → Pages** → ช่อง **Branch** เลือก `main` และ `/ (root)` → **Save**
7. รอ 1–2 นาที รีเฟรชหน้า จะได้ลิงก์ เช่น `https://ชื่อผู้ใช้.github.io/equal-ratio-card/`

## ขั้นที่ 6 อนุญาตโดเมน GitHub ใน Firebase

1. กลับไป Firebase → **Authentication → Settings → Authorized domains**
2. กด **Add domain** → ใส่ `ชื่อผู้ใช้.github.io` (ไม่ต้องมี https:// และไม่ต้องมีชื่อ repository) → **Add**

## ขั้นที่ 7 ทดสอบ

- นักเรียน: เปิด `https://ชื่อผู้ใช้.github.io/equal-ratio-card/`
  ด้านล่างต้องขึ้นจุดสีเขียว "ออนไลน์แล้ว"
- ครู: เปิด `https://ชื่อผู้ใช้.github.io/equal-ratio-card/admin.html` แล้วล็อกอินด้วยอีเมลครู

## ขั้นที่ 8 สร้างรายชื่อห้องเรียน (ให้นักเรียนเลือกตอนสมัคร)

1. เปิดหน้าหลังบ้านครู (`admin.html`) แล้วล็อกอิน
2. กดแท็บ **👩‍🎓 ผู้เล่นและห้องเรียน** → กด **+ เพิ่มห้อง** → พิมพ์ชื่อห้อง เช่น `ม.1/1` → OK (ทำซ้ำจนครบทุกห้อง)
3. แท็บ **⚙️ ตั้งค่า** ใช้กำหนดเพดาน XP ต่อวันจากการเล่นกับบอทล้วน (ค่าเริ่มต้น 300)

**ผู้เล่นสมัครเองที่หน้าแรกของเกม**
- **นักเรียน**: ชื่อผู้เล่น + คำนำหน้า + ชื่อ-สกุล + เลือกห้อง + ตั้งรหัสผ่าน (อย่างน้อย 6 ตัว)
- **บุคคลทั่วไป**: ชื่อผู้เล่น + ตั้งรหัสผ่าน
- ครั้งต่อไปเข้าสู่ระบบด้วย **ชื่อผู้เล่น + รหัสผ่าน**
- คนที่ไม่สมัครเล่นได้แบบผู้เยี่ยมชม แต่ไม่ได้ XP และเหรียญ

**ผู้เล่นลืมรหัสผ่าน**
1. หลังบ้านครู แท็บ **👩‍🎓 ผู้เล่นและห้องเรียน** → กด **คัดลอกอีเมล** ที่ชื่อผู้เล่นคนนั้น
2. เปิด Firebase Console → **Authentication** → แท็บ **Users** → วางในช่องค้นหา
3. กดจุด ⋮ ท้ายแถว → **Delete account** → ยืนยัน
4. ให้ผู้เล่นสมัครใหม่ด้วย **ชื่อผู้เล่นเดิม** และตั้งรหัสผ่านใหม่ XP และเหรียญเดิมยังอยู่ครบ

## แก้ไขไฟล์ภายหลัง

ในหน้า repository กด **Add file → Upload files** แล้วลากไฟล์ที่แก้ไขไปวางในโฟลเดอร์เดิม (ถ้าเป็นไฟล์ใน `js` ให้กดเข้าโฟลเดอร์ `js` ก่อนแล้วจึงอัปโหลด) → **Commit changes** รอ 1–2 นาที

⚠️ ถ้าไฟล์ `database.rules.json` มีการเปลี่ยนแปลง ต้องทำขั้นที่ 3 ข้อ 4–7 ใหม่ด้วย (คัดลอกกฎใหม่ไปวาง แก้อีเมลครู แล้วกด **Publish**) ไม่อย่างนั้นบางเมนูจะใช้งานไม่ได้

---

## ปัญหาที่พบบ่อย

| อาการ | วิธีแก้ |
|---|---|
| หน้าแรกขึ้น "ยังไม่ได้ตั้งค่า Firebase" | ยังไม่ได้ใส่ค่าใน `js/firebase-config.js` หรือใส่ไม่ครบ (โดยเฉพาะ `databaseURL`) |
| ขึ้น "เชื่อมต่อไม่ได้" | ยังไม่เปิด Anonymous (ขั้นที่ 2) หรือยังไม่เพิ่มโดเมน (ขั้นที่ 6) |
| สร้างห้องไม่ได้ / permission denied | ยังไม่ได้ Publish กฎฐานข้อมูล (ขั้นที่ 3) |
| หลังบ้านครูขึ้น "อ่านข้อมูลไม่ได้" | อีเมลในกฎ (`TEACHER_EMAIL`) ไม่ตรงกับอีเมลที่ล็อกอิน |
| สมัครแล้วขึ้น "ระบบสมัครยังไม่เปิด" | ยังไม่ได้เปิด **Email/Password** ในขั้นที่ 2 หรือไปปิด *Enable create (sign-up)* ใน Authentication → Settings → User actions |
| แท็บ "ความเข้าใจผิด" ว่างหรืออ่านไม่ได้ | ยังไม่ได้วางกฎฐานข้อมูลชุดใหม่ (มีส่วน `mistakes`) แล้วกด Publish |
| แก้ไฟล์แล้วหน้าเว็บยังเหมือนเดิม | รอ 1–2 นาที แล้วกด Ctrl+F5 (มือถือ: ปิดแท็บแล้วเปิดใหม่) |
