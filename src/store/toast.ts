import { createStore } from './create';
import { buzz, uid } from '../lib/fmt';
import type { IconName } from '../lib/icons';

export type Toast = { id: string; title: string; body?: string; tone: 'ok' | 'bad' | 'info' | 'gold'; icon?: IconName };
const store = createStore<{ list: Toast[] }>(null, { list: [] });
export const useToasts = () => store.use().list;

export const toast = {
  push(t: Omit<Toast, 'id'>) {
    const id = uid();
    store.set(s => ({ list: [...s.list.slice(-2), { ...t, id }] }));
    buzz(t.tone === 'bad' ? 18 : 10);
    window.setTimeout(() => toast.dismiss(id), 4200);
  },
  dismiss(id: string) { store.set(s => ({ list: s.list.filter(t => t.id !== id) })); },
};
