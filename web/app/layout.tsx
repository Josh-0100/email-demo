import type { Metadata } from 'next';
import { DM_Sans, Hanken_Grotesk } from 'next/font/google';
import './globals.css';

const sans = DM_Sans({ subsets: ['latin'], variable: '--font-sans' });
const display = Hanken_Grotesk({ subsets: ['latin'], weight: ['700', '800'], variable: '--font-display' });

export const metadata: Metadata = {
  title: 'UK sender check',
  description: 'Checks prospects against Companies House before cold email.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${sans.variable} ${display.variable}`}>
      <body>{children}</body>
    </html>
  );
}
