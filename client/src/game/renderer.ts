import {
  PLAYER_RADIUS,
  PROJECTILE_RADIUS,
  computeStats,
  type Enemy,
  type GameState,
} from '@night-swarm/shared';

const COLORS = {
  background: '#0d0b1a',
  grid: 'rgba(124, 92, 255, 0.08)',
  player: '#f5d76e',
  playerGlow: 'rgba(245, 215, 110, 0.35)',
  pickup: 'rgba(80, 220, 255, 0.07)',
  bat: '#b06cff',
  ghoul: '#55d68a',
  hit: '#ffffff',
  gem: '#4fe3ff',
  projectile: '#ffe9a3',
  hpBack: 'rgba(0,0,0,0.6)',
  hpFront: '#ff5c7a',
};

const GRID = 64;

export interface RenderExtras {
  joystick?: { origin: { x: number; y: number }; vector: [number, number] } | null;
}

/** Draws the whole scene with the camera centred on the player. */
export function render(ctx: CanvasRenderingContext2D, state: GameState, extras: RenderExtras = {}): void {
  const { width, height } = ctx.canvas;
  const dpr = window.devicePixelRatio || 1;
  const w = width / dpr;
  const h = height / dpr;
  const { player } = state;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, w, h);

  // Scrolling grid gives a sense of movement.
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  // First grid line left of / above the screen, in world coordinates → screen.
  const startX = Math.floor((player.x - w / 2) / GRID) * GRID - player.x + w / 2;
  const startY = Math.floor((player.y - h / 2) / GRID) * GRID - player.y + h / 2;
  ctx.beginPath();
  for (let x = startX; x < w; x += GRID) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = startY; y < h; y += GRID) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // World → screen.
  ctx.save();
  ctx.translate(w / 2 - player.x, h / 2 - player.y);

  const stats = computeStats(state.upgrades);
  ctx.fillStyle = COLORS.pickup;
  ctx.beginPath();
  ctx.arc(player.x, player.y, stats.pickupRadius, 0, Math.PI * 2);
  ctx.fill();

  for (const gem of state.gems) {
    ctx.fillStyle = COLORS.gem;
    ctx.beginPath();
    ctx.moveTo(gem.x, gem.y - 7);
    ctx.lineTo(gem.x + 5, gem.y);
    ctx.lineTo(gem.x, gem.y + 7);
    ctx.lineTo(gem.x - 5, gem.y);
    ctx.closePath();
    ctx.fill();
  }

  for (const enemy of state.enemies) drawEnemy(ctx, enemy, state.elapsed, player.x);

  ctx.shadowColor = COLORS.projectile;
  ctx.shadowBlur = 10;
  ctx.fillStyle = COLORS.projectile;
  for (const p of state.projectiles) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, PROJECTILE_RADIUS, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // Player blinks while invulnerable.
  const invulnerable = state.elapsed < player.invulnerableUntil;
  if (!invulnerable || Math.floor(state.elapsed * 12) % 2 === 0) {
    ctx.fillStyle = COLORS.playerGlow;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS + 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.player;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.background;
    ctx.beginPath();
    ctx.arc(player.x + player.facingX * 5, player.y - 3, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (extras.joystick) {
    const { origin, vector } = extras.joystick;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(origin.x, origin.y, 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    ctx.arc(origin.x + vector[0] * 28, origin.y + vector[1] * 28, 16, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, now: number, playerX: number): void {
  const flashing = now - e.hitAt < 0.08;
  ctx.fillStyle = flashing ? COLORS.hit : e.kind === 'bat' ? COLORS.bat : COLORS.ghoul;
  if (e.kind === 'bat') {
    const flap = Math.sin(now * 18 + e.id) * 4;
    ctx.beginPath();
    ctx.moveTo(e.x - e.radius - 6, e.y - 4 + flap);
    ctx.lineTo(e.x, e.y + e.radius * 0.6);
    ctx.lineTo(e.x + e.radius + 6, e.y - 4 + flap);
    ctx.lineTo(e.x, e.y - e.radius * 0.4);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  // Eyes look towards the player.
  const look = playerX > e.x ? 2 : -2;
  ctx.fillStyle = '#ff3355';
  ctx.fillRect(e.x - 4 + look, e.y - 3, 2, 2);
  ctx.fillRect(e.x + 2 + look, e.y - 3, 2, 2);

  if (e.hp < e.maxHp) {
    const barW = e.radius * 2;
    ctx.fillStyle = COLORS.hpBack;
    ctx.fillRect(e.x - barW / 2, e.y - e.radius - 8, barW, 3);
    ctx.fillStyle = COLORS.hpFront;
    ctx.fillRect(e.x - barW / 2, e.y - e.radius - 8, (barW * Math.max(e.hp, 0)) / e.maxHp, 3);
  }
}
