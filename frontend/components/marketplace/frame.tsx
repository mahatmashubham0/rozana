import type { ReactNode } from 'react';
import Link from 'next/link';
import { platformName } from '@/lib/platform';
import { MarketLogo } from './logo';
import { catalog, viewer } from './data';
import { marketing } from '@/lib/marketing';
import { Measurement } from './measurement';
import { MarketShell } from './shell';
import '@fontsource-variable/manrope';
import './market.css';
import './discovery.css';

export async function MarketFrame({ children }: { children: ReactNode }) {
  const [categories, account] = await Promise.all([catalog(), viewer()]);
  const tracking = marketing();
  const config = process.env.PLATFORM_LOGO;
  const logo =
    config &&
    !config.startsWith('//') &&
    /^\/[a-z0-9_/-]+\.(svg|png|webp)$/i.test(config)
      ? config
      : undefined;
  return (
    <MarketShell
      categories={categories || []}
      account={account}
      brand={<MarketLogo logo={logo} />}
    >
      {children}
      <footer className="m-footer">
        <div className="m-width">
          <div>
            <MarketLogo logo={logo} />
            <p>Daily services from your neighbourhood.</p>
          </div>
          <div>
            <b>Services</b>
            {categories?.map((c) => (
              <Link key={c.slug} href={'/' + c.slug}>
                {c.title}
              </Link>
            ))}
          </div>
          <div>
            <b>{platformName}</b>
            <Link prefetch={false} href="/about">
              About
            </Link>
            <Link prefetch={false} href="/blog">
              Blog
            </Link>
            <Link prefetch={false} href="/contact">
              Contact
            </Link>
            <Link prefetch={false} href="/#how-it-works">
              How it works
            </Link>
            <Link prefetch={false} href="/#questions">
              FAQs
            </Link>
            <Link prefetch={false} href="/become-a-vendor">
              Become a vendor
            </Link>
          </div>
          <div>
            <b>Your account</b>
            {tracking.enabled && <Measurement codes={tracking.codes} />}
            <Link prefetch={false} href="/my-plans">
              My plans
            </Link>
            <Link prefetch={false} href="/favourites">
              Favourites
            </Link>
            <Link prefetch={false} href="/compare">
              Compare plans
            </Link>
            <Link prefetch={false} href="/account">
              Profile &amp; preferences
            </Link>
            <Link prefetch={false} href="/sessions">
              Sessions
            </Link>
          </div>
          <small>
            © {new Date().getFullYear()} {platformName}
          </small>
        </div>
      </footer>
    </MarketShell>
  );
}
