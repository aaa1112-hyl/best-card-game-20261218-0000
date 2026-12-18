// Deterministic screenshot scenes (?shot=title|play|combat|win|loss).
// Each scene builds a real mid-match state through the same state module
// the game uses — same boards, hands, life totals and log — so a screenshot
// is an honest render of gameplay, just with the dice pinned down.

import { logLine, newMatch, summonCreature } from './state.js';

function place(game, who, cardId, { hp = null, exhausted = false, shield = null } = {}) {
  const creature = summonCreature(cardId, who);
  if (hp != null) creature.hp = hp;
  creature.exhausted = exhausted;
  creature.justPlayed = false;
  if (shield != null) creature.shieldUp = shield;
  game[who].board.push(creature);
  return creature;
}

// A rich turn-6 table: three creatures a side, full-ish hands, chipped
// life totals, energy to spend and a log that tells the story so far.
function midGame(seed) {
  const game = newMatch({ seed, difficulty: 'knight' });
  game.screen = 'play';
  game.turn = 6;
  game.active = 'you';
  Object.assign(game.you, { life: 22, energy: 5, maxEnergy: 6 });
  Object.assign(game.foe, { life: 18, energy: 0, maxEnergy: 6 });
  game.you.hand = ['phoenix-adept', 'ember-bolt', 'briar-stag', 'foresight', 'cinder-imp'];
  game.foe.hand = ['abyss-warden', 'void-moth', 'wild-growth', 'ash-hound'];
  game.you.deck = game.you.deck.slice(0, 14);
  game.foe.deck = game.foe.deck.slice(0, 15);
  game.you.discard = ['ash-hound', 'reef-sprite', 'tidal-mending'];
  game.foe.discard = ['thorn-sprout', 'cinder-imp'];

  place(game, 'foe', 'tide-knight', { hp: 2 });                    // Guard, mauled by the bear
  place(game, 'foe', 'mist-serpent', { shield: false });          // Aegis already popped (see log)
  place(game, 'foe', 'void-moth');                                // held back by your Guard
  place(game, 'you', 'mossback-bear', { hp: 2 });                 // took the knight's 2 back
  place(game, 'you', 'comet-rider');                              // ready to swing
  place(game, 'you', 'rune-golem', { hp: 5 });                    // Guard, imp-scarred

  // logLine unshifts and the renderer reverses, so call order here is
  // display order: oldest at the top, the turn banner last (newest).
  // Every line matches the board above: the imp died on the golem
  // (foe discard), the bear traded into the knight, and the bolt popped
  // the serpent's Aegis — which is why its shield ring is down.
  game.log = [];
  logLine(game, 'Morvain summons Mist Serpent (4/4).', 'foe');
  logLine(game, 'Lyra Dawnward summons Rune Golem (4/7).', 'you');
  logLine(game, 'Cinder Imp attacks Rune Golem.', 'foe');
  logLine(game, 'Cinder Imp is destroyed.', 'bad');
  logLine(game, 'Morvain casts Foresight.', 'foe');
  logLine(game, 'Mossback Bear attacks Tide Knight.', 'you');
  logLine(game, 'Lyra Dawnward casts Ember Bolt.', 'you');
  logLine(game, "Mist Serpent's Aegis absorbs the blow.");
  logLine(game, '— Your turn 6 —', 'turn');
  game.stats = { played: 5, spells: 2, damageDealt: 12, creaturesLost: 2 };
  return game;
}

