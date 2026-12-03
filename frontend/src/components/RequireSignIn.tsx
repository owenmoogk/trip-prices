import type { ReactElement } from 'react';
import { Navigate } from 'react-router-dom';

import { useSession } from '@global/session';

/** Sends anyone not signed in to the home page, which offers sign-in. */
export default function RequireSignIn({
  children,
}: {
  children: ReactElement;
}) {
  const { session } = useSession();

  if (session.status === 'loading') return null;
  if (session.status === 'anonymous') return <Navigate to="/" replace />;
  return children;
}
