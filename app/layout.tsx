import './globals.css';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'PT SSA | EPC Operations Portal',
  description: 'PT Sepuluh Sumber Anugerah Integrated EPC Operations, BoQ, Procurement & HR Portal',
};

export const viewport: Viewport = {
  themeColor: '#FF9A00',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
