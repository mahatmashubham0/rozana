import { publicOrigin } from '@/lib/public-origin';
import { MarketFrame } from '@/components/marketplace';
import type { ReactNode } from 'react';
import { platformName } from '@/lib/platform';
import { verification } from '@/lib/marketing';
export const metadata = {
  ...(verification ? { verification: { google: verification } } : {}),
  metadataBase: new URL(publicOrigin),
  title: { default: platformName, template: '%s | ' + platformName },
};
export default function Layout({ children }: { children: ReactNode }) {
  return <MarketFrame>{children}</MarketFrame>;
}
