export type Command = {
  occurrenceId: string;
  operationKey: string;
  status: string;
  reason?: string;
  proofUrl?: string;
  quantity?: number;
  otp?: string;
  confirmPast: boolean;
};
export type Pending = { day: string; items: Command[] };
export function loadQueue(key: string): Pending[] {
  const value = localStorage.getItem(key);
  return value ? JSON.parse(value) : [];
}
export function commit(key: string, items: Pending[]) {
  localStorage.setItem(key, JSON.stringify(items));
  return items;
}
