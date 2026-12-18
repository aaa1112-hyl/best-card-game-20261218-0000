// Starforge Duels — entry point and controller. Owns the match + UI
// selection state, translates clicks/keys into rules calls (state.js),
// animates attacks, and runs Morvain's turn one visible step at a time.

import { cardById } from './cards.js';
import { attack, checkWinner, newMatch, playCard, startTurn } from './state.js';
import { nextAiAction } from './ai.js';
import { currentTargets, render } from './render.js';
import { attachKeyboard } from './input.js';
import { shotScene } from './shots.js';
import { sfx, toggleMute } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let game;
let ui;
let busy = false; // true while an animation / AI step is resolving
// Bumped whenever the match object is replaced (new duel / title /
// difficulty). Async loops capture it and bail out if it moved, so a
// "New duel" clicked mid-AI-turn cannot corrupt the fresh game.
let generation = 0;
let duelsStarted = 0;

function freshUi(difficulty = 'knight') {
  return {
    difficulty, selectedHand: null, selectedAttacker: null,
    targets: [], targetCursor: 0, message: '', banner: '',
    lunging: null, shaking: null,
  };
}

function draw() {
  ui.targets = currentTargets(game, ui);
  render(game, ui, { onAction });
}

function say(message) { ui.message = message; draw(); }

async function showBanner(text, ms = 850) {
  const gen = generation;
  ui.banner = text; draw();
  await wait(ms);
  if (gen !== generation) return; // don't clear a newer match's banner
  ui.banner = ''; draw();
}

// Floating damage/heal numbers live ~1s, then the fx list is cleared.
function scheduleFxClear() {
  const gen = generation;
  setTimeout(() => {
    if (gen !== generation) return; // a newer match owns the table now
    game.fx = []; ui.shaking = null; ui.lunging = null; draw();
  }, 1050);
}

function clearSelection() {
  ui.selectedHand = null;
  ui.selectedAttacker = null;
  ui.targetCursor = 0;
  ui.message = '';
}

function afterAction() {
  clearSelection();
  scheduleFxClear();
  if (checkWinner(game)) {
    draw();
    setTimeout(() => (game.winner === 'you' ? sfx.win() : sfx.lose()), 250);
    return true;
  }
  draw();
  return false;
}

// ---- player verbs -----------------------------------------------------

function tryPlayHand(index, target = null) {
  const card = cardById(game.you.hand[index]);
  if (!card) return;
  if (card.kind === 'spell' && card.target !== 'none' && !target) {
    ui.selectedHand = index; ui.selectedAttacker = null;
    sfx.select(); draw();
    if (!ui.targets.length) {
      // No legal target (e.g. Wild Growth, empty board): drop the
      // selection instead of leaving Enter to loop on this message.
      clearSelection();
      say(`${card.name} has no valid target right now.`);
    }
    return;
  }
  const result = playCard(game, 'you', index, target);
  if (typeof result === 'string') { sfx.error(); say(result); return; }
  if (card.kind === 'spell') sfx.spell(); else sfx.play();
  afterAction();
}

async function tryAttack(attackerUid, targetUid) {
  if (busy) return;
  busy = true;
  const gen = generation;
  ui.lunging = attackerUid;
  ui.shaking = targetUid === 'hero' ? 'foe-hero' : targetUid;
  sfx.attack(); draw();
  await wait(360);
  if (gen !== generation) { busy = false; return; } // match was replaced mid-lunge
  const error = attack(game, 'you', attackerUid, targetUid);
  if (error) { sfx.error(); busy = false; ui.lunging = null; say(error); return; }
  sfx.hurt();
  busy = false;
  afterAction();
}

