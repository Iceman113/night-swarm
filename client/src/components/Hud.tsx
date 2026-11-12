import { computeStats, currentScore, xpToNextLevel, type GameState } from '@night-swarm/shared';
import { formatTime } from '../format';

export type SaveIndicator = 'idle' | 'saving' | 'saved' | 'error' | 'guest';

const SAVE_TEXT: Record<SaveIndicator, string> = {
  idle: '',
  saving: 'Saving…',
  saved: 'Run saved',
  error: 'Save failed',
  guest: 'Guest – progress not saved',
};

interface Props {
  state: GameState;
  saveIndicator: SaveIndicator;
  onPause: () => void;
}

export function Hud({ state, saveIndicator, onPause }: Props) {
  const maxHp = computeStats(state.upgrades).maxHp;
  const xpNeeded = xpToNextLevel(state.level);
  const hpPct = Math.max(0, (state.player.hp / maxHp) * 100);
  const xpPct = Math.min(100, (state.xp / xpNeeded) * 100);

  return (
    <div className="hud">
      <div className="xp-bar" title={`${state.xp} / ${xpNeeded} XP`}>
        <div className="xp-fill" style={{ width: `${xpPct}%` }} />
        <span className="xp-label">
          LV {state.level} · {state.xp}/{xpNeeded} XP
        </span>
      </div>
      <div className="hud-row">
        <div className="hp">
          <div className="hp-bar">
            <div className="hp-fill" style={{ width: `${hpPct}%` }} />
          </div>
          <span>
            {Math.ceil(state.player.hp)} / {maxHp} HP
          </span>
        </div>
        <div className="hud-stats">
          <span title="Time survived">⏱ {formatTime(state.elapsed)}</span>
          <span title="Kills">☠ {state.kills}</span>
          <span title="Score">★ {currentScore(state)}</span>
        </div>
        <div className="hud-right">
          <span className={`save-indicator save-${saveIndicator}`}>{SAVE_TEXT[saveIndicator]}</span>
          <button className="btn btn-small" onClick={onPause} aria-label="Pause">
            ❚❚
          </button>
        </div>
      </div>
    </div>
  );
}
