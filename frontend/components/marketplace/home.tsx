import { preload } from 'react-dom';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  MapPinned,
  Utensils,
  CalendarCheck,
  Store,
  Plus,
} from 'lucide-react';
import { platformName } from '@/lib/platform';
import { catalog } from './data';
import { LocationPicker } from './location';
import { NearbyStores } from './nearby-stores';
import { CategoryList } from './catalog';

const steps = [
  [
    MapPinned,
    'Choose your area',
    'Enter your locality or PIN code, or use your current location.',
  ],
  [
    Utensils,
    'Connect to a kitchen',
    'Compare menus and prices, then request a plan. Already a customer? Enter your vendor code in My plans.',
  ],
  [
    CalendarCheck,
    'Manage your meals',
    'Once approved, view your meal balance, check deliveries and request changes.',
  ],
] as const;
const faq = [
  [
    'Can I browse without an account?',
    'Yes. You can explore services and choose a location without signing in. You’ll need a customer account to connect with a provider.',
  ],
  [
    'How do I add another tiffin provider?',
    'Open My plans, choose Add a vendor and enter the code from your provider. Each provider approves your request separately and has their own meal and payment history.',
  ],
  [
    'Can I skip a meal when I’m away?',
    'Go to Meals in your account and select the delivery you want to change. Your provider sets the cutoff time and decides how skipped meals affect your balance.',
  ],
  [
    'Why can’t I find a provider in my area?',
    'The location search lists places you can check. If there are no public listings, you can still ask a participating kitchen for its vendor code.',
  ],
  [
    'Which services can I use?',
    'Open Explore to see the current categories. Services marked coming soon are listed for information only.',
  ],
];

// The LCP asset is sized ahead of time so the first visitor never waits for an AVIF encode.
const heroSizes =
  '(max-width: 470px) 52vw, (max-width: 760px) 244px, (max-width: 1280px) 34vw, 440px';
const heroSources = [384, 640, 960]
  .map((width) => '/market/thali-' + width + '.avif ' + width + 'w')
  .join(', ');
function HeroArt() {
  return (
    <div className="m-art">
      <svg viewBox="0 0 540 460" fill="none" aria-hidden="true">
        <path
          fill="#DDF5EE"
          d="M105 88C197-13 407-11 474 71c67 81 57 242-36 330-90 84-289 31-354-40C15 286 32 167 105 88Z"
        />
        <g stroke="#ff8a3d" strokeLinecap="round" strokeWidth="6">
          <path d="m54 69 23 21m6-45 8 29M37 101l29 4" />
        </g>
        <path
          d="M361 398c58 65 146 21 116-4-29-23-39 35 12 33 28-1 35-34 30-59"
          stroke="#00796b"
          strokeWidth="2.5"
          strokeDasharray="5 8"
          strokeLinecap="round"
        />
        <path
          fill="#00796b"
          fillRule="evenodd"
          d="M516 360c-5-5-19-17-19-28a19 19 0 0 1 38 0c0 11-14 23-19 28Zm0-21a7 7 0 1 0 0-14 7 7 0 1 0 0 14Z"
        />
      </svg>
      <picture>
        <source type="image/avif" srcSet={heroSources} sizes={heroSizes} />
        <Image
          src="/market/thali.webp"
          width={1000}
          height={1000}
          sizes={heroSizes}
          fetchPriority="high"
          decoding="sync"
          loading="eager"
          alt="Indian thali with roti, rice, dal, paneer and vegetables"
        />
      </picture>
    </div>
  );
}

export async function MarketHome() {
  preload('/market/thali-384.avif', {
    as: 'image',
    type: 'image/avif',
    imageSrcSet: heroSources,
    imageSizes: heroSizes,
    fetchPriority: 'high',
  });
  const categories = await catalog();
  return (
    <main>
      <section className="m-hero">
        <div className="m-width">
          <div className="m-intro">
            <h1>
              Your daily needs,
              <br />
              <em>
                delivered.
                <svg viewBox="0 0 252 19" fill="none" aria-hidden="true">
                  <path d="M3 16Q116 -4 249 10Q146 5 3 19Z" fill="#ff8a3d" />
                </svg>
              </em>
            </h1>
            <p>
              Discover home-style tiffin services near you and manage your daily
              meals in one place.
            </p>
            <LocationPicker hero />
          </div>
          <HeroArt />
        </div>
      </section>
      <section className="m-width m-categories">
        <div className="m-title">
          <h2>Explore services</h2>
          <Link prefetch={false} href="/explore" className="m-textlink">
            View all <ArrowRight size={17} />
          </Link>
        </div>
        <CategoryList items={categories} />
      </section>
      <NearbyStores />
      <section className="m-width m-steps" id="how-it-works">
        <h2>How it works</h2>
        <div>
          {steps.map(([Icon, title, summary]) => (
            <div key={title}>
              <span>
                <Icon size={25} />
              </span>
              <h3>{title}</h3>
              <p>{summary}</p>
            </div>
          ))}
        </div>
      </section>
      <aside className="m-width m-partner">
        <Store size={40} />
        <div>
          <h2>Run a tiffin service?</h2>
          <p>
            Manage customers, meal plans and collections with {platformName}.
          </p>
        </div>
        <Link prefetch={false} href="/become-a-vendor">
          Become a vendor <ArrowRight size={18} />
        </Link>
      </aside>
      <section className="m-width m-faq" id="questions">
        <h2>Frequently asked questions</h2>
        <div>
          {faq.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus size={21} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
