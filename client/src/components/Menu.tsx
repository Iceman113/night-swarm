import { useEffect, useState } from 'react';
import type { SavedRunResponse } from '@night-swarm/shared';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import { formatTime } from '../format';

interface Props {
  onNewRun: (hadSave: boolean) => void;
  onContinue: (saved: SavedRunResponse) => void;
  onLeaderboard: () => void;
  onLogin: () => void;
}

export function Menu({ onNewRun, onContinue, onLeaderboard, onLogin }: Props) {
  const { user, token, personalBest, logout, loading } = useAuth();
  const [saved, setSaved] = useState<SavedRunResponse | null>(null);

  // AC7: offer "Continue run" if the player has a saved run.
  useEffect(() => {
    setSaved(null);
    if (!token) return;
    let cancelled = false;
    api
      .getSavedRun(token)
      .then((s) => !cancelled && setSaved(s))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="screen menu">
      <h1 className="title">
        Night<span>Swarm</span>
      </h1>
      <p className="tagline">Survive the night. Your weapon fires on its own.</p>

      <div className="panel">
        {loading ? (
          <p className="muted">Loading…</p>
        ) : user ? (
          <p className="welcome">
            Welcome, <strong>{user.username}</strong>
            {user.role === 'admin' && <span className="badge">admin</span>}
            <br />
            <span className="muted">Personal best: {personalBest ?? '—'}</span>
          </p>
        ) : (
          <p className="muted">Playing as guest – scores are not saved.</p>
        )}

        <div className="button-column">
          {saved && (
            <button className="btn btn-primary" onClick={() => onContinue(saved)}>
              Continue run · Lv {saved.snapshot.level} · {formatTime(saved.snapshot.elapsed)}
            </button>
          )}
          <button className={saved ? 'btn' : 'btn btn-primary'} onClick={() => onNewRun(saved !== null)}>
            New run
          </button>
          {saved && <p className="muted small">Starting a new run discards your saved run.</p>}
          <button className="btn" onClick={onLeaderboard}>
            Leaderboard
          </button>
          {user ? (
            <button className="btn" onClick={logout}>
              Log out
            </button>
          ) : (
            <button className="btn" onClick={onLogin}>
              Log in / Register
            </button>
          )}
        </div>
      </div>

      <div className="help muted small">
        <p>Move: WASD / arrow keys (drag on touch screens) · Pause: Esc or P · Upgrades: click or 1–3</p>
      </div>
    </div>
  );
}
