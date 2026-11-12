import { useEffect } from 'react';
import { HEAL_CARD_ID, UPGRADE_INFO, type OfferId, type UpgradeLevels } from '@night-swarm/shared';

interface Props {
  level: number;
  offer: OfferId[];
  upgrades: UpgradeLevels;
  onChoose: (id: OfferId) => void;
}

/** AC2/AC3: the game is paused while this is open. Keys 1–3 pick a card. */
export function LevelUpModal({ level, offer, upgrades, onChoose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const index = Number(e.key) - 1;
      if (index >= 0 && index < offer.length) onChoose(offer[index]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [offer, onChoose]);

  return (
    <div className="overlay" role="dialog" aria-labelledby="levelup-title">
      <div className="panel levelup">
        <h2 id="levelup-title">Level {level}!</h2>
        <p className="muted">Choose an upgrade</p>
        <div className="cards">
          {offer.map((id, i) => {
            const info = UPGRADE_INFO[id];
            const current = id === HEAL_CARD_ID ? null : (upgrades[id] ?? 0);
            return (
              <button key={id} className="card" onClick={() => onChoose(id)} data-testid={`card-${id}`}>
                <span className="card-key">{i + 1}</span>
                <span className="card-icon">{info.icon}</span>
                <span className="card-name">{info.name}</span>
                {current !== null && (
                  <span className="card-level">
                    Lv {current} → {current + 1}
                  </span>
                )}
                <span className="card-desc">{info.description}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
