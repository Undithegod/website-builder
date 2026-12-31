// The building: 6 floors, one genre each, 8 desks per floor. Every desk makes its own games.
// `lanes` keeps the desks on a floor apart: each one works a different corner of the genre.
export const FLOORS = [
  { id: 'puzzle', name: 'Puzzle', color: '#5fd3a2',
    brief: 'Puzzle games. One clear mechanic that a player gets in ten seconds and that still surprises at level 30. Prove by a solver script or by hand that every level can be solved.',
    lanes: ['Sorting and packing', 'Merging', 'Sliding and arrows', 'Light, mirrors and colour', 'Water and pipes', 'Physics and balance', 'Logic grids and deduction', 'Folding, cutting and perspective'] },
  { id: 'fps', name: 'First-person shooters', color: '#ff8a5c',
    brief: 'First-person shooters. Gun feel first: recoil, hit-stop, muzzle flash, impacts, readable enemies. Runs of 5 to 15 minutes, single-player with bots. Touch layout: left stick, drag to look, auto-fire option.',
    lanes: ['Arena waves', 'Fast movement and wall-running', 'Tactical room clearing', 'Horror shooter', 'Sniper contracts', 'Roguelite runs', 'Comic toy-gun shooter', 'Extraction and loot'] },
  { id: 'cooking', name: 'Cooking', color: '#ffd166',
    brief: 'Cooking games. Chop, fry, plate and serve under time pressure or in a calm build-your-restaurant loop. Food must look tasty: warm light, steam, gloss. Orders, combos, upgrades, new dishes.',
    lanes: ['Street food rush', 'First-person diner', 'Bakery and decoration', 'Cosy home kitchen', 'Noodles and broth', 'Chaotic kitchen physics', 'Restaurant tycoon', 'Fantasy tavern'] },
  { id: 'board', name: 'Dice and board', color: '#b79cff',
    brief: 'Roll-and-build board games in the spirit of the big mobile dice games: roll, move, collect, upgrade landmarks, unlock new boards, short sessions. Original boards, names, characters and rules only: never use Monopoly or any other brand, its properties, tokens or look. No real-money gambling and no paid random rewards.',
    lanes: ['City building', 'Theme park', 'Space colonies', 'Pirate islands', 'Fairy-tale kingdom', 'Dice combat', 'Farm and seasons', 'Heists and tricks'] },
  { id: 'factory', name: 'Factory and idle', color: '#6fb7ff',
    brief: 'Factory, automation and idle games. Start with one machine, end with a humming plant. Belts, ratios, upgrades and big satisfying numbers. Progress continues while the player is away. Deep enough for Steam, playable with one thumb.',
    lanes: ['Conveyor belts', 'Mining and drilling', 'Toy factory', 'Food processing', 'Trains and logistics', 'Robots and programming', 'Recycling and clean-up', 'Potion works'] },
  { id: 'roguelite', name: 'Action roguelites', color: '#ff6f91',
    brief: 'Action roguelites. Runs of 10 to 20 minutes, a choice of three upgrades every minute, builds that break the game in fun ways, permanent unlocks between runs. Hundreds of enemies on screen without slowdown: use MultiMesh or pooling.',
    lanes: ['Survive the horde', 'Dash and melee', 'Deck of cards', 'Dice builder', 'Tower defence hybrid', 'Bullet dodging', 'Creature collecting', 'Rhythm fighter'] },
];

// Each game passes through these jobs in order, all done by its own desk.
export const STAGES = {
  concept: { label: 'Research and concept', web: true },
  art: { label: 'Blender models and world' },
  build: { label: 'Gameplay code' },
  polish: { label: 'Levels, menus and sound' },
  qa: { label: 'Playtest and fixes' },
  store: { label: 'Store page and builds' },
};
export const STAGE_ORDER = Object.keys(STAGES);

// Even desks are men, odd desks are women: matches public/people/NN.bin
const NAMES = ('Marcus Priya Dev Hana Theo Ines Kofi Mei Jonas Amara Ravi Lena ' +
  'Diego Freya Omar Yuki Silas Nadia Ade Chloe Ken Zola Mateo Greta ' +
  'Felix Thandi Arun Sofia Bram Leila Tunde Rosa Hiro Maeve Luca Imani ' +
  'Pavel Wren Samir Elsa Caleb Noor Emeka Vera Jin Tessa Hugo Abena').split(' ');
export const PER_FLOOR = 8;
export const DESKS = NAMES.map((name, i) => {
  const floor = Math.floor(i / PER_FLOOR);
  return { id: i, name, floor, lane: FLOORS[floor].lanes[i % PER_FLOOR] };
});
