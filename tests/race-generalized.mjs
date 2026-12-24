import assert from "node:assert/strict";
import { findBestMove } from "../modules/MinimaxAB.js";
import { evaluateSafetyRace, safetyRaceFeatures } from "../modules/SafetyRaceScore.js";
import { Settings } from "../modules/ConfigState.js";
import { BoardState, GridCell, Player, PlayerState, PLAYER_ID } from "../modules/GameState.js";
import { checkWin, getAllPossibleMoves } from "../modules/GameLogic.js";

const {BOT, USER} = PLAYER_ID;
const flip = id => id === BOT ? USER : BOT;
const cfg = (safetyZone=1,materialOpponent=0,maxStackSize=1) => {
  const c = new Settings(null).cloneInstance();
  Object.assign(c.winningRules.settings,{safetyZone,materialOpponent,maxStackSize});
  c.searchRules.settings.depth=1;
  return c;
};
function position(pieces, turn=BOT) {
  const cells=Array.from({length:36},(_,i)=>new GridCell(Math.floor(i/6),i%6));
  for (const [i,layout,returning=false] of pieces) {
    const stack=Array.isArray(layout)?layout:[layout];
    cells[i].svgLayout=stack;
    cells[i].dot=returning;
    cells[i].direction=(stack.at(-1)===BOT?-1:1)*(returning?-1:1);
  }
  return new BoardState(cells,new PlayerState([new Player(BOT,true,turn===BOT),new Player(USER,false,turn===USER)]));
}
const score=(board,settings)=>evaluateSafetyRace(board,...board.playerState.twoPlayer,settings);
const features=(board,settings)=>safetyRaceFeatures(board,...board.playerState.twoPlayer,settings.winningRules.settings);
function mirror(board) {
  const result=position(board.cells.filter(c=>c.svgLayout.length).map(c=>[(5-c.row)*6+c.column,c.svgLayout.map(flip),c.dot]),board.playerState.twoPlayer[0].turn?USER:BOT);
  for (const p of result.playerState.twoPlayer) {
    const other=board.playerState.twoPlayer.find(q=>q.id!==p.id);
    p.lastHorizontal=other.lastHorizontal; p.safetyTower=other.safetyTower; p.vault=other.vault;
  }
  return result;
}
const mixed=position([[19,[USER,BOT],true],[13,[USER,BOT,USER]],[9,USER],[6,BOT]]);
const f=features(mixed,cfg(2,3,3));
assert.equal(f.bot.count,2); assert.equal(f.user.count,2);
assert.equal(f.bot.enemyBuried,1); assert.equal(f.user.enemyBuried,1); assert.equal(f.user.ownBuried,1);

// Overflow accounting: a bottom friendly stone is self, only opposite color
// can advance the capturing vault. A capture without overflow adds no stones.
const noOverflow=position([[13,BOT],[7,USER],[0,USER]]);
assert.equal(features(noOverflow,cfg(1,2,3)).bot.vaultGain,0);
const selfOverflow=position([[13,[USER,BOT]],[7,[BOT,USER]],[0,USER]]);
assert.equal(features(selfOverflow,cfg(1,2,3)).bot.vaultGain,0);
const overflow=position([[13,[USER,BOT]],[7,[USER,USER]],[0,USER]]);
assert.equal(features(overflow,cfg(1,2,3)).bot.vaultGain,1);
overflow.applyMoveAndTurn(overflow.cells[13],overflow.cells[7],3);
assert.equal(overflow.playerState.twoPlayer[0].vault.opponent,1);
assert.deepEqual(overflow.cells[7].svgLayout,[USER,USER,BOT]);

// A disabled vault never counts removed stones. Capture/stack topology
// remains identical with the win rule enabled or disabled, for both colors.
for (const mover of [BOT, USER]) {
  const other = flip(mover);
  for (const cap of [1, 2, 3]) {
    const source = mover === BOT ? 13 : 7;
    const target = mover === BOT ? 7 : 13;
    const pieces = [[source, mover], [target, Array(cap).fill(other)], [26, other]];
    const disabled = position(pieces, mover);
    const enabled = position(structuredClone(pieces), mover);
    disabled.applyMoveAndTurn(disabled.cells[source], disabled.cells[target], cap, false);
    enabled.applyMoveAndTurn(enabled.cells[source], enabled.cells[target], cap, true);
    const p0 = disabled.playerState.twoPlayer.find(p=>p.id===mover);
    const p1 = enabled.playerState.twoPlayer.find(p=>p.id===mover);
    assert.deepEqual(p0.vault,{self:0,opponent:0});
    assert.equal(p1.vault.opponent,1);
    assert.deepEqual(disabled.cells[target].svgLayout,enabled.cells[target].svgLayout);
    assert.equal(disabled.cells[target].svgLayout.at(-1),mover);
    assert.equal(checkWin(disabled,p0,cfg(1,0,cap)),false);
    assert.equal(checkWin(enabled,p1,cfg(1,1,cap)),true);
  }
}

// A safety arrival always banks one tower, not its height.
const home=position([[25,[USER,USER,BOT],true],[24,BOT],[12,USER],[0,USER]]);
const before=score(home,cfg(2,3,3));
home.applyMoveAndTurn(home.cells[25],home.cells[31],3);
assert.equal(home.playerState.twoPlayer[0].safetyTower,1);
assert.deepEqual(home.cells[31].svgLayout,[]);
assert.ok(Number.isFinite(score(home,cfg(2,3,3))));
assert.ok(score(home,cfg(2,3,3))>before);

