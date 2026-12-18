// Rendering for Starforge Duels: builds the whole table as DOM from game
// state (cards, boards, heroes, log, overlays) and draws every piece of
// art as inline SVG — faction scenes, creature silhouettes, hero
// portraits. No image files, no fonts, no network.

import { ABILITY_TEXT, FACTIONS, cardById } from './cards.js';
import { BOARD_SLOTS, DIFFICULTIES, legalAttackTargets } from './state.js';
import { isMuted } from './audio.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---- original SVG art -------------------------------------------------

// Creature / spell silhouettes, drawn in a 100x72 box, filled dark with a
// faction-coloured rim (a second copy offset up-left, behind).
const SILHOUETTES = {
  sprite: '<circle cx="50" cy="26" r="10"/><path d="M42 34 Q20 18 12 30 Q26 44 42 42Z"/><path d="M58 34 Q80 18 88 30 Q74 44 58 42Z"/><path d="M44 36 h12 l4 26 h-20Z"/>',
  beast: '<path d="M18 44 Q16 30 34 28 L62 26 Q78 26 84 36 L88 30 L92 34 L86 46 Q84 54 74 54 L72 66 h-7 l-2-11 h-22 l-2 11 h-7 l-1-12 Q20 52 18 44Z"/><path d="M20 40 Q6 38 4 24 Q14 30 20 34Z"/><circle cx="80" cy="36" r="2.4" fill="#fff7d6"/>',
  bird: '<path d="M50 30 Q30 6 8 12 Q24 34 44 40Z"/><path d="M50 30 Q70 6 92 12 Q76 34 56 40Z"/><ellipse cx="50" cy="44" rx="9" ry="16"/><circle cx="50" cy="26" r="7"/><path d="M56 25 l12 3 -12 4Z"/><path d="M44 58 l6 12 6-12Z"/>',
  serpent: '<path d="M14 62 Q34 40 50 54 Q66 68 78 44" fill="none" stroke-width="11" stroke-linecap="round"/><path d="M72 30 Q84 18 94 26 Q90 40 78 42Z"/><path d="M92 24 l8-4 M92 28 l9 0" stroke-width="2.4" fill="none"/><circle cx="84" cy="28" r="2.2" fill="#fff7d6"/>',
  golem: '<rect x="36" y="10" width="28" height="20" rx="4"/><rect x="28" y="32" width="44" height="28" rx="5"/><rect x="12" y="34" width="14" height="30" rx="6"/><rect x="74" y="34" width="14" height="30" rx="6"/><rect x="34" y="60" width="13" height="11"/><rect x="53" y="60" width="13" height="11"/><circle cx="44" cy="20" r="2.6" fill="#fff7d6"/><circle cx="56" cy="20" r="2.6" fill="#fff7d6"/>',
  knight: '<path d="M50 6 L66 14 v22 q0 20-16 30 q-16-10-16-30 V14Z"/><path d="M50 14 v38 M38 26 h24" stroke="#fff7d6" stroke-width="3" fill="none"/><path d="M74 8 l4 34 -6 0 -3-32Z"/><circle cx="50" cy="8" r="4"/>',
  dragon: '<path d="M48 34 Q22 8 4 16 Q18 40 42 46Z"/><path d="M56 32 Q80 4 96 14 Q84 38 60 44Z"/><path d="M40 66 Q36 40 52 32 Q66 38 64 52 Q80 54 88 66 Q66 60 52 62 Q44 66 40 66Z"/><path d="M58 34 Q66 20 78 20 L74 30 Q66 30 62 38Z"/><circle cx="72" cy="25" r="2.2" fill="#fff7d6"/>',
  treant: '<path d="M44 72 L47 40 h6 L56 72Z"/><path d="M48 44 Q30 36 22 22 M52 42 Q70 34 78 20 M50 38 V18" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="26" cy="20" r="13"/><circle cx="50" cy="13" r="15"/><circle cx="74" cy="20" r="13"/><circle cx="46" cy="50" r="2.2" fill="#fff7d6"/><circle cx="54" cy="50" r="2.2" fill="#fff7d6"/>',
  oracle: '<path d="M50 6 Q72 14 70 38 Q68 60 50 68 Q32 60 30 38 Q28 14 50 6Z"/><circle cx="50" cy="34" r="13" fill="#fff7d6" opacity=".92"/><path d="M58 24 a12 12 0 1 0 0 20 a9.5 9.5 0 1 1 0-20Z"/><path d="M34 64 q16-8 32 0 l4 8 H30Z"/>',
  bolt: '<path d="M56 4 L26 42 h18 L38 70 L76 30 H56Z"/>',
  wave: '<path d="M4 52 Q22 30 40 46 Q56 60 72 40 Q84 26 96 34 L96 72 L4 72Z"/><circle cx="72" cy="22" r="9"/>',
  leaf: '<path d="M50 68 Q14 56 16 16 Q56 10 72 34 Q76 62 50 68Z"/><path d="M24 62 Q44 40 66 24" stroke="#fff7d6" stroke-width="3" fill="none"/>',
  stars: '<path d="M28 8 l4 12 12 1 -9 8 3 12 -10-7 -10 7 3-12 -9-8 12-1Z"/><path d="M70 30 l3 9 9 1 -7 6 2 9 -7-5 -7 5 2-9 -7-6 9-1Z"/><path d="M52 52 l2.4 7 7 .8 -5.4 4.6 1.8 7 -5.8-4 -5.8 4 1.8-7 -5.4-4.6 7-.8Z"/>',
  eye: '<path d="M6 38 Q50 2 94 38 Q50 72 6 38Z"/><circle cx="50" cy="38" r="15" fill="#fff7d6"/><circle cx="50" cy="38" r="7"/>',
};

