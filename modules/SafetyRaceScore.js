import { PLAYER_ID } from "./GameState.js";

const SIZE = 6;
const BOT = 1;
const USER = 2;
const sideOf = (id) => id === PLAYER_ID.BOT ? BOT : id === PLAYER_ID.USER ? USER : 0;

const DEFAULT_RULES = { safetyZone: 1, materialOpponent: 0, maxStackSize: 1 };
const DEFAULT_WEIGHTS = {
  lead: 1, backup: 1, blocked: 1, unsafe: 1, exposed: 1,
  saved: 1, opponentRace: 1, race: 1, material: 1, opponentMaterial: 1, vault: 1
};
function weightsFrom(settings) {
  const race = settings?.safetyZoneProximity?.settings;
  const material = settings?.materialAdvantageConquered?.settings;
  const vault = settings?.materialAdvantageAccounted?.settings;
  const scale = (value, baseline) => value == null || !Number.isFinite(Number(value)) ? 1 : Math.max(0, Number(value)) / baseline;
  return {
    lead: scale(race?.weightRowDistance1, 10),
    backup: scale(race?.weightRowDistance2, 10),
    blocked: scale(race?.weightRowDistance3, 8),
    unsafe: scale(race?.weightRowDistance4, 7),
    exposed: scale(race?.weightRowDistance5, 7),
    saved: scale(race?.safetyZoneTotalDistance, 8),
    opponentRace: scale(race?.opponentWeight, 2),
    race: scale(race?.totalWeight, 10),
    material: scale(material?.totalWeight, 70),
    opponentMaterial: scale(material?.opponentWeight, 2),
    vault: scale(vault?.totalWeight, 40)
  };
}

// Squares each side can reach in one move on the current board. Own occupied
// squares are excluded. Horizontal moves use the wraparound and the lock.
function attackMap(cells, owner, horizontalAllowed, rules) {
  const reach = new Uint8Array(36);
  const vaultGain = [0, 0, 0];
  const countVault = Number(rules.materialOpponent) > 0;
  const cap = Number(rules.maxStackSize);
  function mark(from, to, side) {
    if (owner[to] === side) return;
    reach[to] |= side;
    if (!countVault || !owner[to]) return;
    // GameLogic.stackTowers shifts the bottom stones as each source
    // stone is placed. Only opposing stones removed by this overflow
    // advance the capturing player's vault, not every conquered tower.
    const target = cells[to].svgLayout;
    const overflow = Math.max(0, target.length + from.svgLayout.length - cap);
    let gain = 0;
    for (let i = 0; i < Math.min(target.length, overflow); i++) {
      if (sideOf(target[i]) !== side) gain++;
    }
    vaultGain[side] = Math.max(vaultGain[side], gain);
  }
  for (const cell of cells) {
    const side = owner[cell.id];
    if (!side) continue;
    const {row, column, direction} = cell;
    for (let distance = 1; distance <= 2; distance++) {
      const targetRow = row + direction * distance;
      if (targetRow >= 0 && targetRow < SIZE) {
        const to = targetRow * SIZE + column;
        mark(cell, to, side);
      }
      if (horizontalAllowed[side]) {
        const left = row * SIZE + (column + SIZE - distance) % SIZE;
        const right = row * SIZE + (column + distance) % SIZE;
        mark(cell, left, side);
        mark(cell, right, side);
      }
    }
  }
  return {reach, vaultGain};
}

function route(cell, side, enemy, sideToMove, owner, reach, weights) {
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
  if (!open) estimate += 1.7 * weights.blocked;
  else if (!safe) estimate += 1.3 * weights.unsafe;
  else if (!immediate && span % 2 === 0) {
    const strideTwo = (cell.row + cell.direction * 2) * SIZE + cell.column;
    if (owner[strideTwo] === side || (reach[strideTwo] & enemy)) estimate += 0.6 * weights.unsafe;
  }

  const exposed = Boolean(reach[cell.id] & enemy);
  // Extra urgency for the side moving now, and discount runners that
  // the other side can take before they get another move.
  const risk = exposed && sideToMove !== side ? Math.max(0.05, 1 - 0.35 * weights.exposed) : 1;
  const tempo = sideToMove === side ? 0 : 0.4;
  const value = (155 / (0.8 + estimate + tempo)) * risk;
  return {value, estimate, exposed, safeForwardMoves: safe};
}

