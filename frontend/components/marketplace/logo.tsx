import 'server-only';
import Link from 'next/link';
import Image from 'next/image';
import { platformName } from '@/lib/platform';
export function MarketLogo({ logo }: { logo?: string }) {
  return (
    <Link
      prefetch={false}
      className="m-logo"
      href="/"
      aria-label={platformName + ' home'}
    >
      {logo ? (
        <Image src={logo} alt="" width={40} height={40} unoptimized />
      ) : (
        <svg
          width="44"
          height="44"
          viewBox="0 0 44 44"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M15 12v-1a7 7 0 0 1 14 0v1"
            stroke="currentColor"
            strokeWidth="3.4"
          />
          <path
            d="M4.5 17c0-4 3-7 7-7h21c4 0 7 3 7 7v2a2 2 0 0 1-2 2h-31a2 2 0 0 1-2-2zM5 24h34l-1 9a7 7 0 0 1-7 6H13a7 7 0 0 1-7-6z"
            fill="currentColor"
          />
          <path
            d="M15 29q7 8 14 0"
            stroke="white"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <circle
            cx="22"
            cy="22"
            r="4"
            fill="#ff923f"
            stroke="white"
            strokeWidth="1.5"
          />
        </svg>
      )}
      {platformName}
    </Link>
  );
}
