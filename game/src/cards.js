// Card catalogue for Starforge Duels. Every card belongs to one of four
// factions; the faction drives its frame colour, sigil and art scene.
// Abilities implemented by the rules engine (state.js):
//   guard  - enemies must attack this creature before others / the hero
//   rush   - may attack the turn it is played
//   drain  - damage it deals also heals its hero
//   aegis  - ignores the first damage it would take, then the shield pops
//   venom  - any damage it deals destroys the creature it touched
// Spells carry an `effect` verb the engine resolves when cast.

export const FACTIONS = {
  ember:   { label: 'Ember',   hue: '#ff7a3c', deep: '#7c2410', glow: 'rgba(255,122,60,.55)' },
  tide:    { label: 'Tide',    hue: '#39b6ff', deep: '#0d3f66', glow: 'rgba(57,182,255,.55)' },
  verdant: { label: 'Verdant', hue: '#58d977', deep: '#14532a', glow: 'rgba(88,217,119,.5)' },
  astral:  { label: 'Astral',  hue: '#b98cff', deep: '#3c1d6e', glow: 'rgba(185,140,255,.55)' },
};

export const ABILITY_TEXT = {
  guard: 'Guard',
  rush: 'Rush',
  drain: 'Drain',
  aegis: 'Aegis',
  venom: 'Venom',
};

