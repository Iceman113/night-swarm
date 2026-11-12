import { describe,it,expect } from 'vitest';
import { addXp,applyUpgrade,chooseUpgrades,createSeededRng,eligibleUpgrades,makeInitialRun,scoreFor,validateScore } from '../src/game/rules';
describe('game rules',()=>{
 it('carries excess XP across level thresholds',()=>{const r=addXp(makeInitialRun(),7);expect(r.state.level).toBe(2);expect(r.state.xp).toBe(2);expect(r.levels).toBe(1);});
 it('processes multiple level thresholds',()=>{const r=addXp(makeInitialRun(),16);expect(r.state.level).toBe(3);expect(r.state.xp).toBe(1);expect(r.levels).toBe(2);});
 it('never offers maxed upgrades',()=>{const levels={damage:5};expect(eligibleUpgrades(levels).some(x=>x.id==='damage')).toBe(false);});
 it('offers at most three distinct upgrades deterministically',()=>{const a=chooseUpgrades({},createSeededRng(42));const b=chooseUpgrades({},createSeededRng(42));expect(a.map(x=>x.id)).toEqual(b.map(x=>x.id));expect(new Set(a.map(x=>x.id)).size).toBe(a.length);});
 it('applies upgrades and healing',()=>{let s=applyUpgrade(makeInitialRun(),'damage');expect(s.stats.damage).toBe(30);s.stats.hp=50;s=applyUpgrade(s,'heal');expect(s.stats.hp).toBe(80);});
 it('calculates and validates scores',()=>{expect(scoreFor(3,12.9)).toBe(42);expect(validateScore({score:42,kills:3,duration:12})).toBe(true);expect(validateScore({score:43,kills:3,duration:12})).toBe(false);expect(validateScore({score:10,kills:1,duration:0})).toBe(false);});
});