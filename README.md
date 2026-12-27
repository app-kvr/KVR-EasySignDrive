# เว็บเซ็นเอกสาร PDF จาก Google Drive

## ติดตั้ง
1. Google Cloud: เปิด Google Drive API, สร้าง Service Account และ JSON key
2. แชร์โฟลเดอร์ 01_รอเซ็น และ 02_เซ็นเสร็จแล้ว ให้อีเมล Service Account เป็น Editor (แนะนำให้อยู่ใน Shared Drive)
3. Supabase: รัน schema.sql ใน SQL Editor
4. คัดลอก .env.example เป็น .env.local แล้วกรอกค่า (ไอดีโฟลเดอร์คือท้าย URL)
5. `npm install` แล้ว `npm run dev` เปิด http://localhost:3000
6. Deploy เช่น Vercel โดยใส่ค่าเดียวกันใน Environment Variables

## ข้อจำกัด
- รหัสเข้าใช้เป็นรหัสรวม ชื่อและบทบาทเป็นการกรอกเอง ไม่ได้ยืนยันตัวตนรายบุคคล
- ย้ายไป 02 อัตโนมัติเมื่อมีทั้งหัวหน้าแผนกและ PCQI เซ็น
- เซ็นครั้งละหนึ่งจุด

## ทดสอบก่อนใช้จริง
ใช้ไฟล์ตัวอย่าง: หน้าแนวตั้ง/แนวนอน/หน้าหมุน, เซ็นสองบทบาท, เปิดไฟล์เดียวกันจากสองเครื่อง, มือถือ iOS และ Android
