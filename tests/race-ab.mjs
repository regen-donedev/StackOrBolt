import {findBestMove as legacy} from "../modules/Legacy.tmp.js";
import {findBestMove as revised} from "../modules/MinimaxAB.js";
import {checkWin,getAllPossibleMoves} from "../modules/GameLogic.js";
import {BoardState,GridCell,Player,PlayerState,PLAYER_ID} from "../modules/GameState.js";
import {Settings} from "../modules/ConfigState.js";
const {BOT,USER}=PLAYER_ID;
const flip=id=>id===BOT?USER:BOT;
let state=Number(process.env.SEED??7275);
const pairs=Number(process.env.PAIRS??12);
const rand=n=>((state=(Math.imul(state,1664525)+1013904223)>>>0)%n);
const cfg=new Settings(null).cloneInstance();
cfg.searchRules.settings.depth=Number(process.env.DEPTH??1);
Object.assign(cfg.winningRules.settings,{safetyZone:1,materialOpponent:0,maxStackSize:1});
function opening(){
 const cells=Array.from({length:36},(_,i)=>new GridCell(Math.floor(i/6),i%6,false,null,i<12?[USER]:i>=24?[BOT]:[],i<12?1:i>=24?-1:0));
 const board=new BoardState(cells,new PlayerState([new Player(BOT,true,false),new Player(USER,false,true)]));
 for(let n=0;n<6;n++){
  const moves=getAllPossibleMoves(board,active(board));
  board.applyMoveAndTurn(...moves[rand(moves.length)],1);
 } return board;
}
function active(board){return board.playerState.twoPlayer.find(p=>p.turn);}
function invert(board){
 const cells=Array.from({length:36},(_,i)=>{
 const other=board.cells[(5-Math.floor(i/6))*6+i%6];
 return new GridCell(Math.floor(i/6),i%6,false,null,other.svgLayout.map(flip),-other.direction,other.dot);
 });
 const players=board.playerState.twoPlayer.map(p=>new Player(flip(p.id),!p.isMaximizing,p.turn,p.lastHorizontal,p.safetyTower,p.vault,p.winner));
 return new BoardState(cells,new PlayerState(players));
}
const results={revised:0,legacy:0,unresolved:0};
for(let i=0;i<pairs;i++){
 const start=opening();
 for(const newSide of [BOT,USER]){
  const board=start.cloneInstance(); let winner;
  for(let n=0;n<120;n++){
   const player=active(board);
   const engine=player.id===newSide?revised:legacy;
   const available=getAllPossibleMoves(board,player);
   if(!available.length)break;
   const move=player.id===BOT?engine(board.cloneInstance(),cfg).map(c=>board.cells[c.id]):engine(invert(board),cfg).map(c=>board.cells[(5-c.row)*6+c.column]);
   if(!available.some(([a,b])=>a===move[0]&&b===move[1])) throw Error('illegal move');
   board.applyMoveAndTurn(...move,1);
   if(checkWin(board,player,cfg)){winner=player.id;break;}
  }
  results[winner?(winner===newSide?"revised":"legacy"):"unresolved"]++;
 }
}console.log(JSON.stringify({depth:cfg.searchRules.settings.depth,pairs,seed:process.env.SEED??7275,...results}));
