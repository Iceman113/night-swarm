import { useEffect, useRef, useState } from 'react';
import { SCORE_PER_KILL, computeScore, type ScoreCreatedResponse } from '@night-swarm/shared';
import { ApiError, api } from '../api';
import { useAuth } from '../auth/AuthContext';
import { formatTime } from '../format';

interface Props {
  kills: number;
  elapsed: number;
  level: number;
  victory: boolean;
  /** Resolves when any in-flight autosave has finished (so it cannot recreate the save). */
  beforeSubmit?: () => Promise<unknown>;
  onPlayAgain: () => void;
  onMenu: () => void;
  onLeaderboard: () => void;
  onLogin: () => void;
}

type SubmitState =
  | { kind: 'guest' }
  | { kind: 'submitting' }
  | { kind: 'done'; result: ScoreCreatedResponse }
  | { kind: 'error'; message: string };

/** AC4: shows the score; logged-in players' scores are submitted automatically. */
export function GameOver(props: Props) {
  const { kills, elapsed, level, victory, beforeSubmit } = props;
  const { token, refresh } = useAuth();
  const seconds = Math.floor(elapsed);
  const score = computeScore(kills, elapsed);
  const [submit, setSubmit] = useState<SubmitState>(token ? { kind: 'submitting' } : { kind: 'guest' });
  const submitted = useRef(false);

  useEffect(() => {
    if (!token || submitted.current) return; // AC8: guests never send a score
    submitted.current = true;
    (async () => {
      try {
        await beforeSubmit?.();
        const result = await api.submitScore(token, { score, kills, durationSeconds: seconds, level });
        setSubmit({ kind: 'done', result });
        void refresh();
      } catch (e) {
        setSubmit({ kind: 'error', message: e instanceof ApiError ? e.message : 'Could not submit score' });
      }
    })();
  }, [token, score, kills, seconds, level, beforeSubmit, refresh]);

  return (
    <div className="overlay" role="dialog" aria-labelledby="gameover-title">
      <div className="panel gameover">
        <h2 id="gameover-title" className={victory ? 'victory' : 'defeat'}>
          {victory ? 'You survived the night!' : 'You were overwhelmed'}
        </h2>
        <div className="score-big" data-testid="final-score">
          {score}
        </div>
        <p className="score-formula">
          {kills} kills × {SCORE_PER_KILL} + {seconds} s = {score}
        </p>
        <p className="muted">
          Level {level} · survived {formatTime(elapsed)}
        </p>

        <div className="submit-status" aria-live="polite">
          {submit.kind === 'guest' && (
            <p>
              Log in to save your score.{' '}
              <button className="link" onClick={props.onLogin}>
                Log in / register
              </button>
            </p>
          )}
          {submit.kind === 'submitting' && <p className="muted">Submitting score…</p>}
          {submit.kind === 'done' && (
            <p>
              {submit.result.isNewPersonalBest ? '🏆 New personal best!' : `Personal best: ${submit.result.personalBest}`}
              {submit.result.rank !== null && <> · Leaderboard rank #{submit.result.rank}</>}
            </p>
          )}
          {submit.kind === 'error' && <p className="error">Score not saved: {submit.message}</p>}
        </div>

        <div className="button-column">
          <button className="btn btn-primary" onClick={props.onPlayAgain} autoFocus>
            Play again
          </button>
          <button className="btn" onClick={props.onLeaderboard}>
            Leaderboard
          </button>
          <button className="btn" onClick={props.onMenu}>
            Main menu
          </button>
        </div>
      </div>
    </div>
  );
}
