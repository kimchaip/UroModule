# MyDuty: mini app นับ OT เวร Uro

Mini app ใน Memento (หน้า My apps) นับจำนวนเวร Uro และ OT ของ kim ทีละเดือน
แทนแท็บ MyDuty ใน Google Sheet เดิม ดูอย่างเดียว ไม่เขียนข้อมูล

## หน้าจอ

- ปุ่ม ‹ › เปลี่ยนเดือน (แสดงปี พ.ศ.), ปุ่ม "เดือนนี้" กลับมาเดือนปัจจุบัน
- OT รวมของเดือน และตารางสรุป วันธรรมดา / วันหยุด (เสาร์-อาทิตย์ + นักขัตฯ) จำนวนเวรและ OT
- รายการเวรรายวัน พร้อมประเภทวันและชื่อวันหยุดนักขัตฯ

## กฎคำนวณ (kim, 2026-12-12 เหมือนชีตเดิม)

| เรื่อง | กฎ |
|---|---|
| เวร | Holidays ที่ `Calendar` = `Kim` และ `Title` = `Uro` (วันเดียวกันซ้ำ นับครั้งเดียวและขึ้นเตือน) |
| วันหยุดนักขัตฯ | วันนั้นมี Holidays ที่ `Calendar` = `Holidays` และ `Holiday` = จริง |
| เสาร์-อาทิตย์ | ถ้าไม่ใช่วันหยุดนักขัตฯ ดูจากวันในสัปดาห์ |
| OT ต่อเวร | วันธรรมดา 2 (บ่าย+ดึก), เสาร์-อาทิตย์และนักขัตฯ 3 (เช้า+บ่าย+ดึก) |
| ไม่นับ | Consult, OR นอกเวลา; ไม่ดูช่อง `OutOfDuty` |

ค่าเหล่านี้อยู่ด้านบนของ `myduty-logic.js` (object `myd`)

## ไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `myduty-logic.js` | สูตรคำนวณ (ไม่มี Memento API) |
| `src/app.js`, `src/style.css`, `src/body.html` | หน้าจอ และ `loadMemento()` อ่าน Holidays |
| `repository.js` | ส่วนต่อ Memento (id ของ library Holidays และ field) คัดลอกจากแอป OrQueue |
| `build.js` | รวมเป็น `index.html` ไฟล์เดียว: `node MiniApp/MyDuty/build.js` |
| `index.html` | หน้า mini app ที่ใช้จริง (สร้างจาก build.js อย่าแก้ตรง ๆ) ใช้คู่กับ `repository.js` |
| `test/myduty.test.js` | ทดสอบสูตร: `node MiniApp/MyDuty/test/myduty.test.js` |

ถ้าเปิด `index.html` นอก Memento จะแสดงข้อมูลตัวอย่าง

## วิธีสร้างใน Memento

1. ใน Memento กด **Add App**
   - ชื่อ: OT เวร Uro, Framework: **Plain HTML**
   - Libraries: เลือก **Holidays** อย่างเดียว ตั้งสิทธิ์เป็น **อ่านอย่างเดียว**
2. กด **Create** แล้วพิมพ์ใน Builder:
   "Create repository.js for the Holidays library and an empty index.html. I will paste index.html myself."
3. เปิด **Settings > Code** แทน `index.html` ด้วยไฟล์นี้ทั้งไฟล์
   - ดูใน `repository.js` ที่ Builder สร้าง: ต้องมี `repo.holidays` และชื่อ field `date`, `title_2`, `calendar`, `holiday`, `outofduty`
     ถ้าชื่อต่างจากนี้ ให้แทน `repository.js` ด้วยไฟล์ใน repo นี้ หรือบอก Claude ให้แก้ `loadMemento()`
4. เปิดแอป ถ้าแถบสีเหลือง "ข้อมูลตัวอย่าง" ยังอยู่ แปลว่าอ่าน Holidays ไม่ได้ (ดูข้อความสีแดงด้านบน)
5. เทียบกับชีต MyDuty เดิมหลาย ๆ เดือนก่อนลบชีต