const FACTION_SIGIL = {
  ember: '<path d="M12 2 Q18 10 15 16 Q20 14 19 22 a7.5 7.5 0 1 1-14 0 Q5 14 9 9 Q9 14 12 15 Q10 8 12 2Z"/>',
  tide: '<path d="M2 10 Q7 4 12 10 Q17 16 22 10 L22 15 Q17 21 12 15 Q7 9 2 15Z"/><path d="M2 17 Q7 11 12 17 Q17 23 22 17 L22 21 Q17 26 12 21 Q7 16 2 21Z" opacity=".65"/>',
  verdant: '<path d="M12 22 Q3 18 4 5 Q16 3 20 11 Q21 20 12 22Z"/><path d="M6 20 Q11 13 17 8" stroke="#0c2b16" stroke-width="1.8" fill="none"/>',
  astral: '<path d="M12 2 l2.6 7.4 L22 12 l-7.4 2.6 L12 22 l-2.6-7.4 L2 12 l7.4-2.6Z"/>',
};

let artSeq = 0;
export function cardArtSvg(card) {
  const f = FACTIONS[card.faction];
  const gid = `g${artSeq++}`;
  const stars = Array.from({ length: 9 }, (_, i) =>
    `<circle cx="${(i * 37 + card.id.length * 11) % 100}" cy="${(i * 23 + 7) % 40}" r="${i % 3 === 0 ? 1.5 : 0.9}" fill="#ffffff" opacity=".75"/>`).join('');
  return `<svg class="card-art" viewBox="0 0 100 72" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${f.hue}"/><stop offset=".55" stop-color="${f.deep}"/><stop offset="1" stop-color="#120d24"/>
    </linearGradient></defs>
    <rect width="100" height="72" fill="url(#${gid})"/>${stars}
    <circle cx="76" cy="16" r="10" fill="#fff3c4" opacity=".9"/>
    <path d="M0 58 L22 40 L40 54 L58 38 L78 54 L100 42 L100 72 L0 72Z" fill="#0d0a1e" opacity=".55"/>
    <g transform="translate(1.6,-1.6)" fill="${f.hue}" stroke="${f.hue}" opacity=".85">${SILHOUETTES[card.art] || SILHOUETTES.sprite}</g>
    <g fill="#17102e" stroke="#17102e">${SILHOUETTES[card.art] || SILHOUETTES.sprite}</g>
  </svg>`;
}

