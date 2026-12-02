import { useNavigate } from 'react-router';
import { Link } from 'react-router-dom';

import { useSession } from '@global/session';

function NavItem({ to, text }: { to: string; text: string }) {
  return (
    <div className="navItem">
      <Link to={to}>{text}</Link>
    </div>
  );
}

export default function Nav() {
  const { session, me, logout } = useSession();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout()
      .then(async () => navigate('/'))
      .catch((error: unknown) => console.error(error));
  };

  return (
    <div id="navigation">
      <div id="navBox">
        <NavItem to="/" text="Home" />
        {me ? (
          <>
            <NavItem to="/resorts" text="Resorts" />
            <div className="navItem">
              <button type="button" onClick={handleLogout}>
                Logout ({me.username})
              </button>
            </div>
          </>
        ) : (
          session.status === 'anonymous' && (
            <>
              <NavItem to="/login" text="Login" />
              <NavItem to="/signup" text="Sign Up" />
            </>
          )
        )}
      </div>
    </div>
  );
}
