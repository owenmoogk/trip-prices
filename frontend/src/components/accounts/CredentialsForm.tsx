import type { Credentials } from '@trip/shared';
import type { SyntheticEvent } from 'react';
import { useState } from 'react';
import { useNavigate } from 'react-router';

import { errorMessage } from '@api/client';

/** The log in and sign up forms: on success, goes to the home page. */
export default function CredentialsForm({
  title,
  onSubmit,
}: {
  title: string;
  onSubmit: (credentials: Credentials) => Promise<void>;
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string>();
  const navigate = useNavigate();

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit({ username, password })
      .then(async () => navigate('/'))
      .catch((error: unknown) => setMessage(errorMessage(error)));
  };

  return (
    <form onSubmit={handleSubmit}>
      <h4>{title}</h4>
      <label htmlFor="username">Username</label>
      <input
        type="text"
        id="username"
        name="username"
        autoComplete="username"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
      />
      <label htmlFor="password">Password</label>
      <input
        type="password"
        id="password"
        name="password"
        autoComplete={title === 'Sign Up' ? 'new-password' : 'current-password'}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <p className="error">{message}</p>
      <input type="submit" />
    </form>
  );
}
