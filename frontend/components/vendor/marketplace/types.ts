export type Area = {
  id: string;
  name: string;
  city: { name: string; slug: string };
  slug: string;
  latitude: number;
  longitude: number;
};
export type Draft = {
  slug: string;
  name: string;
  description: string;
  hours: string;
  cuisines: string;
  cover?: string;
  logo?: string;
  gallery: string[];
  menuIds: string[];
  areas: string[];
  localityId: string;
  accepting: boolean;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  paymentOptions: string[];
  plans: { id: string; product: string }[];
  faqs: { question: string; answer: string }[];
  skip: string;
  pause: string;
  renewal: string;
};
export type Editor = {
  areas: Area[];
  category: string;
  store:
    | (Omit<Draft, 'plans' | 'areas' | 'cuisines'> & {
        status: string;
        cuisines: string[];
        coverage: { localityId: string }[];
        listings: { planId: string; product: string }[];
        policies: Pick<Draft, 'skip' | 'pause' | 'renewal'>;
      })
    | null;
  menus: { id: string; day: string; slot: string; items: string[] }[];
  plans: {
    id: string;
    name: string;
    validityDays: number | null;
    cadence: string;
    price: string;
    pricing: string;
    planItems: { slot: { name: string } }[];
  }[];
};
export type Request = {
  id: string;
  link: { status: string; user: { name: string } };
  planName: string;
  address: string;
  locality: { name: string; city: { name: string } };
  price: string;
  currency: string;
  payment: string;
  startDate: string;
  weekdays: number[];
};
