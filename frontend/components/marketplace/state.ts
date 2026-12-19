'use client';
import { createContext, useContext } from 'react';
import type { Area, Viewer } from './types';

type MarketState = {
  area: Area | null;
  select: (area: Area | null) => void;
  user: Viewer;
  changeLocation: () => void;
  explore: () => void;
};
export const MarketContext = createContext<MarketState | null>(null);
export function useMarket() {
  const state = useContext(MarketContext);
  if (!state) throw new Error('Marketplace layout required.');
  return state;
}

export const storageKey = 'razona.search-area.v1';
export function readArea(): Area | null {
  try {
    const a = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (
      a &&
      [
        a.name,
        a.slug,
        a.city?.name,
        a.city?.slug,
        a.city?.state,
        a.pincode,
      ].every(
        (s) => typeof s === 'string' && s.length > 0 && s.length <= 120,
      ) &&
      /^\d{6}$/.test(a.pincode)
    )
      return a;
  } catch {
    /* Search remains usable with storage disabled. */
  }
  return null;
}