export function safetyRaceFeatures(board, bot, user, rules = DEFAULT_RULES, weights = DEFAULT_WEIGHTS) {
  const owner = Uint8Array.from(board.cells, (cell) => sideOf(cell.svgLayout.at(-1)));
  const sideToMove = bot.turn ? BOT : USER;
  const {reach, vaultGain} = attackMap(board.cells, owner, [false, !bot.lastHorizontal, !user.lastHorizontal], rules);
  const group = () => ({count:0,best:null,backup:null,exposed:0,runners:[],ownBuried:0,enemyBuried:0,exposedBuried:0,vaultGain:0});
  const result = [null, group(), group()];
  result[BOT].vaultGain = vaultGain[BOT];
  result[USER].vaultGain = vaultGain[USER];
  for (const cell of board.cells) {
    const side = owner[cell.id];
    if (!side) continue;
    const info = route(cell, side, BOT + USER - side, sideToMove, owner, reach, weights);
    const group = result[side];
    group.count++;
    if (info.exposed && side !== sideToMove) {
      group.exposed++;
      group.exposedBuried += cell.svgLayout.length - 1;
    }
    for (let i = 0; i < cell.svgLayout.length - 1; i++) {
      if (sideOf(cell.svgLayout[i]) === side) group.ownBuried++;
      else group.enemyBuried++;
    }
    // A tower counts once toward the safety target, regardless of height.
    if (Number(rules.safetyZone) > 1) group.runners.push(info);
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

function raceScore(group, player, rules, weights) {
  const target = Number(rules.safetyZone);
  const remaining = Math.max(1, target - player.safetyTower);
  let primary;
  let backup;
  if (remaining === 1) {
    primary = group.best?.value ?? 0;
    backup = group.backup?.value ?? 0;
  } else {
    // All required runners matter; a missing tower contributes zero. A
    // faster single runner alone should not be enough for a multi-tower win.
    group.runners.sort((a,b) => b.value - a.value);
    primary = group.runners.slice(0, remaining).reduce((sum, info) => sum + info.value, 0) / remaining;
    backup = group.runners[remaining]?.value ?? 0;
  }
  const banked = target > 1 ? 180 * player.safetyTower / target * weights.saved : 0;
  return (primary * weights.lead + 0.3 * backup * weights.backup + banked) * weights.race;
}

function materialScore(group, weights) {
  // Controlling a tower is worth more than a buried stone. Holding enemy
  // stones limits enemy mobility, but is reversible on recapture.
  return (14 * Math.sqrt(group.count) + 4 * group.count +
    2 * group.ownBuried + 4 * group.enemyBuried -
    (2 * group.exposed + group.exposedBuried) * weights.exposed) * weights.material;
}

function vaultScore(group, player, rules, weights) {
  const target = Number(rules.materialOpponent);
  if (!target) return 0;
  const saved = player.vault.opponent;
  const remaining = Math.max(1, target - saved);
  const progress = 80 * (saved / target) ** 2;
  const threat = 22 * Math.min(group.vaultGain, remaining) / remaining * (player.turn ? 1 : 0.5);
  return (progress + threat) * weights.vault;
}

function scoreSide(group, player, rules, weights, preserveBaseline, opponent = false) {
  const raceFactor = opponent ? weights.opponentRace : 1;
  const materialFactor = opponent ? weights.opponentMaterial : 1;
  // Preserve arithmetic ordering of the original 1/0/1 formula exactly
  // with the default weights (important for equal-score move ordering).
  const race = raceScore(group, player, rules, weights);
  if (preserveBaseline) {
    return race + 14 * Math.sqrt(group.count) + 4 * group.count - 2 * group.exposed;
  }
  return raceFactor * race + materialFactor * materialScore(group, weights) + vaultScore(group, player, rules, weights);
}

// Prepare fixed rules/weights once per search, not at every leaf node.
export function createSafetyRaceEvaluator(settings) {
  const given = settings?.winningRules?.settings ?? DEFAULT_RULES;
  const rules = {
    safetyZone: Number(given.safetyZone),
    materialOpponent: Number(given.materialOpponent),
    maxStackSize: Number(given.maxStackSize)
  };
  const weights = settings ? weightsFrom(settings) : DEFAULT_WEIGHTS;
  const preserveBaseline = rules.safetyZone === 1 && rules.materialOpponent === 0 &&
    rules.maxStackSize === 1 && Object.values(weights).every(v=>v===1);
  return (board, bot, user) => {
    const features = safetyRaceFeatures(board, bot, user, rules, weights);
    return scoreSide(features.bot, bot, rules, weights, preserveBaseline) -
      scoreSide(features.user, user, rules, weights, preserveBaseline, true);
  };
}

// A finite positional estimate. Terminal wins continue to be checked by minimax.
export function evaluateSafetyRace(board, bot, user, settings) {
  return createSafetyRaceEvaluator(settings)(board, bot, user);
}
