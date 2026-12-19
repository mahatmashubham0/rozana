import { CustomerContent } from '@/components/customer';
export const metadata = {
  title: 'My plans',
  robots: { index: false, follow: false },
};
export default function Page() {
  return <CustomerContent initialTab="Meals" back="/my-plans" />;
}
