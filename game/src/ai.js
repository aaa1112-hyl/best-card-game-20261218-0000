// Morvain, the AI opponent. It plans one action at a time and returns it
// to main.js, which animates it through the same rules a human uses.
// Difficulty changes how carefully it values trades and lethal.

import { cardById } from './cards.js';
import { BOARD_SLOTS, canAfford, legalAttackTargets, other, sideOf } from './state.js';

const value = (c) => c.atk * 1.15 + c.hp + c.abilities.length * 0.8;

// Best spell play available right now, or null. Targets are creature uids
// or 'foe-hero' (from the caster's point of view, the enemy hero).
function planSpell(game, who, smart) {
  const side = sideOf(game, who);
  const enemy = sideOf(game, other(who));
  for (let i = 0; i < side.hand.length; i++) {
    const card = cardById(side.hand[i]);
    if (card.kind !== 'spell' || !canAfford(game, who, card.id)) continue;
    if (card.effect === 'damage') {
      // Lethal on the hero outranks any creature kill — check it first,
      // or the bolt gets spent on a bear while the hero sits at 3.
      if (enemy.life <= card.amount) return { type: 'play', handIndex: i, target: 'foe-hero' };
      const killable = enemy.board.filter((c) => !c.shieldUp && c.hp <= card.amount)
        .sort((a, b) => value(b) - value(a))[0];
      if (killable && (smart || game.rng() < 0.8)) return { type: 'play', handIndex: i, target: killable.uid };
      if (!smart && enemy.board.length === 0) return { type: 'play', handIndex: i, target: 'foe-hero' };
    }
    if (card.effect === 'sweep' && enemy.board.length >= 2) return { type: 'play', handIndex: i, target: null };
    if (card.effect === 'mend' && side.life <= side.maxLife - 5) return { type: 'play', handIndex: i, target: null };
    if (card.effect === 'buff' && side.board.length) {
      const best = [...side.board].sort((a, b) => value(b) - value(a))[0];
      return { type: 'play', handIndex: i, target: best.uid };
    }
    if (card.effect === 'draw' && side.hand.length <= 5) return { type: 'play', handIndex: i, target: null };
  }
  return null;
}

// Most expensive creature it can afford (keeps the curve honest), with a
// preference for Guard when behind on life.
function planSummon(game, who) {
  const side = sideOf(game, who);
  if (side.board.length >= BOARD_SLOTS) return null;
  const options = side.hand
    .map((id, i) => ({ card: cardById(id), i }))
    .filter(({ card }) => card.kind !== 'spell' && card.cost <= side.energy)
    .sort((a, b) => b.card.cost - a.card.cost);
  if (!options.length) return null;
  // Warlord walls up earlier than knight: Guard first while still ahead.
  const guardThreshold = game.difficulty === 'warlord' ? 18 : 12;
  if (side.life <= guardThreshold) {
    const guard = options.find(({ card }) => (card.abilities || []).includes('guard'));
    if (guard) return { type: 'play', handIndex: guard.i, target: null };
  }
  return { type: 'play', handIndex: options[0].i, target: null };
}

// One attack: take lethal, remove Guards, make favourable trades, else go
// for the hero. Squire difficulty sometimes swings at random instead.
function planAttack(game, who, smart) {
  const side = sideOf(game, who);
  const enemy = sideOf(game, other(who));
  const ready = side.board.filter((c) => !c.exhausted && c.atk > 0);
  if (!ready.length) return null;
  const targets = legalAttackTargets(game, who);
  const totalAtk = ready.reduce((sum, c) => sum + c.atk, 0);
  if (smart && targets.includes('hero') && totalAtk >= enemy.life) {
    return { type: 'attack', attacker: ready[0].uid, target: 'hero' };
  }
  for (const attacker of ready) {
    const creatureTargets = targets.filter((t) => t !== 'hero')
      .map((uid) => enemy.board.find((c) => c.uid === uid)).filter(Boolean);
    // A shielded defender is never a good trade: Aegis eats the blow
    // (and the venom with it — no damage lands), while the retaliation
    // still comes back in full. A venomous defender kills the attacker
    // outright, so only take that trade when clearly ahead on value.
    const goodTrade = creatureTargets
      .filter((d) => !d.shieldUp
        && (d.hp <= attacker.atk || attacker.abilities.includes('venom'))
        && value(d) >= value(attacker) - 1
        && !(d.abilities.includes('venom') && value(d) < value(attacker)))
      .sort((a, b) => value(b) - value(a))[0];
    if (goodTrade && (smart || game.rng() < 0.75)) {
      return { type: 'attack', attacker: attacker.uid, target: goodTrade.uid };
    }
    const mustClearGuard = creatureTargets.some((d) => d.abilities.includes('guard'));
    if (mustClearGuard) {
      const weakest = [...creatureTargets].sort((a, b) => a.hp - b.hp)[0];
      return { type: 'attack', attacker: attacker.uid, target: weakest.uid };
    }
    if (targets.includes('hero')) {
      if (!smart && creatureTargets.length && game.rng() < 0.35) {
        const any = creatureTargets[Math.floor(game.rng() * creatureTargets.length)];
        return { type: 'attack', attacker: attacker.uid, target: any.uid };
      }
      return { type: 'attack', attacker: attacker.uid, target: 'hero' };
    }
  }
  return null;
}

// Next single action for the AI, or { type:'done' } to pass the turn.
export function nextAiAction(game, who = 'foe') {
  const smart = game.difficulty !== 'squire';
  return planSpell(game, who, smart)
      || planSummon(game, who)
      || planAttack(game, who, smart)
      || { type: 'done' };
}
