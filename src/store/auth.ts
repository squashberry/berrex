import { createStore } from './create';
import type { AuthUser } from '../engine/auth';
import { settings } from './settings';

type AuthState = { user: AuthUser | null };
const store = createStore<AuthState>('auth', { user: null });

export const auth = {
  get: store.get,
  user: () => store.get().user,
  isSignedIn: () => !!store.get().user,
  /** Record a signed-in user and mirror their name and email into the profile card. */
  setUser(user: AuthUser) {
    store.set({ user });
    const prev = settings.get().profile;
    settings.set({ onboarded: true, profile: { name: user.name, email: user.email, avatar: user.avatar ?? prev?.avatar ?? 0, joined: prev?.joined && prev.email === user.email ? prev.joined : Date.now() } });
  },
  clear() {
    store.set({ user: null });
    const prev = settings.get().profile;
    settings.set({ profile: { name: 'Guest', email: '', avatar: prev?.avatar ?? 0, joined: prev?.joined ?? Date.now() } });
  },
};
export const useAuth = () => store.use();
export const useIsGuest = () => !store.use().user;