export function heroPortraitSvg(who) {
  if (who === 'you') {
    return `<svg class="portrait" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><radialGradient id="lyra-bg" cx=".5" cy=".35" r=".85"><stop offset="0" stop-color="#ffd98a"/><stop offset=".6" stop-color="#b45a1b"/><stop offset="1" stop-color="#3a1408"/></radialGradient></defs>
      <rect width="100" height="100" fill="url(#lyra-bg)"/>
      ${Array.from({ length: 12 }, (_, i) => `<path d="M50 50 L${50 + 46 * Math.cos(i * Math.PI / 6)} ${50 + 46 * Math.sin(i * Math.PI / 6)}" stroke="#ffe9b0" stroke-width="2" opacity=".35"/>`).join('')}
      <circle cx="50" cy="42" r="17" fill="#2a1608"/>
      <path d="M28 100 Q32 68 50 64 Q68 68 72 100Z" fill="#2a1608"/>
      <path d="M33 34 Q50 18 67 34 L63 26 Q50 16 37 26Z" fill="#ffcf5e"/>
      <circle cx="50" cy="24" r="4.5" fill="#fff3c4"/>
      <path d="M42 44 q3-2.4 6 0 M52 44 q3-2.4 6 0" stroke="#ffd98a" stroke-width="2" fill="none" stroke-linecap="round"/>
    </svg>`;
  }
  return `<svg class="portrait" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><radialGradient id="mor-bg" cx=".5" cy=".3" r=".9"><stop offset="0" stop-color="#7a5fd0"/><stop offset=".6" stop-color="#2c1a5e"/><stop offset="1" stop-color="#0b0620"/></radialGradient></defs>
    <rect width="100" height="100" fill="url(#mor-bg)"/>
    ${Array.from({ length: 14 }, (_, i) => `<circle cx="${(i * 29 + 8) % 100}" cy="${(i * 17 + 5) % 70}" r="${i % 4 === 0 ? 1.7 : 1}" fill="#e6dcff" opacity=".85"/>`).join('')}
    <path d="M50 10 Q78 20 76 52 Q74 82 50 92 Q26 82 24 52 Q22 20 50 10Z" fill="#140b30"/>
    <ellipse cx="50" cy="46" rx="15" ry="19" fill="#05030f"/>
    <path d="M60 30 a13 13 0 1 0 0 24 a10 10 0 1 1 0-24Z" fill="#e9e2ff"/>
    <circle cx="43" cy="45" r="2.4" fill="#b98cff"/><circle cx="57" cy="45" r="2.4" fill="#b98cff"/>
    <path d="M26 100 Q34 80 50 78 Q66 80 74 100Z" fill="#140b30"/>
  </svg>`;
}

// ---- card faces -------------------------------------------------------

function fxFloaters(game, uid) {
  return game.fx.filter((f) => f.uid === uid)
    .map((f) => `<span class="floater ${f.kind}">${esc(f.text)}</span>`).join('');
}

function abilityChips(abilities) {
  if (!abilities.length) return '';
  return `<span class="chips">${abilities.map((a) => `<em class="chip chip-${a}">${ABILITY_TEXT[a]}</em>`).join('')}</span>`;
}

export function handCardHtml(game, cardId, index, ui) {
  const card = cardById(cardId);
  const f = FACTIONS[card.faction];
  const affordable = card.cost <= game.you.energy && game.active === 'you' && game.screen === 'play';
  const boardFull = card.kind !== 'spell' && game.you.board.length >= BOARD_SLOTS;
  // A friendly-target spell (Wild Growth) with an empty board has no
  // legal target — don't glow it playable and invite a dead-end click.
  const noTarget = card.target === 'friendly' && game.you.board.length === 0;
  const playable = affordable && !boardFull && !noTarget;
  const selected = ui.selectedHand === index;
  const stats = card.kind === 'spell'
    ? `<span class="spell-tag">SPELL</span>`
    : `<span class="stat atk" title="Attack">${card.atk}</span><span class="stat hp" title="Health">${card.hp}</span>`;
  return `<button class="card hand-card rarity-${card.rarity} ${playable ? 'playable' : 'dim'} ${selected ? 'selected' : ''}"
      style="--hue:${f.hue};--deep:${f.deep};--glow:${f.glow};--tilt:${(index - (game.you.hand.length - 1) / 2) * 2.2}deg;--lift:${Math.abs(index - (game.you.hand.length - 1) / 2) * 4}px"
      data-action="hand" data-index="${index}" aria-label="${esc(card.name)}, cost ${card.cost}. ${esc(card.text)}">
    <span class="card-top"><span class="cost">${card.cost}</span><span class="card-name">${esc(card.name)}</span>
      <svg class="sigil" viewBox="0 0 24 24" fill="${f.hue}">${FACTION_SIGIL[card.faction]}</svg></span>
    ${cardArtSvg(card)}
    <span class="card-text">${esc(card.text)}</span>
    <span class="card-foot">${stats}<span class="faction-name">${f.label} · ${card.rarity}</span></span>
    <span class="key-hint">${index + 1}</span>
  </button>`;
}

