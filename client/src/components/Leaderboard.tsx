import { useCallback, useEffect, useState } from 'react';
import type { LeaderboardEntry } from '@night-swarm/shared';
import { ApiError, api } from '../api';
import { useAuth } from '../auth/AuthContext';
import { formatTime } from '../format';

interface Props {
  onBack: () => void;
}

/** AC6: top 10. AC8: admins see a delete button on each row. */
export function Leaderboard({ onBack }: Props) {
  const { user, token } = useAuth();
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const isAdmin = user?.role === 'admin';

  const load = useCallback(async () => {
    try {
      setError(null);
      setEntries(await api.leaderboard());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load leaderboard');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = async (id: number) => {
    if (!token) return;
    try {
      await api.deleteScore(token, id);
      setConfirmId(null);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Delete failed');
    }
  };

  return (
    <div className="screen">
      <div className="panel wide">
        <h2>Leaderboard</h2>
        {error && <p className="error">{error}</p>}
        {entries === null && !error && <p className="muted">Loading…</p>}
        {entries !== null && entries.length === 0 && <p className="empty">No scores yet</p>}
        {entries !== null && entries.length > 0 && (
          <table className="board">
            <thead>
              <tr>
                <th>#</th>
                <th>Player</th>
                <th className="num">Score</th>
                <th className="num">Kills</th>
                <th className="num">Time</th>
                <th className="num">Lv</th>
                {isAdmin && <th aria-label="Actions" />}
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className={e.username === user?.username ? 'me' : undefined}>
                  <td>{e.rank}</td>
                  <td>{e.username}</td>
                  <td className="num">{e.score}</td>
                  <td className="num">{e.kills}</td>
                  <td className="num">{formatTime(e.durationSeconds)}</td>
                  <td className="num">{e.level}</td>
                  {isAdmin && (
                    <td>
                      {confirmId === e.id ? (
                        <>
                          <button className="btn btn-small btn-danger" onClick={() => remove(e.id)}>
                            Confirm
                          </button>{' '}
                          <button className="btn btn-small" onClick={() => setConfirmId(null)}>
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          className="btn btn-small"
                          onClick={() => setConfirmId(e.id)}
                          aria-label={`Delete score ${e.score} by ${e.username}`}
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <button className="btn" onClick={onBack}>
          Back
        </button>
      </div>
    </div>
  );
}
