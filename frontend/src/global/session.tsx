import type { Me } from '@trip/shared';
import type { ReactNode } from 'react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

import * as auth from '@api/auth';

type SessionState =
  | { status: 'loading' }
  | { status: 'signedIn'; me: Me }
  | { status: 'anonymous' };

type SessionContextValue = {
  session: SessionState;
  me?: Me;
  logout: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    auth
      .getMe()
      .then((me) => {
        if (!cancelled) {
          setSession(me ? { status: 'signedIn', me } : { status: 'anonymous' });
        }
      })
      .catch((error: unknown) => {
        console.error(error);
        if (!cancelled) setSession({ status: 'anonymous' });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const logout = useCallback(async () => {
    await auth.logout();
    setSession({ status: 'anonymous' });
  }, []);

  const me = session.status === 'signedIn' ? session.me : undefined;

  return (
    <SessionContext.Provider value={{ session, me, logout }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}