export function shotScene(name, seed) {
  if (name === 'title') {
    const game = newMatch({ seed, difficulty: 'knight' });
    game.screen = 'title';
    return { game, ui: {} };
  }
  if (name === 'play') {
    const game = midGame(seed);
    // Pre-select the Phoenix Adept so the cover shows the selected state
    // and a playable hand at once.
    return { game, ui: { selectedHand: 0 } };
  }
  if (name === 'combat') {
    const game = midGame(seed + 7);
    game.turn = 7;
    game.you.life = 17;
    game.foe.life = 13;
    game.you.energy = 5;          // 7 max, Ember Bolt (2) already cast
    game.you.maxEnergy = 7;
    game.foe.maxEnergy = 7;
    game.you.hand = ['starfall', 'cinder-imp', 'tidal-mending', 'thorn-sprout'];
    const rider = game.you.board.find((c) => c.cardId === 'comet-rider');
    const knight = game.foe.board.find((c) => c.cardId === 'tide-knight');
    // Morvain's turn just ended: his creatures refreshed (your Guard
    // golem kept them off your hero) and he spent all 7 energy on
    // Foresight (1) + Abyss Warden (6), fresh on the board, Aegis up.
    for (const c of game.foe.board) c.exhausted = false;
    place(game, 'foe', 'abyss-warden', { exhausted: true });
    game.foe.hand = ['void-moth', 'wild-growth', 'ash-hound'];
    // Freeze an attack mid-swing: lunge + damage numbers on both sides.
    // The knight is still on the board (the blow has not resolved), so
    // the log stops at "attacks" and the hint narrates the crash rather
    // than asking for a target that was already chosen.
    game.fx = [
      { uid: knight.uid, text: '-6', kind: 'hurt' },
      { uid: rider.uid, text: '-2', kind: 'hurt' },
      { uid: 'foe-hero', text: '-3', kind: 'hurt' },
    ];
    game.log = [];
    logLine(game, "— Morvain's turn —", 'turn');
    logLine(game, 'Morvain casts Foresight.', 'foe');
    logLine(game, 'Morvain summons Abyss Warden (5/8).', 'foe');
    logLine(game, '— Your turn 7 —', 'turn');
    logLine(game, 'Lyra Dawnward casts Ember Bolt.', 'you');
    logLine(game, 'Comet Rider attacks Tide Knight.', 'you');
    return {
      game,
      ui: {
        selectedAttacker: rider.uid, lunging: rider.uid, shaking: knight.uid,
        message: 'Comet Rider slams into Tide Knight — the Guard must fall first!',
      },
    };
  }
  if (name === 'win' || name === 'loss') {
    // Two different matches, not one table with the life totals flipped:
    // the win ends on turn 11 behind a fresh dragon with cards to spare,
    // the loss on turn 12 with your board swept to a lone wounded bear.
    const game = midGame(seed + 13);
    game.screen = 'over';
    game.winner = name === 'win' ? 'you' : 'foe';
    game.log = [];
    if (name === 'win') {
      game.turn = 11;
      game.you.life = 14;
      game.foe.life = 0;
      game.you.energy = 2;
      game.you.maxEnergy = 10;
      game.you.hand = ['briar-stag', 'foresight'];
      place(game, 'you', 'starforge-dragon', { exhausted: true }); // just struck for lethal
      // The rider cleared the Guard knight first, so the dragon's path
      // to Morvain was legal; it took the knight's 2 back (3 -> 1 hp).
      game.foe.board = game.foe.board.filter((c) => c.cardId !== 'tide-knight');
      const rider = game.you.board.find((c) => c.cardId === 'comet-rider');
      rider.hp = 1;
      rider.exhausted = true;
      game.stats = { played: 8, spells: 4, damageDealt: 36, creaturesLost: 4 };
      logLine(game, '— Your turn 11 —', 'turn');
      logLine(game, 'Comet Rider attacks Tide Knight.', 'you');
      logLine(game, 'Tide Knight is destroyed.', 'bad');
      logLine(game, 'Lyra Dawnward summons Starforge Dragon (8/8).', 'you');
      logLine(game, 'Starforge Dragon strikes Morvain for 8.', 'you');
      logLine(game, 'Morvain falls. The Starforge is yours!', 'turn');
    } else {
      game.turn = 12;
      game.you.life = 0;
      game.foe.life = 9;
      game.you.energy = 0;
      game.you.maxEnergy = 10;
      game.you.hand = ['cinder-imp'];
      game.foe.hand = ['abyss-warden', 'wild-growth', 'ash-hound', 'ember-bolt', 'foresight'];
      game.you.board = game.you.board.filter((c) => c.cardId === 'mossback-bear');
      game.you.board[0].hp = 1;
      place(game, 'foe', 'eclipse-oracle', { exhausted: true });   // just struck for lethal
      game.stats = { played: 8, spells: 3, damageDealt: 24, creaturesLost: 7 };
      logLine(game, "— Morvain's turn —", 'turn');
      logLine(game, 'Morvain summons Eclipse Oracle (5/6).', 'foe');
      logLine(game, 'Eclipse Oracle strikes Lyra Dawnward for 5.', 'foe');
      logLine(game, 'Lyra falls. The dusk collects another star.', 'turn');
    }
    return { game, ui: {} };
  }
  return null;
}
