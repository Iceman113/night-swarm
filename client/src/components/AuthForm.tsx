import { useState, type FormEvent } from 'react';
import { MAX_PASSWORD_BYTES, MIN_PASSWORD_LENGTH, USERNAME_PATTERN, passwordByteLength } from '@night-swarm/shared';
import { ApiError } from '../api';
import { useAuth } from '../auth/AuthContext';

interface Props {
  onDone: () => void;
  onCancel: () => void;
}

type Mode = 'login' | 'register';

/** AC8: the same rules as the server, checked before sending. */
export function clientValidationErrors(mode: Mode, username: string, password: string): string[] {
  if (mode === 'login') return username && password ? [] : ['Enter your username and password'];
  const errors: string[] = [];
  if (!USERNAME_PATTERN.test(username)) errors.push('Username must be 3–16 characters: letters, digits or underscore');
  if (password.length < MIN_PASSWORD_LENGTH) errors.push(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  else if (passwordByteLength(password) > MAX_PASSWORD_BYTES) errors.push(`Password must be at most ${MAX_PASSWORD_BYTES} bytes`);
  return errors;
}

export function AuthForm({ onDone, onCancel }: Props) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clientErrors = clientValidationErrors(mode, username, password);
    setErrors(clientErrors);
    if (clientErrors.length > 0) return;
    setBusy(true);
    try {
      if (mode === 'login') await login(username, password);
      else await register(username, password);
      onDone();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.details.length ? err.details : [err.message]);
      else setErrors(['Something went wrong']);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="screen">
      <form className="panel auth" onSubmit={submit} noValidate>
        <div className="tabs" role="tablist">
          {(['login', 'register'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              className={mode === m ? 'tab active' : 'tab'}
              onClick={() => {
                setMode(m);
                setErrors([]);
              }}
            >
              {m === 'login' ? 'Log in' : 'Register'}
            </button>
          ))}
        </div>
        <label>
          Username
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />
        </label>
        {mode === 'register' && (
          <p className="muted small">3–16 letters, digits or _ · password at least {MIN_PASSWORD_LENGTH} characters</p>
        )}
        {errors.length > 0 && (
          <ul className="error" role="alert">
            {errors.map((msg) => (
              <li key={msg}>{msg}</li>
            ))}
          </ul>
        )}
        <div className="button-column">
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {mode === 'login' ? 'Log in' : 'Create account'}
          </button>
          <button className="btn" type="button" onClick={onCancel}>
            Back
          </button>
        </div>
      </form>
    </div>
  );
}
