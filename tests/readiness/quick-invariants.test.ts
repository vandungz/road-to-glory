import { describe, expect, test } from 'vitest';
import { createInitialState } from '@/features/quick-mode/lib/quick-initial-state';
import { getQuickModeOptions } from '@/features/quick-mode/lib/quick-mode-options';
import { spinQuickMode, getQuickView, getQuickWheel } from '@/features/quick-mode/services/quick-simulation.service';
import { quickStateSchema } from '@/features/quick-mode/contracts/quick-input';

const { leagues, clubs } = getQuickModeOptions();
describe('Quick career invariants and volume', () => {
  for (const position of ['ST', 'CM', 'GK'] as const) {
    test.each(Array.from({length:100},(_,i)=>i))(`${position}: career seed %i preserves bounded immutable state`, sample => {
        let seed=sample+1;
        const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
        let state=createInitialState(); state.player={...state.player,name:'Readiness Fixture',position};
        for(let turn=0;state.phase!=='complete';turn++) {
          expect(turn).toBeLessThan(350);
          const before=JSON.stringify(state);
          const result=spinQuickMode(state,leagues,clubs,random);
          expect(JSON.stringify(state)).toBe(before);
          state=quickStateSchema.parse(result.view.state);
          expect(Object.values(result.view.stats).every(v=>v>=1&&v<=10)).toBe(true);
        }
        expect(state.clubs.reduce((s,c)=>s+c.seasons,0)).toBe(state.player.careerLength);
        expect(state.finale.appearances).toBeGreaterThan(0);
        expect(state.finale.cleanSheets).toBeLessThanOrEqual(state.finale.appearances!);
    });
  }
  test('malformed or oversized saves never enter simulation', () => {
    const state=createInitialState();
    for(const patch of [{version:4},{phase:'admin'},{clubs:Array(100).fill({})},{player:{...state.player,stats:{sho:Infinity}}}]) {
      expect(quickStateSchema.safeParse({...state,...patch}).success).toBe(false);
    }
  });
  test('goalkeeper award counts fit eligible awards and an exhausted legacy save completes', () => {
    const state=createInitialState();
    state.phase='finale'; state.finaleStep=4; state.player.position='GK';
    state.finale={...state.finale,appearances:400,cleanSheets:100,goals:0,assists:0};
    const wheel=getQuickWheel(state,leagues,clubs)!;
    expect(wheel.items.every(item=>Number(item.value)<=4)).toBe(true);
    state.finaleStep=5; state.finale.otherAwardCount=5;
    state.finale.otherAwardTypes=['Best XI','Player of the Year','Young Player of the Year','Goalkeeper of the Year'];
    const view=getQuickView(state,leagues,clubs);
    expect(view.state.phase).toBe('complete'); expect(view.state.finale.otherAwardCount).toBe(4);
    expect(view.activeWheel).toBeNull(); expect(state.phase).toBe('finale');
  });
});
