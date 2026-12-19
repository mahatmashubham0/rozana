export type Category = {
  slug: string;
  title: string;
  summary: string | null;
  image: string | null;
  enabled: boolean;
};
export type Area = {
  name: string;
  slug: string;
  pincode: string;
  city: { name: string; slug: string; state: string };
};
export type Viewer = {
  name: string;
  customer: boolean;
  vendor: boolean;
  redirect: string;
} | null;
export const matches = (s: Category, term: string) => {
  const aliases: Record<string, string> = {
    tiffin: 'food lunch dinner breakfast kitchen meal dabba',
    milk: 'dairy doodh',
    'water-can': 'bottle pani mineral jar',
  };
  const text = [s.title, s.summary, aliases[s.slug]].join(' ').toLowerCase();
  return term
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
};
export const photo = (c: Category) =>
  c.image && /^[a-z0-9-]+$/.test(c.image)
    ? '/market/' + c.image + '.webp'
    : null;
export const describe = (p: Area) => p.name + ', ' + p.city.name;
export type Offer = {
  offerKey: string;
  name: string;
  product: string;
  price: string;
  pricing: string;
  cadence: string;
  billingFrequency: string;
  slots: string[];
  preference: string;
  deliveryDays: number[];
  validityDays: number | null;
  includedUnits: string | null;
  items: {
    slot: string;
    minute: number;
    quantity: number;
    credits: number | null;
  }[];
};
export type Shop = {
  slug: string;
  name: string;
  city: string;
  cityName: string;
  area: string;
  areaName: string;
  category: string;
  description: string;
  cover: string | null;
  logo: string | null;
  cuisines: string[];
  currency: string;
  accepting: boolean;
  featured: boolean;
  isDemo: boolean;
  rating: number | null;
  reviewCount: number;
};
export type Card = Shop & {
  starting: Pick<
    Offer,
    'price' | 'cadence' | 'product' | 'pricing' | 'billingFrequency'
  >;
  slots: string[];
  preferences: string[];
  meters: number | null;
  coverage?: { city: string; area: string; meters: number }[];
};
export type Detail = Shop & {
  hours: string;
  revision: string;
  gallery: string[];
  paymentOptions: string[];
  policies: Record<string, string>;
  menu: { day: string; slot: string; items: string[] }[];
  faqs: { question: string; answer: string }[];
  offers: Offer[];
  reviews: { rating: number; body: string }[];
  coverage: {
    area: string;
    city: string;
    areaName: string;
    cityName: string;
    meters: number;
  }[];
};
export type Results = {
  total: number;
  page: number;
  limit: number;
  hasRatings: boolean;
  items: Card[];
  area: Area | null;
};
export const urlOf = (s: Shop) =>
  '/' + [s.category, s.city, s.area, s.slug].join('/');
export const media = (id: string | null) =>
  id && /^asset-[0-9a-f-]{36}$/.test(id)
    ? '/api/public/images/' + id.slice(6)
    : id && /^[a-z0-9-]+$/.test(id)
      ? '/market/' + id + '.webp'
      : null;
export const diet = (s: string) =>
  s === 'NON_VEG' ? 'Non-veg' : s === 'VEG' ? 'Vegetarian' : 'Custom';
export const displayPrice = (price: string, currency: string) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(+price);
export const period = (p: Card['starting']) =>
  p.pricing === 'PER_DELIVERY'
    ? 'delivery'
    : (
        { WEEKLY: 'week', MONTHLY: 'month', DAILY: 'day' } as Record<
          string,
          string
        >
      )[p.billingFrequency === 'ONE_TIME' ? p.cadence : p.billingFrequency] ||
      'plan';
export const distance = (m: number) =>
  m < 1000 ? m + ' m' : (m / 1000).toFixed(1) + ' km';
export const timeLabel = (m: number) =>
  String(Math.floor(m / 60)).padStart(2, '0') +
  ':' +
  String(m % 60).padStart(2, '0');
