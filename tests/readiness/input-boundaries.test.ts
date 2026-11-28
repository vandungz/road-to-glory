import {beforeEach,expect,test,vi} from 'vitest';

const boundary=vi.hoisted(()=>({owner:vi.fn(),auth:vi.fn(),rate:vi.fn(),find:vi.fn()}));
vi.mock('@/lib/prisma',()=>({prisma:{careerPlayer:{findUnique:boundary.find}}}));
vi.mock('@/lib/auth/guards',()=>({requireGameOwnership:boundary.owner,requireAuthenticatedUser:boundary.auth}));
vi.mock('@/lib/rate-limit',()=>({checkRateLimit:boundary.rate}));
vi.mock('next/cache',()=>({revalidatePath:vi.fn()}));
vi.mock('next/navigation',()=>({redirect:vi.fn()}));

import {initCareerPlayerAction,saveCareerPlayer} from '@/actions/player.actions';
import {saveSeasonProgress,updateSeasonProgressAction} from '@/actions/season-progress.actions';
import {seasonProgressUpdateSchema,evolvePlayerStatsSchema} from '@/actions/season-action-contracts';
import {prepareQuickWheelAction} from '@/actions/quick-mode.actions';
import {createInitialState} from '@/features/quick-mode/lib/quick-initial-state';

beforeEach(()=>{
 vi.clearAllMocks();boundary.owner.mockRejectedValue(new Error('Unauthorized'));boundary.auth.mockRejectedValue(new Error('Unauthorized'));
});
for(const [name,action] of Object.entries({initCareerPlayerAction,saveCareerPlayer,saveSeasonProgress,updateSeasonProgressAction})){
 test(`${name}: authenticate before inspecting bulk input`,async()=>{
  let inspected=false;
  const payload={gameId:'00000000-0000-4000-8000-000000000001',playerId:'00000000-0000-4000-8000-000000000002',
   get statsTimeline(){inspected=true;throw new Error('Bulk data inspected before authentication');},
   get playersUpdate(){inspected=true;throw new Error('Bulk data inspected before authentication');}};
  await expect(action(payload)).rejects.toThrow('Unauthorized');
  expect(inspected).toBe(false);expect(boundary.rate).not.toHaveBeenCalled();expect(boundary.find).not.toHaveBeenCalled();
 });
 test(`${name}: exhausted quota stops before inspecting bulk input`,async()=>{
  boundary.owner.mockResolvedValue({id:'owner'});boundary.auth.mockResolvedValue({id:'owner'});boundary.rate.mockRejectedValueOnce(new Error('Limited'));
  let inspected=false;
  const payload={gameId:'00000000-0000-4000-8000-000000000001',playerId:'00000000-0000-4000-8000-000000000002',
   get statsTimeline(){inspected=true;throw new Error('Bulk data inspected before quota');},
   get playersUpdate(){inspected=true;throw new Error('Bulk data inspected before quota');}};
  await expect(action(payload)).rejects.toThrow('Limited');expect(inspected).toBe(false);
 });
}
const snapshot={playerId:'00000000-0000-4000-8000-000000000002',statsTimeline:[],clubStints:[],achievements:{},currentContinentalCup:'none',seasonHistory:{},currentAge:20,peakOvr:78,debutAge:18,careerLength:17,clubPrestige:3,matchRatingThisSeason:7};
const stat={age:20,ovr:78};
const stint={clubId:'club',clubName:'Fixture',leagueId:'league',leagueName:'Fixture League',startAge:18,endAge:20,yearsAtClub:2,ovrAtJoining:75,ovrAtLeaving:78};
test('valid legacy career snapshots retain room for 64 timeline and club entries',()=>{
 expect(seasonProgressUpdateSchema.safeParse({...snapshot,statsTimeline:Array(64).fill(stat),clubStints:Array(64).fill(stint)}).success).toBe(true);
});
test('season progress rejects oversized timeline collections',()=>{
 expect(seasonProgressUpdateSchema.safeParse({...snapshot,statsTimeline:Array(65).fill(stat)}).success).toBe(false);
});
test('season progress rejects oversized club collections',()=>{
 expect(seasonProgressUpdateSchema.safeParse({...snapshot,clubStints:Array(65).fill(stint)}).success).toBe(false);
});
test('stat evolution rejects more entries than the wheel preview contract allows',()=>{
 expect(evolvePlayerStatsSchema.safeParse({currentStats:{sho:78},position:'ST',evolutions:Array(15).fill({stat:'sho',delta:1})}).success).toBe(false);
});
test('patched Zod rejects oversized arrays before parsing any element',()=>{
 const entries=new Array(65);let inspected=false;
 Object.defineProperty(entries,0,{get(){inspected=true;throw new Error('Oversized element parsed');}});
 const result=seasonProgressUpdateSchema.safeParse({...snapshot,statsTimeline:entries});
 expect(result.success).toBe(false);expect(inspected).toBe(false);
});
test('anonymous Quick rejects a large malformed collection before quota or simulation',async()=>{
 const clubs=new Array(100_000);let inspected=false;
 Object.defineProperty(clubs,0,{get(){inspected=true;throw new Error('Oversized element parsed');}});
 await expect(prepareQuickWheelAction({...createInitialState(),clubs})).rejects.toThrow('Too big');
 expect(inspected).toBe(false);expect(boundary.rate).not.toHaveBeenCalled();
});
