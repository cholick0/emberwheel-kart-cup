// Emberwheel Kart Cup — shared constants and the starting field.
// Every name, colour and number here is original to this game.

export const GAME_TITLE = 'Emberwheel Kart Cup';
export const TRACK_NAME = 'Sunset Sprocket Circuit';
export const TOTAL_LAPS = 3;
export const TRACK_HALF_WIDTH = 92; // world units from centre line to kerb
export const KART_RADIUS = 17;

// The eight racers. Index 0 is always the human player ("You").
// skill: AI top-speed factor. aggression: how eagerly the AI spends items.
export const RACERS = [
  { name: 'You',    driver: 'You',    body: '#ffcf3f', trim: '#e2492f', helmet: '#fff3d6', skill: 1.00, aggression: 0.0 },
  { name: 'Pippa',  driver: 'Pippa',  body: '#ff5d8f', trim: '#7c2d5e', helmet: '#ffe3ee', skill: 0.972, aggression: 0.75 },
  { name: 'Bram',   driver: 'Bram',   body: '#3fa7ff', trim: '#173f7a', helmet: '#e3f2ff', skill: 0.988, aggression: 0.55 },
  { name: 'Noor',   driver: 'Noor',   body: '#2fd4a7', trim: '#0d5c46', helmet: '#e2fff4', skill: 0.958, aggression: 0.65 },
  { name: 'Tango',  driver: 'Tango',  body: '#ff8a3d', trim: '#8a3b12', helmet: '#ffedd9', skill: 1.002, aggression: 0.85 },
  { name: 'Vesper', driver: 'Vesper', body: '#9b6bff', trim: '#3d2378', helmet: '#eee6ff', skill: 0.981, aggression: 0.7 },
  { name: 'Kiko',   driver: 'Kiko',   body: '#57d93d', trim: '#2c6e1c', helmet: '#ecffe2', skill: 0.946, aggression: 0.5 },
  { name: 'Marlo',  driver: 'Marlo',  body: '#f2f2f2', trim: '#d92b2b', helmet: '#ffffff', skill: 0.994, aggression: 0.6 },
];

// Items a glowing item box can hand out. `weight` is tuned by race position
// in items.js: leaders mostly get defence, tail-enders get the big boosts.
export const ITEMS = {
  chili:  { label: 'Turbo Chili',  icon: '🔥', blurb: 'A fiery speed burst' },
  bubble: { label: 'Bubble Shield', icon: '🫧', blurb: 'Blocks one hit' },
  coconut:{ label: 'Coconut',      icon: '🥥', blurb: 'Rolls ahead and spins a rival' },
  slick:  { label: 'Soap Slick',   icon: '🧼', blurb: 'Dropped behind you — slippery!' },
  rocket: { label: 'Pocket Rocket',icon: '🚀', blurb: 'Homes in on the kart ahead' },
  star:   { label: 'Comet Star',   icon: '⭐', blurb: 'Briefly unstoppable and fast' },
};

export const COLOURS = {
  grassA: '#58b368',
  grassB: '#4da65f',
  sand: '#f2d492',
  asphalt: '#4a4f5e',
  asphaltEdge: '#3c404e',
  kerbRed: '#e2492f',
  kerbWhite: '#fdfdf8',
  ink: '#1d2130',
  panel: 'rgba(20, 24, 40, 0.82)',
  panelEdge: 'rgba(255, 255, 255, 0.18)',
  gold: '#ffcf3f',
  cream: '#fff7e0',
};