function boardCardHtml(game, creature, ui) {
  const card = cardById(creature.cardId);
  const f = FACTIONS[card.faction];
  const mine = creature.owner === 'you';
  const canAttack = mine && game.active === 'you' && !creature.exhausted && creature.atk > 0 && game.screen === 'play';
  const isTarget = ui.targets.includes(creature.uid);
  const classes = [
    'card', 'board-card', `rarity-${card.rarity}`,
    canAttack ? 'ready' : '', creature.exhausted ? 'spent' : '',
    ui.selectedAttacker === creature.uid ? 'selected' : '',
    isTarget ? 'targetable' : '', creature.justPlayed ? 'just-played' : '',
    ui.lunging === creature.uid ? 'lunging' : '', ui.shaking === creature.uid ? 'shaking' : '',
    creature.shieldUp ? 'shielded' : '',
  ].join(' ');
  return `<button class="${classes}" style="--hue:${f.hue};--deep:${f.deep};--glow:${f.glow}"
      data-action="creature" data-uid="${creature.uid}" aria-label="${esc(card.name)} ${creature.atk}/${creature.hp}${creature.abilities.length ? ', ' + creature.abilities.map((a) => ABILITY_TEXT[a]).join(', ') : ''}">
    <span class="card-top"><span class="cost small">${card.cost}</span><span class="card-name">${esc(card.name)}</span></span>
    ${cardArtSvg(card)}
    ${abilityChips(creature.abilities)}
    <span class="card-foot"><span class="stat atk">${creature.atk}</span>
      <span class="faction-name">${f.label}</span>
      <span class="stat hp ${creature.hp < creature.maxHp ? 'wounded' : ''}">${creature.hp}</span></span>
    ${creature.shieldUp ? '<span class="aegis-ring" title="Aegis shield up"></span>' : ''}
    ${fxFloaters(game, creature.uid)}
  </button>`;
}

function emptySlots(count) {
  return Array.from({ length: BOARD_SLOTS - count }, () =>
    '<span class="slot" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3 l2.2 6.8 L21 12 l-6.8 2.2 L12 21 l-2.2-6.8 L3 12 l6.8-2.2Z"/></svg></span>').join('');
}

function heroPanelHtml(game, who, ui) {
  const side = game[who];
  const isTarget = (who === 'foe' && (ui.targets.includes('hero') || ui.targets.includes('foe-hero'))) || (who === 'you' && ui.targets.includes('own-hero'));
  const gems = Array.from({ length: Math.max(side.maxEnergy, 1) }, (_, i) =>
    `<span class="gem ${i < side.energy ? 'full' : ''}"></span>`).join('');
  return `<div class="hero-panel ${who} ${game.active === who && game.screen === 'play' ? 'active-turn' : ''}">
    <button class="hero-face ${isTarget ? 'targetable' : ''} ${ui.shaking === `${who}-hero` ? 'shaking' : ''}"
        data-action="hero" data-who="${who}" aria-label="${esc(side.name)}, ${side.life} life">
      ${heroPortraitSvg(who)}
      <span class="life-orb ${side.life <= 8 ? 'critical' : ''}">${side.life}</span>
      ${fxFloaters(game, `${who}-hero`)}
    </button>
    <div class="hero-meta">
      <strong>${esc(side.name)}</strong>
      <span class="hero-title">${esc(side.title)}</span>
      <span class="energy" title="Energy">${gems}<b>${side.energy}/${side.maxEnergy}</b></span>
      <span class="pile-counts">Deck <b>${side.deck.length}</b> · Discard <b>${side.discard.length}</b> · Hand <b>${side.hand.length}</b></span>
    </div>
  </div>`;
}

function foeHandHtml(game) {
  const backs = game.foe.hand.map((_, i) =>
    `<span class="card-back" style="--tilt:${(i - (game.foe.hand.length - 1) / 2) * 3}deg"></span>`).join('');
  return `<div class="foe-hand" aria-label="Morvain holds ${game.foe.hand.length} cards">${backs}
    <span class="foe-hand-count">${game.foe.hand.length} cards in hand</span></div>`;
}

// ---- screens ----------------------------------------------------------

