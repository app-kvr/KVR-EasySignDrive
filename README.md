# EasySign Drive

ระบบตรวจสอบและเซ็นเอกสาร PDF จาก Google Drive (React + Vite + Express)

## โครงสร้างโปรเจกต์
- `src/` — หน้าเว็บ React + Vite + Tailwind CSS v4 (`App.tsx`, `Signer.tsx`, `SignatureModal.tsx`)
- `server.ts` — Express server ให้บริการ `/api/*` และเชื่อมต่อ Vite middleware ตอน dev (เสิร์ฟ `dist/` ตอน production)
- `lib/server.ts` — Helper เชื่อมต่อ Google Drive API และ Supabase
- `schema.sql` — โครงสร้างตารางฐานข้อมูล Supabase

## คำสั่งใช้งาน
- `npm run dev` — รันเซิร์ฟเวอร์พัฒนาบนพอร์ต `3000`
- `npm run build` — Build หน้าเว็บลงโฟลเดอร์ `dist/`
- `npm start` — รัน production server บนพอร์ต `3000`
- `npm run lint` — ตรวจสอบ TypeScript (`tsc --noEmit`)

## Environment Variables
ดูรายการตัวแปรทั้งหมดได้ที่ `.env.example`:
- `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`
- `GOOGLE_CLIENT_EMAIL`, `GOOGLE_PRIVATE_KEY`
- `FOLDER_ROOT` หรือ `FOLDER_PENDING`, `FOLDER_DONE`, `FOLDER_REJECTED`
