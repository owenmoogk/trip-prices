import { useSession } from '@global/session';

import CredentialsForm from './CredentialsForm';

export default function Signup() {
  const { signup } = useSession();
  return <CredentialsForm title="Sign Up" onSubmit={signup} />;
}
