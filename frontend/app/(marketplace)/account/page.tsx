import { CustomerContent } from '@/components/customer';
export const metadata = {
  title: 'Account',
  robots: { index: false, follow: false },
};
export default function Page() {
  return <CustomerContent initialTab="Profile" back="/account" />;
}
