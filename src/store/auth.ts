import { createStore } from './create';
import type { AuthUser } from '../engine/auth';
import { settings } from './settings';
import { resetDemo } from './demo';

type AuthState = { user: AuthUser | null };

// The trusted session is owned by Better Auth in the dedicated BerreX D1 database.
// Do not persist a second copy of tokens or user identity in this UI store.
const store = createStore<AuthState>(null, { user: null });

function resetAccountData() {
  resetDemo();
  settings.set({
    accountId: undefined,
    profile: { name: 'Guest', email: '', avatar: 0, joined: Date.now() },
    watch: ['EUR/USD', 'BTC/USD', 'XAU/USD', 'AAPL', 'GBP/USD'],
    alerts: [],
    notifs: [
      { id: 'n1', title: 'Welcome to BerreX', body: 'Your market desk is live. Explore markets, set alerts and practice in the Demo Arena.', ts: Date.now(), read: false, kind: 'system' },
    ],
    holdings: [],
    plans: [],
    sample: false,
    lessons: [],
    pending: undefined,
    sub: undefined,
  });
}

export const auth = {
  get: store.get,
  user: () => store.get().user,
  isSignedIn: () => !!store.get().user,
  setUser(user: AuthUser) {
    const previousAccountId = settings.get().accountId;
    const changedAccount = previousAccountId !== user.id;

    if (changedAccount) resetAccountData();
    store.set({ user });
    const current = settings.get().profile;
    settings.set({
      onboarded: true,
      accountId: user.id,
      profile: {
        name: user.name,
        email: user.email,
        avatar: user.avatar ?? current?.avatar ?? 0,
        joined: current?.email?.toLowerCase() === user.email.toLowerCase()
          ? current.joined
          : Date.now(),
      },
    });
  },
  clear() {
    store.set({ user: null });
    resetAccountData();
  },
};

export const useAuth = () => store.use();
export const useIsGuest = () => !store.use().user;