function titleHtml(game, ui) {
  const showcase = ['starforge-dragon', 'tide-knight', 'elder-treant', 'eclipse-oracle', 'ember-bolt'];
  const fan = showcase.map((id, i) => {
    const card = cardById(id);
    const f = FACTIONS[card.faction];
    return `<span class="card showcase-card rarity-${card.rarity}" style="--hue:${f.hue};--deep:${f.deep};--glow:${f.glow};--tilt:${(i - 2) * 7}deg;--drop:${Math.abs(i - 2) * 12}px">
      <span class="card-top"><span class="cost">${card.cost}</span><span class="card-name">${esc(card.name)}</span></span>
      ${cardArtSvg(card)}<span class="card-text">${esc(card.text)}</span>
      <span class="card-foot">${card.kind === 'spell' ? '<span class="spell-tag">SPELL</span>' : `<span class="stat atk">${card.atk}</span><span class="stat hp">${card.hp}</span>`}
      <span class="faction-name">${f.label} · ${card.rarity}</span></span></span>`;
  }).join('');
  const diffs = Object.entries(DIFFICULTIES).map(([key, d]) =>
    `<button class="diff-btn ${ui.difficulty === key ? 'chosen' : ''}" data-action="difficulty" data-diff="${key}">
       <strong>${d.label}</strong><span>${d.blurb}</span></button>`).join('');
  return `<section class="overlay title-screen">
    <div class="title-copy">
      <p class="eyebrow">A DUEL OF FOUR FACTIONS</p>
      <h1>STARFORGE<br>DUELS</h1>
      <p class="tagline">Lyra Dawnward faces Morvain, the Dusk Collector. Spend energy,
        summon Ember, Tide, Verdant and Astral creatures, and bring the enemy hero from
        <b>${game.foe.maxLife} life</b> to zero before the dusk takes yours.</p>
      <ul class="howto">
        <li><b>Play</b> — click a glowing card (or press 1–9, then Enter). Energy refills and grows each turn.</li>
        <li><b>Attack</b> — click a ready creature, then a target. <b>Guard</b> must be fought first; <b>Rush</b> attacks at once; <b>Aegis</b> eats one blow; <b>Drain</b> heals your hero; <b>Venom</b> fells anything it touches.</li>
        <li><b>Keys</b> — 1–9 pick card · Q–T pick attacker · ←/→ choose target · Enter confirm · Space end turn · Esc cancel · M mute.</li>
      </ul>
      <div class="diff-row">${diffs}</div>
      <button class="big-btn" data-action="start">Begin the duel</button>
    </div>
    <div class="title-fan" aria-hidden="true">${fan}</div>
  </section>`;
}

function endHtml(game) {
  const won = game.winner === 'you';
  const s = game.stats;
  const rows = [
    ['Turns played', game.turn], ['Creatures summoned', s.played], ['Spells cast', s.spells],
    ['Damage dealt', s.damageDealt], ['Creatures lost', s.creaturesLost],
    ['Final life — Lyra / Morvain', `${Math.max(0, game.you.life)} / ${Math.max(0, game.foe.life)}`],
  ].map(([k, v]) => `<div class="stat-row"><span>${k}</span><b>${v}</b></div>`).join('');
  return `<section class="overlay end-screen ${won ? 'won' : 'lost'}">
    <div class="end-panel">
      <p class="eyebrow">${won ? 'THE STARFORGE BURNS BRIGHT' : 'THE DUSK COLLECTS ANOTHER STAR'}</p>
      <h1>${won ? 'VICTORY' : 'DEFEAT'}</h1>
      <p class="tagline">${won
        ? 'Morvain\'s collection scatters into the night sky. Lyra keeps the forge — and the dawn.'
        : 'Morvain shelves your star among the others. Shuffle up and take it back.'}</p>
      <div class="end-stats">${rows}</div>
      <div class="end-actions">
        <button class="big-btn" data-action="again">Play again</button>
        <button class="ghost-btn" data-action="to-title">Change difficulty</button>
      </div>
    </div>
  </section>`;
}

// ---- whole table ------------------------------------------------------

