import { useSession } from '@global/session';

import FavoritePage from './resorts/FavoritePage';
import ResortsList from './resorts/ResortsList';
import WelcomePage from './WelcomePage';

export default function HomePage() {
  const { session } = useSession();

  if (session.status === 'loading') return null;
  if (session.status === 'anonymous') return <WelcomePage />;
  return (
    <>
      <FavoritePage />
      <ResortsList onlyFavorites />
    </>
  );
}
