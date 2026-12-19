import { FavoritesPage } from '@/components/marketplace/saved';
export const metadata = {
  title: 'Favourites',
  robots: { index: false, follow: false },
};
export default function Page() {
  return <FavoritesPage />;
}