export function render(game, ui, handlers) {
  const app = document.getElementById('app');
  const yourTurn = game.screen === 'play' && game.active === 'you';
  // Past five cards the hand (126px cards, 8px gaps) outgrows the
  // ~768px arena, so fan the extras over each other: a negative left
  // margin on every card after the first, sized to fit exactly.
  const handCount = game.you.hand.length;
  const overlap = handCount > 5 ? (-(handCount * 134 - 756) / (handCount - 1)).toFixed(1) : 0;
  const endTurnLabel = yourTurn ? 'End turn ▸'
    : game.screen === 'over' ? 'Duel over'
    : game.screen === 'title' ? 'Begin the duel'
    : "Morvain's turn";
  const hint = ui.message
    || (ui.targets.length ? 'Choose a target — click it, or ←/→ then Enter. Esc cancels.'
      : yourTurn ? 'Play a glowing card, attack with a ready creature, then end your turn.'
      : game.screen === 'play' ? 'Morvain is plotting…' : '');
  const log = game.log.slice(0, 8).reverse().map((l) => `<li class="log-${l.tone || 'plain'}">${esc(l.text)}</li>`).join('');

  app.innerHTML = `
  <header class="topbar">
    <span class="brand">✦ STARFORGE DUELS</span>
    <span class="turn-pill">${game.screen === 'play' ? `Turn ${game.turn} · ${yourTurn ? 'Your move' : "Morvain's move"}` : DIFFICULTIES[game.difficulty].label + ' duel'}</span>
    <span class="top-actions">
      <button class="icon-btn" data-action="mute" aria-label="Toggle sound">${isMuted() ? '♪̸ Sound off' : '♪ Sound on'}</button>
      <button class="icon-btn" data-action="to-title">New duel</button>
    </span>
  </header>
  <main class="table">
    <aside class="rail left-rail">
      ${heroPanelHtml(game, 'foe', ui)}
      <div class="versus">VS</div>
      ${heroPanelHtml(game, 'you', ui)}
      <p class="rail-note">First hero to <b>0 life</b> loses. Guard creatures must be attacked first.</p>
      <div class="legend-box"><h2>The four factions</h2>
        <p>Energy grows by 1 each turn (max 10) and refills; you draw a card each turn. An empty deck bites back with fatigue.</p>
        <p class="faction-dots"><span style="color:#ff7a3c">Ember</span><span style="color:#39b6ff">Tide</span><span style="color:#58d977">Verdant</span><span style="color:#b98cff">Astral</span></p></div>
    </aside>
    <section class="arena">
      ${foeHandHtml(game)}
      <div class="board foe-board">${game.foe.board.map((c) => boardCardHtml(game, c, ui)).join('')}${emptySlots(game.foe.board.length)}</div>
      <div class="midline"><span class="mid-gem"></span><span class="hint">${esc(hint)}</span><span class="mid-gem"></span></div>
      <div class="board your-board">${game.you.board.map((c) => boardCardHtml(game, c, ui)).join('')}${emptySlots(game.you.board.length)}</div>
      <div class="your-hand" style="--overlap:${overlap}px">${game.you.hand.map((id, i) => handCardHtml(game, id, i, ui)).join('') || '<span class="empty-hand">Your hand is empty</span>'}</div>
    </section>
    <aside class="rail right-rail">
      <button class="end-turn ${yourTurn && !ui.targets.length ? 'ready' : ''}" data-action="end-turn" ${yourTurn ? '' : 'disabled'}>
        ${endTurnLabel}</button>
      <h2>Battle log</h2>
      <ul class="log">${log || '<li class="log-plain">The duel is about to begin…</li>'}</ul>
      <div class="legend-box"><h2>Abilities</h2>
        <p><b>Guard</b> must be attacked first · <b>Rush</b> strikes at once · <b>Aegis</b> blocks one blow · <b>Drain</b> heals its hero · <b>Venom</b> fells what it touches.</p></div>
      <div class="keys-box"><h2>Controls</h2>
        <p><b>1–9</b> pick card · <b>Q–T</b> pick attacker<br>
        <b>Enter</b> play / confirm · <b>← →</b> choose target<br>
        <b>Space</b> end turn · <b>Esc</b> cancel · <b>M</b> mute</p></div>
    </aside>
  </main>
  ${ui.banner ? `<div class="banner">${esc(ui.banner)}</div>` : ''}
  ${game.screen === 'title' ? titleHtml(game, ui) : ''}
  ${game.screen === 'over' ? endHtml(game) : ''}`;

  app.querySelectorAll('[data-action]').forEach((el) => {
    el.addEventListener('click', () => handlers.onAction(el.dataset, el));
  });
}

// Which uids are legal targets right now (for highlight + keyboard cycling).
export function currentTargets(game, ui) {
  if (game.screen !== 'play' || game.active !== 'you') return [];
  if (ui.selectedAttacker) return legalAttackTargets(game, 'you');
  if (ui.selectedHand != null) {
    const card = cardById(game.you.hand[ui.selectedHand]);
    if (!card || card.kind !== 'spell') return [];
    if (card.target === 'any') return [...game.foe.board.map((c) => c.uid), 'foe-hero', ...game.you.board.map((c) => c.uid), 'own-hero'];
    if (card.target === 'friendly') return game.you.board.map((c) => c.uid);
  }
  return [];
}
