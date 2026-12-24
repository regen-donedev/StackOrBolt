import assert from "node:assert/strict";
import { findBestMove } from "../modules/MinimaxAB.js";
import { evaluateSafetyRace, safetyRaceFeatures } from "../modules/SafetyRaceScore.js";
import { Settings } from "../modules/ConfigState.js";
import { BoardState, GridCell, Player, PlayerState, PLAYER_ID } from "../modules/GameState.js";
const { BOT,USER } = PLAYER_ID;
function position(pieces, turn=BOT) {
  const cells=Array.from({length:36},(_,i)=>new GridCell(Math.floor(i/6),i%6));
  for (const [i,p,returning=false] of pieces) {
    cells[i].svgLayout=[p];
    cells[i].dot=returning;
    cells[i].direction=(p===BOT?-1:1)*(returning?-1:1);
  }
  return new BoardState(cells,new PlayerState([new Player(BOT,true,turn===BOT),new Player(USER,false,turn===USER)]));
}
const score=board=>evaluateSafetyRace(board,...board.playerState.twoPlayer);
const features=board=>safetyRaceFeatures(board,...board.playerState.twoPlayer);
assert.equal(score(position([[6,BOT],[24,USER]],BOT)), -score(position([[6,BOT],[24,USER]],USER)));
assert.ok(score(position([[14,BOT],[0,USER]]))>score(position([[26,BOT],[0,USER]])));
const clear=position([[19,BOT,true],[0,USER]]);
const exposed=position([[19,BOT,true],[23,USER]],USER);
assert.equal(features(exposed).bot.best.exposed,true,"horizontal capture wraps over the edge");
exposed.playerState.twoPlayer[1].lastHorizontal=true;
assert.equal(features(exposed).bot.best.exposed,false,"a second horizontal move is disallowed");
assert.ok(features(clear).bot.best.safeForwardMoves>=1);
const obstructed=position([[19,BOT,true],[25,BOT],[31,BOT],[0,USER]]);
assert.ok(features(obstructed).bot.best.estimate>features(clear).bot.best.estimate);
const cfg=new Settings(null).cloneInstance();
assert.deepEqual(cfg.winningRules.settings,{safetyZone:1,materialOpponent:0,maxStackSize:1});
assert.equal(evaluateSafetyRace(clear,...clear.playerState.twoPlayer,cfg),score(clear),"default sliders preserve the original score");
const test=position([[25,BOT,true],[30,USER],[6,USER]]);
cfg.searchRules.settings.depth=1;
assert.deepEqual(findBestMove(test,cfg).map(c=>c.id),[25,31],"a legal immediate safety-zone win still outranks heuristic values");
console.log("PASS: score symmetry, outward progress, wraparound threat, lock, blockers, default score and exact win.");
const replay44=position([[15,USER],[19,BOT],[25,USER],[30,USER,true],[33,BOT]]);
cfg.searchRules.settings.depth=5;
assert.deepEqual(findBestMove(replay44,cfg).map(c=>c.id),[33,27],"choose the longer defense in the recorded endgame");
console.log("PASS: move 44 from the recorded match at a search depth of five.");
