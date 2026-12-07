/**
 * Extra UI edge cases. Each describe block names the acceptance criterion it extends.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createGame } from '@night-swarm/shared';
import { ApiError } from '../api';
import { StaticAuthProvider } from '../auth/AuthContext';
import { AuthForm, clientValidationErrors } from '../components/AuthForm';
import { GameOver } from '../components/GameOver';
import { Hud } from '../components/Hud';
import { Leaderboard } from '../components/Leaderboard';
import { LevelUpModal } from '../components/LevelUpModal';
import { formatTime } from '../format';
import { authState, mockFetch, renderWithAuth } from './utils';

const noop = () => undefined;

describe('time formatting edge cases', () => {
  it.each([
    [0, '0:00'],
    [0.99, '0:00'],
    [59.99, '0:59'],
    [60, '1:00'],
    [1799.9, '29:59'],
    [1800, '30:00'],
  ])('%s s → %s', (seconds, text) => {
    expect(formatTime(seconds)).toBe(text);
  });
});

describe('AC2/AC3 edge cases – level-up keys', () => {
  it('pressing 4 with 3 cards does nothing', async () => {
    const onChoose = vi.fn();
    renderWithAuth(<LevelUpModal level={2} offer={['might', 'haste', 'magnet']} upgrades={{}} onChoose={onChoose} />);
    await userEvent.keyboard('4');
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('pressing 2 when only the Heal card is shown does nothing; 1 picks Heal', async () => {
    const onChoose = vi.fn();
    renderWithAuth(<LevelUpModal level={40} offer={['heal']} upgrades={{}} onChoose={onChoose} />);
    await userEvent.keyboard('2');
    expect(onChoose).not.toHaveBeenCalled();
    await userEvent.keyboard('1');
    expect(onChoose).toHaveBeenCalledWith('heal');
  });

  it('letters and 0 do not pick a card', async () => {
    const onChoose = vi.fn();
    renderWithAuth(<LevelUpModal level={2} offer={['might', 'haste', 'magnet']} upgrades={{}} onChoose={onChoose} />);
    await userEvent.keyboard('a0');
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('a card at level 4 shows "Lv 4 → 5"', () => {
    renderWithAuth(<LevelUpModal level={9} offer={['pierce']} upgrades={{ pierce: 4 }} onChoose={noop} />);
    expect(screen.getByText('Lv 4 → 5')).toBeInTheDocument();
  });
});

describe('HUD edge cases', () => {
  it('XP one below the threshold shows a nearly full bar and "14/15 XP" at level 3', () => {
    const state = createGame(1);
    state.level = 3;
    state.xp = 14;
    renderWithAuth(<Hud state={state} saveIndicator="idle" onPause={noop} />);
    expect(screen.getByText('LV 3 · 14/15 XP')).toBeInTheDocument();
  });

  it('a fraction of an HP left is shown as 1, not 0 (the player is still alive)', () => {
    const state = createGame(1);
    state.player.hp = 0.3;
    renderWithAuth(<Hud state={state} saveIndicator="idle" onPause={noop} />);
    expect(screen.getByText('1 / 100 HP')).toBeInTheDocument();
  });

  it('max HP follows Vitality (level 2 → 140)', () => {
    const state = createGame(1);
    state.upgrades = { vitality: 2 };
    state.player.hp = 140;
    renderWithAuth(<Hud state={state} saveIndicator="idle" onPause={noop} />);
    expect(screen.getByText('140 / 140 HP')).toBeInTheDocument();
  });

  it('guests are told their progress is not saved', () => {
    renderWithAuth(<Hud state={createGame(1)} saveIndicator="guest" onPause={noop} />);
    expect(screen.getByText('Guest – progress not saved')).toBeInTheDocument();
  });
});

describe('AC4 edge cases – game over screen', () => {
  it('surviving 30 minutes shows the victory title and 30:00', () => {
    mockFetch(() => [201, {}]);
    renderWithAuth(
      <GameOver kills={0} elapsed={1800} level={1} victory onPlayAgain={noop} onMenu={noop} onLeaderboard={noop} onLogin={noop} />,
    );
    expect(screen.getByText('You survived the night!')).toBeInTheDocument();
    expect(screen.getByText(/survived 30:00/)).toBeInTheDocument();
    expect(screen.getByTestId('final-score')).toHaveTextContent('1800');
  });

  it('dying instantly shows a score of 0 with the formula', () => {
    mockFetch(() => [201, {}]);
    renderWithAuth(
      <GameOver kills={0} elapsed={0.4} level={1} victory={false} onPlayAgain={noop} onMenu={noop} onLeaderboard={noop} onLogin={noop} />,
    );
    expect(screen.getByText('0 kills × 10 + 0 s = 0')).toBeInTheDocument();
  });

  it('a score outside the top 10 shows the personal best but no rank', async () => {
    mockFetch(() => [201, { id: 5, score: 20, personalBest: 300, isNewPersonalBest: false, rank: null }]);
    renderWithAuth(
      <GameOver kills={1} elapsed={10} level={1} victory={false} onPlayAgain={noop} onMenu={noop} onLeaderboard={noop} onLogin={noop} />,
      { id: 1, username: 'p', role: 'player' },
    );
    expect(await screen.findByText(/Personal best: 300/)).toBeInTheDocument();
    expect(screen.queryByText(/rank #/)).not.toBeInTheDocument();
  });

  it('server unreachable while submitting shows that the score was not saved', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    renderWithAuth(
      <GameOver kills={1} elapsed={10} level={1} victory={false} onPlayAgain={noop} onMenu={noop} onLeaderboard={noop} onLogin={noop} />,
      { id: 1, username: 'p', role: 'player' },
    );
    expect(await screen.findByText(/Score not saved: Cannot reach the server/)).toBeInTheDocument();
  });
});

describe('AC6 edge cases – leaderboard view', () => {
  it('an API error is shown instead of "No scores yet"', async () => {
    mockFetch(() => [500, { error: 'Internal server error' }]);
    renderWithAuth(<Leaderboard onBack={noop} />);
    expect(await screen.findByText('Internal server error')).toBeInTheDocument();
    expect(screen.queryByText('No scores yet')).not.toBeInTheDocument();
  });

  it('admin: Cancel keeps the entry and sends no DELETE', async () => {
    const entry = { rank: 1, id: 3, username: 'x', score: 50, kills: 2, durationSeconds: 30, level: 1, createdAt: '' };
    const fetchMock = mockFetch(() => [200, [entry]]);
    renderWithAuth(<Leaderboard onBack={noop} />, { id: 9, username: 'boss', role: 'admin' });
    await userEvent.click(await screen.findByRole('button', { name: /Delete score 50/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('50')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });
});

describe('AC8 edge cases – registration form', () => {
  it.each([
    ['17-character username', 'a'.repeat(17), 'password123', 1],
    ['accented username', 'László', 'password123', 1],
    ['73-byte password', 'goodname', 'a'.repeat(73), 1],
    ['both wrong', '', '123', 2],
  ])('client rejects %s before calling the API', (_label, username, password, count) => {
    expect(clientValidationErrors('register', username, password)).toHaveLength(count);
  });

  it('client accepts the 3/16-character and 8-character boundaries', () => {
    expect(clientValidationErrors('register', 'abc', '12345678')).toEqual([]);
    expect(clientValidationErrors('register', 'a'.repeat(16), '12345678')).toEqual([]);
  });

  it('the server\'s 409 message is shown in the form', async () => {
    const state = authState(null);
    state.register = vi.fn(async () => {
      throw new ApiError(409, 'Username is already taken');
    });
    render(
      <StaticAuthProvider value={state}>
        <AuthForm onDone={noop} onCancel={noop} />
      </StaticAuthProvider>,
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Register' }));
    await userEvent.type(screen.getByLabelText('Username'), 'alice');
    await userEvent.type(screen.getByLabelText('Password'), 'password123');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Username is already taken');
  });

  it('an invalid form never calls register()', async () => {
    const state = authState(null);
    render(
      <StaticAuthProvider value={state}>
        <AuthForm onDone={noop} onCancel={noop} />
      </StaticAuthProvider>,
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Register' }));
    await userEvent.type(screen.getByLabelText('Username'), 'ab');
    await userEvent.type(screen.getByLabelText('Password'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(state.register).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});
