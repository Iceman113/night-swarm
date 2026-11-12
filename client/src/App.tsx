import { useState } from 'react';
import { createGame, randomSeed, restoreFromSnapshot, type GameState } from '@night-swarm/shared';
import { api } from './api';
import { useAuth } from './auth/AuthContext';
import { AuthForm } from './components/AuthForm';
import { GameScreen } from './components/GameScreen';
import { Leaderboard } from './components/Leaderboard';
import { Menu } from './components/Menu';

type Screen =
  | { name: 'menu' }
  | { name: 'auth' }
  | { name: 'leaderboard' }
  | { name: 'game'; state: GameState; restored: boolean; runId: number };

export function App() {
  const { token } = useAuth();
  const [screen, setScreen] = useState<Screen>({ name: 'menu' });

  const toMenu = () => setScreen({ name: 'menu' });
  const newRun = () => setScreen({ name: 'game', state: createGame(randomSeed()), restored: false, runId: Date.now() });

  switch (screen.name) {
    case 'menu':
      return (
        <Menu
          onNewRun={(hadSave) => {
            if (hadSave && token) void api.deleteSavedRun(token).catch(() => undefined);
            newRun();
          }}
          onContinue={(saved) =>
            setScreen({
              name: 'game',
              state: restoreFromSnapshot(saved.snapshot),
              restored: true,
              runId: Date.now(),
            })
          }
          onLeaderboard={() => setScreen({ name: 'leaderboard' })}
          onLogin={() => setScreen({ name: 'auth' })}
        />
      );
    case 'auth':
      return <AuthForm onDone={toMenu} onCancel={toMenu} />;
    case 'leaderboard':
      return <Leaderboard onBack={toMenu} />;
    case 'game':
      return (
        <GameScreen
          key={screen.runId}
          initial={screen.state}
          restored={screen.restored}
          onExit={toMenu}
          onPlayAgain={newRun}
          onShowLeaderboard={() => setScreen({ name: 'leaderboard' })}
          onLogin={() => setScreen({ name: 'auth' })}
        />
      );
  }
}
