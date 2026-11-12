import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HEAL_CARD_ID } from '@night-swarm/shared';
import { clientValidationErrors } from '../components/AuthForm';
import { GameOver } from '../components/GameOver';
import { Leaderboard } from '../components/Leaderboard';
import { LevelUpModal } from '../components/LevelUpModal';
import { ADMIN, PLAYER, mockFetch, renderWithAuth } from './utils';

const noop = () => undefined;
const gameOverProps = {
  kills: 12,
  elapsed: 95.7,
  level: 4,
  victory: false,
  onPlayAgain: noop,
  onMenu: noop,
  onLeaderboard: noop,
  onLogin: noop,
};

describe('AC4/AC8 – game over screen', () => {
  it('shows score = kills × 10 + whole seconds', () => {
    mockFetch(() => [201, {}]);
    renderWithAuth(<GameOver {...gameOverProps} />);
    expect(screen.getByTestId('final-score')).toHaveTextContent('215');
    expect(screen.getByText('12 kills × 10 + 95 s = 215')).toBeInTheDocument();
  });

  it('guest: shows "Log in to save your score" and sends nothing', () => {
    const fetchMock = mockFetch(() => [201, {}]);
    renderWithAuth(<GameOver {...gameOverProps} />, null);
    expect(screen.getByText(/Log in to save your score/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('logged in: submits the score once and shows the result', async () => {
    const fetchMock = mockFetch(() => [
      201,
      { id: 1, score: 215, personalBest: 215, isNewPersonalBest: true, rank: 2 },
    ]);
    renderWithAuth(<GameOver {...gameOverProps} />, PLAYER);
    expect(await screen.findByText(/New personal best/)).toBeInTheDocument();
    expect(screen.getByText(/rank #2/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/scores');
    expect(JSON.parse(init!.body as string)).toEqual({ score: 215, kills: 12, durationSeconds: 95, level: 4 });
  });

  it('logged in: a rejected score shows an error', async () => {
    mockFetch(() => [400, { error: 'Invalid score', details: ['x'] }]);
    renderWithAuth(<GameOver {...gameOverProps} />, PLAYER);
    expect(await screen.findByText(/Score not saved: Invalid score/)).toBeInTheDocument();
  });
});

describe('AC6 – leaderboard view', () => {
  const entry = {
    rank: 1,
    id: 7,
    username: 'player1',
    score: 215,
    kills: 12,
    durationSeconds: 95,
    level: 4,
    createdAt: '2026-10-01T12:00:00.000Z',
  };

  it('edge: an empty leaderboard shows "No scores yet"', async () => {
    mockFetch(() => [200, []]);
    renderWithAuth(<Leaderboard onBack={noop} />);
    expect(await screen.findByText('No scores yet')).toBeInTheDocument();
  });

  it('normal: shows entries; players see no delete button', async () => {
    mockFetch(() => [200, [entry]]);
    renderWithAuth(<Leaderboard onBack={noop} />, PLAYER);
    expect(await screen.findByText('215')).toBeInTheDocument();
    expect(screen.getByText('1:35')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument();
  });

  it('AC8: an admin can delete an entry after confirming', async () => {
    let deleted = false;
    const fetchMock = mockFetch((url, init) => {
      if (init?.method === 'DELETE') {
        deleted = true;
        return [204, null];
      }
      return [200, deleted ? [] : [entry]];
    });
    renderWithAuth(<Leaderboard onBack={noop} />, ADMIN);
    await userEvent.click(await screen.findByRole('button', { name: /Delete score 215/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('No scores yet')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u, i]) => u === '/api/scores/7' && i?.method === 'DELETE')).toBe(true);
  });
});

describe('AC2/AC3 – level-up modal', () => {
  it('shows the offered cards and reports the chosen one', async () => {
    const onChoose = vi.fn();
    renderWithAuth(
      <LevelUpModal level={2} offer={['might', 'haste', 'magnet']} upgrades={{ might: 2 }} onChoose={onChoose} />,
    );
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(screen.getByText('Lv 2 → 3')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('card-haste'));
    expect(onChoose).toHaveBeenCalledWith('haste');
  });

  it('keyboard: pressing 3 picks the third card', async () => {
    const onChoose = vi.fn();
    renderWithAuth(<LevelUpModal level={2} offer={['might', 'haste', 'magnet']} upgrades={{}} onChoose={onChoose} />);
    await userEvent.keyboard('3');
    expect(onChoose).toHaveBeenCalledWith('magnet');
  });

  it('shows a single Heal card when nothing else is eligible', () => {
    renderWithAuth(<LevelUpModal level={30} offer={[HEAL_CARD_ID]} upgrades={{}} onChoose={noop} />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByText('Heal')).toBeInTheDocument();
  });
});

describe('AC8 – registration form validation', () => {
  it('accepts valid input', () => {
    expect(clientValidationErrors('register', 'good_name', '12345678')).toEqual([]);
  });

  it('rejects a bad username and a short password before calling the API', () => {
    expect(clientValidationErrors('register', 'x!', '123')).toHaveLength(2);
  });

  it('login only requires both fields to be filled in', () => {
    expect(clientValidationErrors('login', '', '')).toHaveLength(1);
    expect(clientValidationErrors('login', 'a', 'b')).toEqual([]);
  });
});

