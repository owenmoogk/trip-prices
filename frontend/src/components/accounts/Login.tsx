import { useSession } from '@global/session';

import CredentialsForm from './CredentialsForm';

export default function Login() {
  const { login } = useSession();
  return <CredentialsForm title="Log In" onSubmit={login} />;
}
