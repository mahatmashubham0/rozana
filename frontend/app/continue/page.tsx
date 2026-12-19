import { identity } from '@/lib/session';
import { redirect } from 'next/navigation';
export default async function Continue() {
  redirect((await identity()).redirect);
}
