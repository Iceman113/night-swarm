import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import {
  AUTOSAVE_INTERVAL_SECONDS,
  TICK_SECONDS,
  chooseUpgrade,
  createSnapshot,
  pauseGame,
  resumeGame,
  step,
  type GameState,
  type OfferId,
} from '@night-swarm/shared';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import { InputController } from '../game/input';
import { render } from '../game/renderer';
import { GameOver } from './GameOver';
import { Hud, type SaveIndicator } from './Hud';
import { LevelUpModal } from './LevelUpModal';
import { PauseOverlay } from './PauseOverlay';

interface Props {
  initial: GameState;
  /** True when the run was restored from a save (AC7). */
  restored: boolean;
  onExit: () => void;
  onPlayAgain: () => void;
  onShowLeaderboard: () => void;
  onLogin: () => void;
}

/** Longest frame we simulate; prevents a "spiral of death" after a long stall. */
const MAX_FRAME_SECONDS = 0.25;
const HUD_REFRESH_MS = 100;

export function GameScreen({ initial, restored, onExit, onPlayAgain, onShowLeaderboard, onLogin }: Props) {
  const { token } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState>(initial);
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const lastSavedAt = useRef(initial.elapsed);
  const pendingSave = useRef<Promise<unknown>>(Promise.resolve());
  const [restoredNotice, setRestoredNotice] = useState(restored);
  const [saveIndicator, setSaveIndicator] = useState<SaveIndicator>('idle');
  // The simulation lives in a ref; this counter re-renders the React overlays.
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  /** AC7: saves the current run for logged-in players. */
  const save = useCallback((keepalive = false) => {
    const state = stateRef.current;
    const t = tokenRef.current;
    if (!t || state.status === 'gameover') return;
    lastSavedAt.current = state.elapsed;
    setSaveIndicator('saving');
    const promise = api
      .saveRun(t, createSnapshot(state), keepalive)
      .then(() => setSaveIndicator('saved'))
      .catch(() => setSaveIndicator('error'));
    pendingSave.current = promise;
  }, []);

  const pause = useCallback(() => {
    const state = stateRef.current;
    if (state.status !== 'running') return;
    pauseGame(state);
    save();
    rerender();
  }, [save]);

  const resume = useCallback(() => {
    resumeGame(stateRef.current);
    setRestoredNotice(false);
    rerender();
  }, []);

  const choose = useCallback((id: OfferId) => {
    chooseUpgrade(stateRef.current, id);
    rerender();
  }, []);

  // Game loop: fixed 60 Hz simulation, rendering once per animation frame.
  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const input = new InputController(canvas);
    input.attach();

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(canvas.clientWidth * dpr);
      canvas.height = Math.floor(canvas.clientHeight * dpr);
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0;
    let last = performance.now();
    let accumulator = 0;
    let lastHud = 0;
    let lastStatus = stateRef.current.status;

    const frame = (now: number) => {
      const state = stateRef.current;
      const dt = Math.min((now - last) / 1000, MAX_FRAME_SECONDS);
      last = now;

      if (state.status === 'running') {
        accumulator += dt;
        while (accumulator >= TICK_SECONDS) {
          step(state, input.read(), TICK_SECONDS);
          accumulator -= TICK_SECONDS;
          if (state.status !== 'running') {
            accumulator = 0;
            break;
          }
        }
        if (state.elapsed - lastSavedAt.current >= AUTOSAVE_INTERVAL_SECONDS) save();
      }

      render(ctx, state, { joystick: input.joystick });

      if (state.status !== lastStatus || now - lastHud > HUD_REFRESH_MS) {
        lastStatus = state.status;
        lastHud = now;
        rerender();
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      input.detach();
      window.removeEventListener('resize', resize);
    };
  }, [save]);

  // Esc / P pauses; hiding the tab pauses (frame-rate independence); closing the tab saves.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' && e.code !== 'KeyP') return;
      const status = stateRef.current.status;
      if (status === 'running') pause();
      else if (status === 'paused') resume();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') pause();
    };
    const onPageHide = () => save(true);
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [pause, resume, save]);

  const state = stateRef.current;

  const saveAndQuit = async () => {
    save();
    await pendingSave.current;
    onExit();
  };

  return (
    <div className="game">
      <canvas ref={canvasRef} className="game-canvas" aria-label="Game area" />
      <Hud state={state} saveIndicator={token ? saveIndicator : 'guest'} onPause={pause} />

      {state.status === 'levelup' && state.offer && (
        <LevelUpModal level={state.level} offer={state.offer} upgrades={state.upgrades} onChoose={choose} />
      )}

      {state.status === 'paused' && (
        <PauseOverlay
          restored={restoredNotice}
          loggedIn={token !== null}
          onResume={resume}
          onQuit={token ? saveAndQuit : onExit}
        />
      )}

      {state.status === 'gameover' && (
        <GameOver
          kills={state.kills}
          elapsed={state.elapsed}
          level={state.level}
          victory={state.victory}
          beforeSubmit={() => pendingSave.current}
          onPlayAgain={onPlayAgain}
          onMenu={onExit}
          onLeaderboard={onShowLeaderboard}
          onLogin={onLogin}
        />
      )}
    </div>
  );
}