const controller = {
  selectHand(index) {
    if (game.screen !== 'play' || game.active !== 'you' || busy) return;
    if (index >= game.you.hand.length) return;
    ui.selectedHand = ui.selectedHand === index ? null : index;
    ui.selectedAttacker = null;
    ui.message = '';
    sfx.select(); draw();
  },
  selectAttackerAt(slot) {
    const creature = game.you.board[slot];
    if (creature) controller.pickCreature(creature.uid);
  },
  pickCreature(uid) {
    if (game.screen !== 'play' || game.active !== 'you' || busy) return;
    // Clicking a highlighted target resolves the pending play/attack.
    if (ui.targets.includes(uid)) {
      if (ui.selectedAttacker) { tryAttack(ui.selectedAttacker, uid); return; }
      if (ui.selectedHand != null) { tryPlayHand(ui.selectedHand, uid); return; }
    }
    const creature = game.you.board.find((c) => c.uid === uid);
    if (!creature) return;
    if (creature.exhausted || creature.atk === 0) {
      sfx.error();
      say(creature.justPlayed && !creature.abilities.includes('rush')
        ? `${cardById(creature.cardId).name} just arrived — it attacks next turn (Rush creatures strike at once).`
        : `${cardById(creature.cardId).name} has already acted this turn.`);
      return;
    }
    ui.selectedAttacker = ui.selectedAttacker === uid ? null : uid;
    ui.selectedHand = null;
    ui.message = '';
    sfx.select(); draw();
  },
  pickHero(who) {
    if (busy || game.screen !== 'play') return;
    if (who === 'foe' && ui.selectedAttacker && ui.targets.includes('hero')) {
      tryAttack(ui.selectedAttacker, 'hero');
    } else if (ui.selectedHand != null) {
      const target = who === 'foe' ? 'foe-hero' : 'own-hero';
      if (ui.targets.includes(target)) tryPlayHand(ui.selectedHand, target);
    }
  },
  confirm() {
    if (game.screen === 'title' || game.screen === 'over') { controller.startDuel(); return; }
    if (game.screen !== 'play' || game.active !== 'you' || busy) return;
    if (ui.targets.length) {
      const target = ui.targets[ui.targetCursor % ui.targets.length];
      if (ui.selectedAttacker) tryAttack(ui.selectedAttacker, target === 'foe-hero' ? 'hero' : target);
      else if (ui.selectedHand != null) tryPlayHand(ui.selectedHand, target);
      return;
    }
    if (ui.selectedHand != null) tryPlayHand(ui.selectedHand);
  },
  cycleTarget(step) {
    if (!ui.targets.length) return;
    ui.targetCursor = (ui.targetCursor + step + ui.targets.length) % ui.targets.length;
    const target = ui.targets[ui.targetCursor];
    ui.shaking = null;
    ui.message = `Target: ${describeTarget(target)} — Enter to confirm.`;
    sfx.select(); draw();
  },
  cancel() { clearSelection(); draw(); },
  toggleMute() { toggleMute(); draw(); },
  async endTurn() {
    if (game.screen === 'title') { controller.startDuel(); return; } // Space begins
    if (game.screen !== 'play' || game.active !== 'you' || busy) return;
    clearSelection();
    busy = true;
    const gen = generation;
    startTurn(game, 'foe');
    sfx.turn(); draw();
    await showBanner("MORVAIN'S TURN", 700);
    if (gen === generation) await runAiTurn(gen);
    busy = false;
    if (gen !== generation) return; // new duel started during Morvain's turn
    if (game.screen === 'play') {
      startTurn(game, 'you');
      sfx.draw();
      draw();
      await showBanner('YOUR TURN', 650);
    }
    draw();
  },
  startDuel() {
    generation += 1;
    busy = false;
    // The first duel uses the URL seed verbatim, so ?seed=42 truly
    // replays it; rematches shuffle on from there.
    const duelSeed = duelsStarted === 0 ? seed : seed + duelsStarted * 100000 + Math.floor(Math.random() * 100000);
    duelsStarted += 1;
    game = newMatch({ seed: duelSeed, difficulty: ui.difficulty });
    game.screen = 'play';
    clearSelection();
    startTurn(game, 'you');
    sfx.play(); draw();
    showBanner('YOUR TURN', 700);
  },
};

function describeTarget(target) {
  if (target === 'hero' || target === 'foe-hero') return 'Morvain (hero)';
  if (target === 'own-hero') return 'Lyra (your hero)';
  for (const who of ['you', 'foe']) {
    const c = game[who].board.find((x) => x.uid === target);
    if (c) return `${cardById(c.cardId).name} (${c.atk}/${c.hp})`;
  }
  return target;
}

// Morvain acts step by step so the player can follow every play.
async function runAiTurn(gen) {
  for (let step = 0; step < 24 && game.screen === 'play' && gen === generation; step++) {
    const action = nextAiAction(game, 'foe');
    if (action.type === 'done') break;
    if (action.type === 'attack') {
      ui.lunging = action.attacker;
      ui.shaking = action.target === 'hero' ? 'you-hero' : action.target;
      sfx.attack(); draw();
      await wait(420);
      if (gen !== generation) return; // match was replaced mid-swing
      attack(game, 'foe', action.attacker, action.target);
      sfx.hurt();
    } else {
      const card = cardById(game.foe.hand[action.handIndex]);
      const result = playCard(game, 'foe', action.handIndex, action.target);
      if (typeof result === 'string') break; // should not happen; pass safely
      if (card && card.kind === 'spell') sfx.spell(); else sfx.play();
    }
    ui.lunging = null;
    draw();
    scheduleFxClear();
    if (checkWinner(game)) { draw(); setTimeout(() => sfx.lose(), 250); return; }
    await wait(620);
  }
}

// ---- click routing ----------------------------------------------------

function onAction(dataset) {
  switch (dataset.action) {
    case 'hand': {
      const index = Number(dataset.index);
      if (ui.selectedHand === index) controller.confirm();
      else controller.selectHand(index);
      break;
    }
    case 'creature': controller.pickCreature(dataset.uid); break;
    case 'hero': controller.pickHero(dataset.who); break;
    case 'end-turn': controller.endTurn(); break;
    case 'mute': controller.toggleMute(); break;
    case 'difficulty': generation += 1; busy = false; ui.difficulty = dataset.diff; game = newMatch({ seed, difficulty: ui.difficulty }); sfx.select(); draw(); break;
    case 'start': case 'again': controller.startDuel(); break;
    case 'to-title':
      generation += 1;
      busy = false;
      game = newMatch({ seed, difficulty: ui.difficulty });
      game.screen = 'title';
      clearSelection(); draw();
      break;
    default: break;
  }
}

// ---- boot -------------------------------------------------------------

const shot = params.get('shot');
const scene = shot ? shotScene(shot, seed) : null;
if (scene) {
  document.body.classList.add('shot-mode');
  game = scene.game;
  ui = { ...freshUi(game.difficulty), ...scene.ui };
  draw();
  // Screenshot scenes hold their fx (damage numbers) instead of fading.
} else {
  game = newMatch({ seed, difficulty: 'knight' });
  ui = freshUi('knight');
  draw();
}
attachKeyboard(controller);

// Exposed for scripted play-tests (headless checks drive the real verbs).
window.__starforge = { get game() { return game; }, controller };
