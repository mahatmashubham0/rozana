import type { ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Trail } from '@/lib/market-seo';
export function Editorial({
  path,
  label,
  title,
  children,
}: {
  path: string;
  label: string;
  title: string;
  children: ReactNode;
}) {
  const campaign = path.startsWith('/campaign/');
  const weekly = path.endsWith('/weekly-lunch');
  return (
    <main className="m-width m-page">
      <Trail
        links={
          path.startsWith('/blog/')
            ? [
                ['Blog', '/blog'],
                [label, path],
              ]
            : [[label, path]]
        }
      />
      <article className={campaign ? 'm-copy m-promo' : 'm-copy'}>
        <div>
          <h1>{title}</h1>
          {children}
          {!campaign && (
            <Link className="m-primary" href="/tiffin">
              Explore tiffin services
            </Link>
          )}
        </div>
        {campaign && (
          <Image
            alt={
              weekly
                ? 'Roti, dal, rice and vegetables for lunch'
                : 'Stacked steel tiffin with a freshly prepared lunch'
            }
            src={weekly ? '/market/thali-640.avif' : '/market/tiffin.webp'}
            width={400}
            height={400}
            sizes="(max-width: 700px) 220px, 360px"
            unoptimized={weekly}
            preload
          />
        )}
      </article>
    </main>
  );
}
