export type Upgrade = { id: string; name: string; description: string; level: number; max: number; color: string };
export type PlayerStats = { hp: number; maxHp: number; damage: number; fireRate: number; speed: number; range: number; magnet: number };
export type RunState = { level: number; xp: number; kills: number; elapsed: number; stats: PlayerStats; upgrades: Record<string, number> };
export const UPGRADE_DEFS = [
  { id:'damage', name:'Void Rounds', description:'+25% weapon damage', color:'#a78bfa', max:5 },
  { id:'fireRate', name:'Rapid Pulse', description:'Fire 15% faster', color:'#38bdf8', max:5 },
  { id:'speed', name:'Phase Shift', description:'+12% movement speed', color:'#34d399', max:5 },
  { id:'maxHp', name:'Soul Vessel', description:'+20 max HP and heal 20', color:'#fb7185', max:5 },
  { id:'range', name:'Long Sight', description:'+20% weapon range', color:'#fbbf24', max:5 },
  { id:'magnet', name:'Graviton', description:'+35% XP pickup radius', color:'#f472b6', max:5 }
] as const;
export type UpgradeId = typeof UPGRADE_DEFS[number]['id'];
export function createSeededRng(seed:number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
export function xpThreshold(level:number) { return 5 * level; }
export function eligibleUpgrades(levels:Record<string,number>) { return UPGRADE_DEFS.filter(u => (levels[u.id] || 0) < u.max); }
export function chooseUpgrades(levels:Record<string,number>, rng:()=>number) {
  const eligible = [...eligibleUpgrades(levels)];
  for (let i=eligible.length-1;i>0;i--) { const j=Math.floor(rng()*(i+1)); [eligible[i],eligible[j]]=[eligible[j],eligible[i]]; }
  return eligible.slice(0,3);
}
export function applyUpgrade(state:RunState, id:string):RunState {
  const next = structuredClone(state);
  const current = next.upgrades[id] || 0;
  if (id === 'heal') { next.stats.hp = Math.min(next.stats.maxHp, next.stats.hp + next.stats.maxHp*.3); return next; }
  const def = UPGRADE_DEFS.find(u=>u.id===id);
  if (!def || current >= def.max) return next;
  next.upgrades[id] = current + 1;
  if (id==='damage') next.stats.damage *= 1.25;
  if (id==='fireRate') next.stats.fireRate *= 1.15;
  if (id==='speed') next.stats.speed *= 1.12;
  if (id==='maxHp') { next.stats.maxHp += 20; next.stats.hp = Math.min(next.stats.maxHp,next.stats.hp+20); }
  if (id==='range') next.stats.range *= 1.2;
  if (id==='magnet') next.stats.magnet *= 1.35;
  return next;
}
export function addXp(state:RunState, amount:number) {
  const next = structuredClone(state); next.xp += amount;
  let levels = 0;
  while (next.xp >= xpThreshold(next.level)) { next.xp -= xpThreshold(next.level); next.level++; levels++; }
  return { state:next, levels };
}
export function scoreFor(kills:number, seconds:number) { return kills * 10 + Math.floor(seconds); }
export function validateScore(input:{score:number;kills:number;duration:number}) {
  const {score,kills,duration}=input;
  return Number.isInteger(score) && Number.isInteger(kills) && Number.isInteger(duration) &&
    score>=0 && kills>=0 && duration>=0 && duration<=1800 && kills<=5*duration &&
    score===scoreFor(kills,duration);
}
export function makeInitialRun():RunState { return { level:1,xp:0,kills:0,elapsed:0,stats:{hp:100,maxHp:100,damage:24,fireRate:1,speed:230,range:500,magnet:72},upgrades:{} }; }