// Exact terminal win for both rule routes: safety threshold 2 and overflow target 2.
const victory=position([[25,[USER,BOT],true],[12,USER],[0,USER]]);
victory.playerState.twoPlayer[0].safetyTower=1;
assert.deepEqual(findBestMove(victory,cfg(2,3,3)).map(c=>c.id),[25,31]);
const vaultVictory=position([[13,[USER,BOT]],[7,[USER,USER]],[18,USER]]);
vaultVictory.playerState.twoPlayer[0].vault={opponent:1,self:0};
assert.deepEqual(findBestMove(vaultVictory,cfg(3,2,3)).map(c=>c.id),[13,7]);

// Vault counters are irrelevant if disabled. With target enabled, progress matters.
const v=position([[19,BOT],[13,USER],[6,BOT],[24,USER]]);
const zero=score(v,cfg(2,0,3)), enabled=score(v,cfg(2,3,3));
v.playerState.twoPlayer[0].vault={opponent:2,self:0};
assert.equal(score(v,cfg(2,0,3)),zero);
assert.ok(score(v,cfg(2,3,3))>enabled);

// More than one runner required: improving the second runner increases
// the evaluation even when the best runner stays the same.
const multiA=position([[25,BOT,true],[7,BOT],[24,USER],[23,USER]]);
const multiB=position([[25,BOT,true],[19,BOT,true],[24,USER],[23,USER]]);
assert.ok(score(multiB,cfg(2,0,1))>score(multiA,cfg(2,0,1)));

// Every rule setting has a finite score and reflection/color symmetry.
for (let s=1;s<=6;s++) for(let m=0;m<=6;m++) for(let cap=1;cap<=3;cap++) {
  const match=position([[19,cap>1?[USER,BOT]:BOT,true],[7,BOT],[16,USER],[24,USER]],USER);
  match.playerState.twoPlayer[1].lastHorizontal=true;
  const settings=cfg(s,m,cap);
  const a=score(match,settings), b=score(mirror(match),settings);
  assert.ok(Number.isFinite(a)); assert.ok(Math.abs(a+b)<1e-10);
}

// Verify all knobs actually change the heuristic on appropriate states.
const tuning=position([[25,BOT],[19,BOT,true],[31,BOT],[7,[USER,BOT]],[13,USER],[23,USER],[0,USER]],USER);
tuning.playerState.twoPlayer[0].safetyTower=1;
tuning.playerState.twoPlayer[0].vault={opponent:1,self:0};
const settings=cfg(3,3,3);
const alternatives=[tuning, mixed, multiA, multiB, v, noOverflow, selfOverflow, home];
const baseline=alternatives.map(b=>score(b,settings));
for (const [group,keys] of [
  ["safetyZoneProximity",["weightRowDistance1","weightRowDistance2","weightRowDistance3","weightRowDistance4","weightRowDistance5","safetyZoneTotalDistance","opponentWeight","totalWeight"]],
  ["materialAdvantageConquered",["opponentWeight","totalWeight"]],
  ["materialAdvantageAccounted",["totalWeight"]]
]) for (const key of keys) {
  const changed=structuredClone(settings); changed[group].settings[key]=0;
  assert.ok(alternatives.some((b,i)=>score(b,changed)!==baseline[i]),`inactive slider: ${group}.${key}`);
}

// Full legal game-loop exercise with stacked opening and different win routes.
let seed=20261223;
const next=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n);
function opening() {
  return position(Array.from({length:24},(_,i)=>i<12?[i,USER]:[i+12,BOT]),USER);
}
let decisions=0, endings=0;
for(const settings of [cfg(1,2,2),cfg(2,4,3),cfg(3,0,3),cfg(6,6,1),cfg(6,6,3)]) {
  settings.searchRules.settings.depth=1;
  for(let game=0;game<2;game++) {
    const board=opening();
    for(let n=0;n<100;n++) {
      const current=board.playerState.twoPlayer.find(p=>p.turn);
      const legal=getAllPossibleMoves(board,current);
      if(!legal.length) break; // blocked-turn behavior is unchanged by this evaluator
      let move;
      if(current.id===BOT) {
        move=findBestMove(board.cloneInstance(),settings).map(c=>board.cells[c.id]);
        assert.ok(legal.some(([a,b])=>a===move[0]&&b===move[1]));
        decisions++;
      } else move=legal[next(legal.length)];
      board.applyMoveAndTurn(...move,settings.winningRules.settings.maxStackSize,
        settings.winningRules.settings.materialOpponent > 0);
      assert.ok(board.cells.every(c=>c.svgLayout.length<=settings.winningRules.settings.maxStackSize));
      if(checkWin(board,current,settings)) {endings++;break;}
      assert.ok(Number.isFinite(score(board,settings)));
    }
  }
}
assert.ok(decisions>25);
console.log(`PASS: all 126 configurations finite and symmetric, all 11 sliders active, stack overflow and safety/vault win semantics, ${decisions} legal AI decisions across 10 variant games, ${endings} terminal endings.`);
