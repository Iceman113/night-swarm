import { RESUME_INVULNERABILITY_SECONDS } from '@night-swarm/shared';

interface Props {
  restored: boolean;
  loggedIn: boolean;
  onResume: () => void;
  onQuit: () => void;
}

export function PauseOverlay({ restored, loggedIn, onResume, onQuit }: Props) {
  return (
    <div className="overlay" role="dialog" aria-labelledby="pause-title">
      <div className="panel">
        <h2 id="pause-title">{restored ? 'Run restored' : 'Paused'}</h2>
        {restored && (
          <p className="muted">
            Enemies were cleared. You are invulnerable for {RESUME_INVULNERABILITY_SECONDS} seconds after resuming.
          </p>
        )}
        <div className="button-column">
          <button className="btn btn-primary" onClick={onResume} autoFocus>
            {restored ? 'Start' : 'Resume'}
          </button>
          <button className="btn" onClick={onQuit}>
            {loggedIn ? 'Save & quit to menu' : 'Quit to menu (run is lost)'}
          </button>
        </div>
        <p className="muted small">Esc / P to pause and resume</p>
      </div>
    </div>
  );
}
