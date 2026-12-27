import { Noto_Sans_Thai } from 'next/font/google';
import './globals.css';

const notoThai = Noto_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap'
});

export const metadata = {
  title: 'EasySign Drive — ระบบเซ็นเอกสาร PDF',
  description: 'ระบบตรวจสอบและเซ็นเอกสาร PDF จาก Google Drive'
};

export default function Layout({ children }) {
  return (
    <html lang="th" className={notoThai.className}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
