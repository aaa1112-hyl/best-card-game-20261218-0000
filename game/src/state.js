// Rules engine for Starforge Duels: seeded RNG, match state, and every
// legal transition (play, cast, attack, end turn). Rendering and input
// live elsewhere; this module never touches the DOM, so the AI and the
// screenshot scenes drive exactly the same rules as a human player.

import { buildDeckList, cardById } from './cards.js';

export const BOARD_SLOTS = 5;
export const MAX_ENERGY = 10;
export const HAND_LIMIT = 9;

// Small deterministic PRNG (mulberry32) so ?seed= replays a match exactly.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let uidCounter = 1;
const nextUid = () => `u${uidCounter++}`;

// A live creature on the board (a card instance plus combat state).
export function summonCreature(cardId, owner) {
  const card = cardById(cardId);
  return {
    uid: nextUid(), cardId, owner,
    atk: card.atk, hp: card.hp, maxHp: card.hp,
    abilities: [...(card.abilities || [])],
    shieldUp: (card.abilities || []).includes('aegis'),
    exhausted: !(card.abilities || []).includes('rush'), // summoning sickness
    justPlayed: true,
  };
}

function makeSide(name, title, life, rng) {
  const ids = buildDeckList();
  for (let i = ids.length - 1; i > 0; i--) {           // Fisher-Yates shuffle
    const j = Math.floor(rng() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return {
    name, title, life, maxLife: life,
    deck: ids.slice(0, 26), hand: [], board: [], discard: [],
    energy: 0, maxEnergy: 0, fatigue: 0,
  };
}

export const DIFFICULTIES = {
  squire:  { label: 'Squire',  foeLife: 26, foeBonusEnergy: 0, blurb: 'A friendly first duel. Morvain plays loosely.' },
  knight:  { label: 'Knight',  foeLife: 30, foeBonusEnergy: 0, blurb: 'A fair fight. Morvain trades and guards well.' },
  warlord: { label: 'Warlord', foeLife: 34, foeBonusEnergy: 1, blurb: 'Morvain starts ahead and hunts for lethal.' },
};

export function newMatch({ seed = 1, difficulty = 'knight' } = {}) {
  const rng = makeRng(seed);
  const diff = DIFFICULTIES[difficulty] || DIFFICULTIES.knight;
  const game = {
    rng, seed, difficulty,
    screen: 'title',            // title | play | over
    turn: 0, active: 'you',     // whose turn it is
    winner: null,
    you: makeSide('Lyra Dawnward', 'Warden of the Starforge', 30, rng),
    foe: makeSide('Morvain', 'The Dusk Collector', diff.foeLife, rng),
    log: [],
    stats: { played: 0, spells: 0, damageDealt: 0, creaturesLost: 0 },
    fx: [],                     // transient animation markers for render.js
  };
  game.foe.maxEnergy = diff.foeBonusEnergy;
  for (let i = 0; i < 4; i++) drawCard(game, 'you');
  for (let i = 0; i < 4; i++) drawCard(game, 'foe');
  return game;
}

export const sideOf = (game, who) => game[who];
export const other = (who) => (who === 'you' ? 'foe' : 'you');

export function logLine(game, text, tone = '') {
  game.log.unshift({ text, tone });
  game.log = game.log.slice(0, 9);
}

export function drawCard(game, who) {
  const side = sideOf(game, who);
  if (side.deck.length === 0) {                        // fatigue: empty deck bites
    side.fatigue += 1;
    hurtHero(game, who, side.fatigue, 'fatigue');
    logLine(game, `${side.name} is out of cards and takes ${side.fatigue} fatigue.`, 'bad');
    return null;
  }
  const id = side.deck.pop();
  if (side.hand.length >= HAND_LIMIT) {
    side.discard.push(id);
    logLine(game, `${side.name}'s hand is full — a card burns away.`, 'bad');
    return null;
  }
  side.hand.push(id);
  return id;
}

export function startTurn(game, who) {
  const side = sideOf(game, who);
  game.active = who;
  if (who === 'you') game.turn += 1;
  side.maxEnergy = Math.min(MAX_ENERGY, side.maxEnergy + 1);
  side.energy = side.maxEnergy;
  for (const c of side.board) { c.exhausted = false; c.justPlayed = false; }
  drawCard(game, who);
  logLine(game, who === 'you' ? `— Your turn ${game.turn} —` : `— Morvain's turn —`, 'turn');
}

export const canAfford = (game, who, cardId) => cardById(cardId).cost <= sideOf(game, who).energy;

export function legalAttackTargets(game, attackerWho) {
  const foeSide = sideOf(game, other(attackerWho));
  const guards = foeSide.board.filter((c) => c.abilities.includes('guard'));
  const creatures = (guards.length ? guards : foeSide.board).map((c) => c.uid);
  return guards.length ? creatures : [...creatures, 'hero'];
}

// Returns an error string, or null after successfully playing the card.
// `targetUid` is a creature uid, 'own-hero'/'foe-hero' for spells, or null for untargeted.
export function playCard(game, who, handIndex, targetUid = null) {
  const side = sideOf(game, who);
  const cardId = side.hand[handIndex];
  if (!cardId) return 'No such card.';
  const card = cardById(cardId);
  if (card.cost > side.energy) return 'Not enough energy.';
  if (card.kind !== 'spell' && side.board.length >= BOARD_SLOTS) return 'Your board is full.';
  if (card.kind === 'spell' && card.target !== 'none' && !targetUid) return 'Choose a target.';

  side.hand.splice(handIndex, 1);
  side.energy -= card.cost;
  if (who === 'you') game.stats[card.kind === 'spell' ? 'spells' : 'played'] += 1;

  if (card.kind !== 'spell') {
    const creature = summonCreature(cardId, who);
    side.board.push(creature);
    logLine(game, `${side.name} summons ${card.name} (${card.atk}/${card.hp}).`, who);
    return { creature };
  }
  side.discard.push(cardId);
  logLine(game, `${side.name} casts ${card.name}.`, who);
  resolveSpell(game, who, card, targetUid);
  return { spell: card };
}

function findCreature(game, uid) {
  for (const who of ['you', 'foe']) {
    const found = sideOf(game, who).board.find((c) => c.uid === uid);
    if (found) return { creature: found, owner: who };
  }
  return null;
}

function resolveSpell(game, who, card, targetUid) {
  const side = sideOf(game, who);
  if (card.effect === 'damage') {
    if (targetUid === 'own-hero' || targetUid === 'foe-hero') {
      const victim = targetUid === 'own-hero' ? who : other(who);
      hurtHero(game, victim, card.amount, card.name);
      if (who === 'you' && victim === 'foe') game.stats.damageDealt += card.amount;
    } else {
      const hit = findCreature(game, targetUid);
      if (hit) damageCreature(game, hit.creature, card.amount, null);
    }
  } else if (card.effect === 'mend') {
    side.life = Math.min(side.maxLife, side.life + card.amount);
    game.fx.push({ uid: `${who}-hero`, text: `+${card.amount}`, kind: 'heal' });
    drawCard(game, who);
  } else if (card.effect === 'buff') {
    const hit = findCreature(game, targetUid);
    if (hit) {
      hit.creature.atk += card.amount;
      hit.creature.hp += card.amount;
      hit.creature.maxHp += card.amount;
      game.fx.push({ uid: hit.creature.uid, text: `+${card.amount}/+${card.amount}`, kind: 'heal' });
    }
  } else if (card.effect === 'sweep') {
    for (const c of [...sideOf(game, other(who)).board]) damageCreature(game, c, card.amount, null);
  } else if (card.effect === 'draw') {
    for (let i = 0; i < card.amount; i++) drawCard(game, who);
  }
  sweepDead(game);
  checkWinner(game);
}

// Damage with Aegis / Venom / Drain bookkeeping. `source` is a creature or null.
export function damageCreature(game, creature, amount, source) {
  if (amount <= 0) return;
  if (creature.shieldUp) {
    creature.shieldUp = false;
    game.fx.push({ uid: creature.uid, text: 'AEGIS', kind: 'shield' });
    logLine(game, `${cardById(creature.cardId).name}'s Aegis absorbs the blow.`);
    return;
  }
  creature.hp -= amount;
  game.fx.push({ uid: creature.uid, text: `-${amount}`, kind: 'hurt' });
  if (source && source.abilities.includes('venom') && creature.hp > 0) {
    creature.hp = 0;
    logLine(game, `Venom fells ${cardById(creature.cardId).name}.`, 'bad');
  }
  if (source && source.abilities.includes('drain')) healHero(game, source.owner, amount);
}

export function hurtHero(game, who, amount, _why) {
  const side = sideOf(game, who);
  side.life -= amount;
  game.fx.push({ uid: `${who}-hero`, text: `-${amount}`, kind: 'hurt' });
}

export function healHero(game, who, amount) {
  const side = sideOf(game, who);
  const healed = Math.min(amount, side.maxLife - side.life);
  if (healed > 0) {
    side.life += healed;
    game.fx.push({ uid: `${who}-hero`, text: `+${healed}`, kind: 'heal' });
  }
}

export function sweepDead(game) {
  for (const who of ['you', 'foe']) {
    const side = sideOf(game, who);
    for (const c of side.board.filter((x) => x.hp <= 0)) {
      logLine(game, `${cardById(c.cardId).name} is destroyed.`, 'bad');
      side.discard.push(c.cardId);
      game.fx.push({ uid: c.uid, text: '✦', kind: 'death' });
      if (who === 'you') game.stats.creaturesLost += 1;
    }
    side.board = side.board.filter((x) => x.hp > 0);
  }
}

export function checkWinner(game) {
  if (game.you.life <= 0 || game.foe.life <= 0) {
    game.winner = game.foe.life <= 0 && game.you.life > 0 ? 'you' : 'foe';
    game.screen = 'over';
    logLine(game, game.winner === 'you' ? 'Morvain falls. The Starforge is yours!' : 'Lyra falls. The dusk collects another star.', 'turn');
  }
  return game.winner;
}

// One attack: attacker creature vs a creature uid or 'hero' (the enemy hero).
export function attack(game, who, attackerUid, targetUid) {
  const side = sideOf(game, who);
  const attacker = side.board.find((c) => c.uid === attackerUid);
  if (!attacker || attacker.exhausted) return 'That creature cannot attack.';
  if (!legalAttackTargets(game, who).includes(targetUid)) return 'A Guard creature blocks that attack.';
  attacker.exhausted = true;
  const atkName = cardById(attacker.cardId).name;
  if (targetUid === 'hero') {
    hurtHero(game, other(who), attacker.atk, atkName);
    if (attacker.abilities.includes('drain')) healHero(game, who, attacker.atk);
    if (who === 'you') game.stats.damageDealt += attacker.atk;
    logLine(game, `${atkName} strikes ${sideOf(game, other(who)).name} for ${attacker.atk}.`, who);
  } else {
    const defender = sideOf(game, other(who)).board.find((c) => c.uid === targetUid);
    if (!defender) return 'Target is gone.';
    logLine(game, `${atkName} attacks ${cardById(defender.cardId).name}.`, who);
    damageCreature(game, defender, attacker.atk, attacker);
    damageCreature(game, attacker, defender.atk, defender);
    if (who === 'you') game.stats.damageDealt += attacker.atk;
  }
  sweepDead(game);
  checkWinner(game);
  return null;
}
