import { PLAYER_ID } from "./GameState.js";

const SIZE = 6;
const BOT = 1;
const USER = 2;
const sideOf = (id) => id === PLAYER_ID.BOT ? BOT : id === PLAYER_ID.USER ? USER : 0;

export function isSafetyRace(rules) {
  return Number(rules.maxStackSize) === 1 &&
    Number(rules.safetyZone) === 1 && Number(rules.materialOpponent) === 0;
}

// Squares each side can reach in one move on the current board. Own occupied
// squares are excluded. Horizontal moves use the wraparound and the lock.
function attackMap(cells, owner, horizontalAllowed) {
  const reach = new Uint8Array(36);
  for (const cell of cells) {
    const side = owner[cell.id];
    if (!side) continue;
    const {row, column, direction} = cell;
    for (let distance = 1; distance <= 2; distance++) {
      const targetRow = row + direction * distance;
      if (targetRow >= 0 && targetRow < SIZE) {
        const to = targetRow * SIZE + column;
        if (owner[to] !== side) reach[to] |= side;
      }
      if (horizontalAllowed[side]) {
        const left = row * SIZE + (column + SIZE - distance) % SIZE;
        const right = row * SIZE + (column + distance) % SIZE;
        if (owner[left] !== side) reach[left] |= side;
        if (owner[right] !== side) reach[right] |= side;
      }
    }
  }
  return reach;
}

function route(cell, side, enemy, sideToMove, owner, reach) {
  const home = side === BOT ? SIZE - 1 : 0;
  const target = cell.dot ? home : SIZE - 1 - home;
  const span = Math.abs(target - cell.row);
  const outboundReturn = cell.dot ? 0 : Math.ceil((SIZE - 1) / 2);
  const clearDistance = Math.ceil(span / 2);
  let estimate = clearDistance + outboundReturn;
  let open = 0;
  let safe = 0;
  let immediate = false;
  for (let distance = 1; distance <= Math.min(2, span); distance++) {
    const targetRow = cell.row + cell.direction * distance;
    const to = targetRow * SIZE + cell.column;
    if (owner[to] === side) continue;
    open++;
    // A tower reaching home is secured immediately and cannot be captured there.
    const finishes = cell.dot && targetRow === home;
    if (finishes || !(reach[to] & enemy)) {
      safe++;
      immediate ||= finishes;
    }
  }
  if (!open) estimate += 1.7;
  else if (!safe) estimate += 1.3;
  else if (!immediate && span % 2 === 0) {
    const strideTwo = (cell.row + cell.direction * 2) * SIZE + cell.column;
    if (owner[strideTwo] === side || (reach[strideTwo] & enemy)) estimate += 0.6;
  }

  const exposed = Boolean(reach[cell.id] & enemy);
  // Extra urgency for the side moving now, and discount runners that
  // the other side can take before they get another move.
  const risk = exposed && sideToMove !== side ? 0.65 : 1;
  const tempo = sideToMove === side ? 0 : 0.4;
  const value = (155 / (0.8 + estimate + tempo)) * risk;
  return {value, estimate, exposed, safeForwardMoves: safe};
}

export function safetyRaceFeatures(board, bot, user) {
  const owner = Uint8Array.from(board.cells, (cell) => sideOf(cell.svgLayout.at(-1)));
  const sideToMove = bot.turn ? BOT : USER;
  const reach = attackMap(board.cells, owner, [false, !bot.lastHorizontal, !user.lastHorizontal]);
  const result = [null, {count:0,best:null,backup:null,exposed:0}, {count:0,best:null,backup:null,exposed:0}];
  for (const cell of board.cells) {
    const side = owner[cell.id];
    if (!side) continue;
    const info = route(cell, side, BOT + USER - side, sideToMove, owner, reach);
    const group = result[side];
    group.count++;
    if (info.exposed && side !== sideToMove) group.exposed++;
    info.cell = cell.id;
    if (!group.best || info.value > group.best.value) {
      group.backup = group.best;
      group.best = info;
    } else if (!group.backup || info.value > group.backup.value) {
      group.backup = info;
    }
  }
  return {bot:result[BOT],user:result[USER]};
}

function scoreSide({count, best, backup, exposed}) {
  return (best?.value ?? 0) + 0.3 * (backup?.value ?? 0) +
    14 * Math.sqrt(count) + 4 * count - 2 * exposed;
}

// A finite positional estimate. Terminal wins continue to be checked by minimax.
export function evaluateSafetyRace(board, bot, user) {
  const features = safetyRaceFeatures(board, bot, user);
  return scoreSide(features.bot) - scoreSide(features.user);
}
