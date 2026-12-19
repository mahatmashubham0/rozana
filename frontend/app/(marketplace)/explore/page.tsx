import { catalog, AreaButton, CategoryList } from '@/components/marketplace';
import { metadataFor } from '@/lib/market-seo';
export const metadata = metadataFor(
  '/explore',
  'Explore daily services',
  'Browse tiffin, water can and milk delivery services and check which categories are open.',
);
export default async function Explore() {
  const services = await catalog();
  return (
    <main className="m-width m-page">
      <div className="m-title">
        <h1>Explore services</h1>
        <AreaButton />
      </div>
      <CategoryList items={services} searchable />
    </main>
  );
}
