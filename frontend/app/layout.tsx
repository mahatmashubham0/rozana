import type { ReactNode } from 'react';
import { platformName } from '@/lib/platform';
import './globals.css';

export const metadata = {
  title: platformName,
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-[#f3f8f6] text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