// kind: 'creature' | 'spell'. Art is a creature-archetype key used by
// render.js to draw an original inline-SVG scene (no image files).
export const CARDS = [
  // ---- Ember: fast, hot, fragile ----
  { id: 'cinder-imp',    name: 'Cinder Imp',     faction: 'ember',   rarity: 'common',    cost: 1, atk: 2, hp: 1, art: 'sprite',  abilities: ['rush'],            text: 'Rush. It arrives already swinging.' },
  { id: 'ash-hound',     name: 'Ash Hound',      faction: 'ember',   rarity: 'common',    cost: 2, atk: 3, hp: 2, art: 'beast',   abilities: [],                  text: 'It fetches sparks, not sticks.' },
  { id: 'magma-brute',   name: 'Magma Brute',    faction: 'ember',   rarity: 'rare',      cost: 4, atk: 5, hp: 4, art: 'golem',   abilities: [],                  text: 'Slow feet. Very final fists.' },
  { id: 'phoenix-adept', name: 'Phoenix Adept',  faction: 'ember',   rarity: 'epic',      cost: 5, atk: 4, hp: 5, art: 'bird',    abilities: ['rush', 'drain'],   text: 'Rush, Drain. Fire that gives back.' },
  { id: 'starforge-dragon', name: 'Starforge Dragon', faction: 'ember', rarity: 'legendary', cost: 8, atk: 8, hp: 8, art: 'dragon', abilities: ['rush'],        text: 'Rush. The forge learned to fly.' },
  // ---- Tide: shields and patience ----
  { id: 'reef-sprite',   name: 'Reef Sprite',    faction: 'tide',    rarity: 'common',    cost: 1, atk: 1, hp: 2, art: 'sprite',  abilities: ['aegis'],           text: 'Aegis. A bubble with opinions.' },
  { id: 'tide-knight',   name: 'Tide Knight',    faction: 'tide',    rarity: 'common',    cost: 3, atk: 2, hp: 5, art: 'knight',  abilities: ['guard'],           text: 'Guard. The shore holds here.' },
  { id: 'mist-serpent',  name: 'Mist Serpent',   faction: 'tide',    rarity: 'rare',      cost: 4, atk: 4, hp: 4, art: 'serpent', abilities: ['aegis'],           text: 'Aegis. You hit the fog first.' },
  { id: 'abyss-warden',  name: 'Abyss Warden',   faction: 'tide',    rarity: 'epic',      cost: 6, atk: 5, hp: 8, art: 'golem',   abilities: ['guard', 'aegis'],  text: 'Guard, Aegis. Nothing passes twice.' },
  // ---- Verdant: growth and venom ----
  { id: 'thorn-sprout',  name: 'Thorn Sprout',   faction: 'verdant', rarity: 'common',    cost: 1, atk: 1, hp: 1, art: 'sprite',  abilities: ['venom'],           text: 'Venom. Small plant, big warning.' },
  { id: 'mossback-bear', name: 'Mossback Bear',  faction: 'verdant', rarity: 'common',    cost: 3, atk: 3, hp: 4, art: 'beast',   abilities: [],                  text: 'Half bear, half hillside.' },
  { id: 'briar-stag',    name: 'Briar Stag',     faction: 'verdant', rarity: 'rare',      cost: 4, atk: 4, hp: 5, art: 'beast',   abilities: ['guard'],           text: 'Guard. Antlers like a fence.' },
  { id: 'elder-treant',  name: 'Elder Treant',   faction: 'verdant', rarity: 'epic',      cost: 7, atk: 6, hp: 9, art: 'treant',  abilities: ['guard', 'drain'],  text: 'Guard, Drain. Roots drink deep.' },
  // ---- Astral: strange and draining ----
  { id: 'void-moth',     name: 'Void Moth',      faction: 'astral',  rarity: 'common',    cost: 2, atk: 2, hp: 2, art: 'bird',    abilities: ['drain'],           text: 'Drain. It sips starlight.' },
  { id: 'rune-golem',    name: 'Rune Golem',     faction: 'astral',  rarity: 'rare',      cost: 5, atk: 4, hp: 7, art: 'golem',   abilities: ['guard'],           text: 'Guard. Carved with one word: NO.' },
  { id: 'comet-rider',   name: 'Comet Rider',    faction: 'astral',  rarity: 'rare',      cost: 5, atk: 6, hp: 3, art: 'knight',  abilities: ['rush'],            text: 'Rush. Late is not in her vocabulary.' },
  { id: 'eclipse-oracle', name: 'Eclipse Oracle', faction: 'astral', rarity: 'legendary', cost: 7, atk: 5, hp: 6, art: 'oracle',  abilities: ['aegis', 'drain'],  text: 'Aegis, Drain. She saw you coming.' },
  // ---- Spells (one per flavour of trouble) ----
  { id: 'ember-bolt',    name: 'Ember Bolt',     faction: 'ember',   rarity: 'common',    cost: 2, kind: 'spell', art: 'bolt',   effect: 'damage', amount: 3, target: 'any',      text: 'Deal 3 damage to any target.' },
  { id: 'tidal-mending', name: 'Tidal Mending',  faction: 'tide',    rarity: 'common',    cost: 2, kind: 'spell', art: 'wave',   effect: 'mend',   amount: 5, target: 'none',     text: 'Restore 5 life. Draw a card.' },
  { id: 'wild-growth',   name: 'Wild Growth',    faction: 'verdant', rarity: 'rare',      cost: 2, kind: 'spell', art: 'leaf',   effect: 'buff',   amount: 2, target: 'friendly', text: 'Give a friendly creature +2/+2.' },
  { id: 'starfall',      name: 'Starfall',       faction: 'astral',  rarity: 'epic',      cost: 5, kind: 'spell', art: 'stars',  effect: 'sweep',  amount: 3, target: 'none',     text: 'Deal 3 damage to all enemy creatures.' },
  { id: 'foresight',     name: 'Foresight',      faction: 'astral',  rarity: 'common',    cost: 1, kind: 'spell', art: 'eye',    effect: 'draw',   amount: 2, target: 'none',     text: 'Draw 2 cards.' },
];

export const cardById = (id) => CARDS.find((c) => c.id === id);

// The 31-card pool a deck is drawn from: two copies of the commons, one
// of the rest (22 unique + 9 extra commons). state.js shuffles this and
// trims it to a 26-card duelling deck, so games end in 8-12 turns and
// no two matches see quite the same 26.
export function buildDeckList() {
  const list = [];
  for (const card of CARDS) {
    list.push(card.id);
    if (card.rarity === 'common') list.push(card.id);
  }
  return list;
}
