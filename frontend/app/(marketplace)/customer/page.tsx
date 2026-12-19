import { CustomerContent } from '@/components/customer';
export const metadata = {
  title: 'Customer dashboard',
  robots: { index: false, follow: false },
};
export default function Page() {
  return <CustomerContent initialTab="Home" back="/customer" />;
}
