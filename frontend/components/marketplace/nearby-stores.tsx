'use client';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
const Nearby = dynamic(() => import('./directory').then((m) => m.HomeStores), {
  ssr: false,
});
export function NearbyStores() {
  const target = useRef<HTMLDivElement>(null);
  const [near, show] = useState(false);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) {
      show(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          show(true);
        }
      },
      { rootMargin: '320px' },
    );
    observer.observe(target.current!);
    return () => observer.disconnect();
  }, []);
  return <div ref={target}>{near && <Nearby />}</div>;
}
