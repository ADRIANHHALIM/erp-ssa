import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'PT SSA | EPC Operations Portal',
  description: 'PT Sepuluh Sumber Anugerah Integrated EPC Operations, BoQ, Procurement & HR Portal',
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
