/**
 * GameRegistry — single source of truth for every cabinet in the arcade.
 *
 * Each entry:
 *   id          unique integer, also used as the cabinet's grid position
 *   title       display name shown on the cabinet marquee / modal titlebar
 *   category    one of CATEGORIES below (drives filter bar + cabinet accent color)
 *   description one-line blurb shown in tooltips / empty states
 *   controls    short human-readable control scheme for the modal footer
 *   gameClass   the class (extends BaseGame) to instantiate, or `null` if the
 *               game concept is reserved but not yet implemented — cabinets
 *               for `null` entries still render in the hub but show a
 *               "COMING SOON" toast instead of opening the play modal.
 *
 * To plug in a new game:
 *   1. Write `src/games/YourGame.js` exporting a class extending BaseGame.
 *   2. Import it at the top of this file.
 *   3. Set `gameClass: YourGame` on the matching registry entry.
 * That's it — the hub, modal, filters and cabinet visuals all pick it up
 * automatically because they only ever read from this registry.
 */

import { EndlessSnakeGame } from './EndlessSnakeGame.js';
import { VectorAsteroidsGame } from './VectorAsteroidsGame.js';
import { BrickBreakerGame } from './BrickBreakerGame.js';

export const CATEGORIES = [
  { id: 'grid-maze', label: 'Grid & Maze', color: '#00f6ff' },
  { id: 'space-shooters', label: 'Space & Shooters', color: '#9d4bff' },
  { id: 'physics-aiming', label: 'Physics & Aiming', color: '#ff2bd6' },
  { id: 'platformers', label: 'Platformers', color: '#39ff88' },
  { id: 'casual-logic', label: 'Casual Logic', color: '#ffe14d' },
];

const categoryColor = (id) => CATEGORIES.find((c) => c.id === id).color;

/** @type {Array<{id:number,title:string,category:string,description:string,controls:string,gameClass:(new (...args:any[])=>any)|null}>} */
export const GAME_REGISTRY = [
  // ---------------------------------------------------------------------
  // Grid & Maze (1-10)
  // ---------------------------------------------------------------------
  { id: 1, title: 'Neon Snake', category: 'grid-maze', description: 'Endless grid snake with accelerating speed.', controls: 'Arrows / WASD to steer', gameClass: EndlessSnakeGame },
  { id: 2, title: 'Pac-Maze Chaser', category: 'grid-maze', description: 'Gobble pellets through a neon maze while evading roaming hunters.', controls: 'Arrows / WASD to move', gameClass: null },
  { id: 3, title: 'Sokoban Shift', category: 'grid-maze', description: 'Push crates onto glowing targets in tight warehouse grids.', controls: 'Arrows to push, R to reset', gameClass: null },
  { id: 4, title: 'Light Cycle Grid', category: 'grid-maze', description: 'Leave a solid light-trail and trap the rival cycle before it traps you.', controls: 'Arrows / WASD to turn', gameClass: null },
  { id: 5, title: 'Maze Runner X', category: 'grid-maze', description: 'Race a procedurally generated maze before the timer collapses the walls.', controls: 'Arrows / WASD to move', gameClass: null },
  { id: 6, title: 'Block Slide Puzzle', category: 'grid-maze', description: 'Classic 15-tile slider, remastered with holographic tiles.', controls: 'Click / tap a tile to slide it', gameClass: null },
  { id: 7, title: 'Pipe Dream Circuit', category: 'grid-maze', description: 'Rotate pipe segments to complete a live circuit before overflow.', controls: 'Click / tap to rotate a pipe', gameClass: null },
  { id: 8, title: 'Warehouse Keeper', category: 'grid-maze', description: 'Multi-level crate-storage logic puzzle with expanding grids.', controls: 'Arrows to push, R to reset', gameClass: null },
  { id: 9, title: 'Minesweeper Protocol', category: 'grid-maze', description: 'Defuse a hex-grid minefield using deductive logic.', controls: 'Click to reveal, right-click to flag', gameClass: null },
  { id: 10, title: 'Color Flood Fill', category: 'grid-maze', description: 'Flood the entire board in one color within a limited move count.', controls: 'Click a color swatch', gameClass: null },

  // ---------------------------------------------------------------------
  // Space & Shooters (11-20)
  // ---------------------------------------------------------------------
  { id: 11, title: 'Vector Asteroids', category: 'space-shooters', description: 'Thrust, rotate and blast wireframe asteroids into fragments.', controls: 'Arrows/WASD to fly, Space to fire', gameClass: VectorAsteroidsGame },
  { id: 12, title: 'Wave Invaders', category: 'space-shooters', description: 'Hold the line against descending waves of alien formations.', controls: 'Arrows / A-D to move, Space to fire', gameClass: null },
  { id: 13, title: 'Galactic Defender', category: 'space-shooters', description: 'Vertical-scroll shooter with escalating enemy patterns and power-ups.', controls: 'Arrows/WASD to move, Space to fire', gameClass: null },
  { id: 14, title: 'Void Runner', category: 'space-shooters', description: 'Endless lane dodger weaving through an asteroid field at speed.', controls: 'Arrows / A-D to strafe', gameClass: null },
  { id: 15, title: 'Comet Storm', category: 'space-shooters', description: 'Survive an intensifying storm of comet debris in open space.', controls: 'Mouse / touch to steer', gameClass: null },
  { id: 16, title: 'Star Fighter Ace', category: 'space-shooters', description: 'Side-scrolling dogfighter against squadrons of drone fighters.', controls: 'Arrows/WASD to fly, Space to fire', gameClass: null },
  { id: 17, title: 'Laser Grid Siege', category: 'space-shooters', description: 'Pattern-based boss battle against a rotating laser fortress.', controls: 'Arrows to dodge, Space to fire', gameClass: null },
  { id: 18, title: 'Meteor Miner', category: 'space-shooters', description: 'Mine valuable ore from asteroids while fending off scavengers.', controls: 'Arrows/WASD to fly, Space to mine/fire', gameClass: null },
  { id: 19, title: 'Nebula Racer', category: 'space-shooters', description: 'High-speed obstacle race through a collapsing nebula corridor.', controls: 'Arrows / A-D to steer', gameClass: null },
  { id: 20, title: 'Orbit Blaster', category: 'space-shooters', description: 'Defend an orbital station from all directions in 360°.', controls: 'Mouse to aim, Click to fire', gameClass: null },

  // ---------------------------------------------------------------------
  // Physics & Aiming (21-30)
  // ---------------------------------------------------------------------
  { id: 21, title: 'Brick Breaker', category: 'physics-aiming', description: 'Bounce a ball off your paddle to demolish five rows of neon bricks.', controls: 'Mouse or Arrows to move paddle', gameClass: BrickBreakerGame },
  { id: 22, title: 'Neon Pinball', category: 'physics-aiming', description: 'Full-physics pinball table with flippers, bumpers and multiball.', controls: 'Z / M for flippers, Space to plunge', gameClass: null },
  { id: 23, title: 'Trajectory Golf', category: 'physics-aiming', description: 'Artillery-style golf across gravity-bent holographic courses.', controls: 'Drag to aim, release to putt', gameClass: null },
  { id: 24, title: 'Cannon Siege', category: 'physics-aiming', description: 'Dial in angle and power to besiege enemy strongholds.', controls: 'Arrows to aim, Space to fire', gameClass: null },
  { id: 25, title: 'Gravity Pool', category: 'physics-aiming', description: 'Billiards bent by miniature gravity wells on the table.', controls: 'Drag to aim, release to strike', gameClass: null },
  { id: 26, title: 'Slingshot Smash', category: 'physics-aiming', description: 'Slingshot projectiles to topple precarious structures.', controls: 'Drag to launch', gameClass: null },
  { id: 27, title: 'Bounce Bandit', category: 'physics-aiming', description: 'Guide a bouncing orb through platform gauntlets using momentum.', controls: 'Arrows / A-D to influence bounce', gameClass: null },
  { id: 28, title: 'Rope Swing Rescue', category: 'physics-aiming', description: 'Swing on physics ropes to rescue stranded survivors.', controls: 'Space to grab/release rope', gameClass: null },
  { id: 29, title: 'Stack Tower Balance', category: 'physics-aiming', description: 'Stack falling blocks as high as possible without toppling.', controls: 'Space to drop the current block', gameClass: null },
  { id: 30, title: 'Catapult Champions', category: 'physics-aiming', description: 'Duel an AI catapult across a destructible battlefield.', controls: 'Drag to set angle/power', gameClass: null },

  // ---------------------------------------------------------------------
  // Platformers (31-40)
  // ---------------------------------------------------------------------
  { id: 31, title: 'Neon Runner', category: 'platformers', description: 'Auto-scrolling endless runner across a synthwave skyline.', controls: 'Space to jump, Down to slide', gameClass: null },
  { id: 32, title: 'Cyber Ninja Dash', category: 'platformers', description: 'Precision side-scroll platforming with wall-jumps and dashes.', controls: 'Arrows to move, Space to jump, Shift to dash', gameClass: null },
  { id: 33, title: 'Gravity Flip Labyrinth', category: 'platformers', description: 'Flip gravity mid-air to navigate inverted chambers.', controls: 'Arrows to move, Space to flip gravity', gameClass: null },
  { id: 34, title: 'Jetpack Ascent', category: 'platformers', description: 'Climb an endless vertical shaft dodging hazards with jetpack bursts.', controls: 'Arrows/A-D to steer, Space to boost', gameClass: null },
  { id: 35, title: 'Rooftop Parkour', category: 'platformers', description: 'Chain jumps and slides across a neon-lit rooftop skyline.', controls: 'Arrows to move, Space to jump', gameClass: null },
  { id: 36, title: 'Bounce Pad Bonanza', category: 'platformers', description: 'Chain trampoline pads to reach ever-higher floating platforms.', controls: 'Arrows / A-D to steer mid-air', gameClass: null },
  { id: 37, title: 'Sky Temple Climb', category: 'platformers', description: 'Vertical climbing platformer through a crumbling holo-temple.', controls: 'Arrows to move, Space to jump', gameClass: null },
  { id: 38, title: 'Shadow Leap', category: 'platformers', description: 'Stealth platformer built on precise timing through patrol lights.', controls: 'Arrows to move, Space to jump', gameClass: null },
  { id: 39, title: 'Robo Rampage Run', category: 'platformers', description: 'Run-and-gun platforming against waves of rogue drones.', controls: 'Arrows to move, Space to jump, Ctrl to fire', gameClass: null },
  { id: 40, title: 'Crystal Cave Explorer', category: 'platformers', description: 'Collectible-driven platforming through a bioluminescent cave.', controls: 'Arrows to move, Space to jump', gameClass: null },

  // ---------------------------------------------------------------------
  // Casual Logic (41-50)
  // ---------------------------------------------------------------------
  { id: 41, title: 'Memory Match Arcade', category: 'casual-logic', description: 'Flip glowing cards to find matching neon glyph pairs.', controls: 'Click / tap a card', gameClass: null },
  { id: 42, title: 'Word Grid Search', category: 'casual-logic', description: 'Hunt hidden words across a scrambled letter grid against the clock.', controls: 'Drag across letters to select', gameClass: null },
  { id: 43, title: 'Number Merge 2048', category: 'casual-logic', description: 'Slide and merge numbered tiles to reach the target value.', controls: 'Arrows / WASD to slide tiles', gameClass: null },
  { id: 44, title: 'Quick Math Blitz', category: 'casual-logic', description: 'Solve rapid-fire arithmetic problems before time runs out.', controls: 'Keyboard / on-screen keypad', gameClass: null },
  { id: 45, title: 'Pattern Recall', category: 'casual-logic', description: 'Repeat an ever-growing sequence of glowing pads Simon-style.', controls: 'Click / tap the lit pad', gameClass: null },
  { id: 46, title: 'Tile Match Trio', category: 'casual-logic', description: 'Swap adjacent tiles to line up three-or-more neon gems.', controls: 'Click / drag to swap tiles', gameClass: null },
  { id: 47, title: 'Sudoku Neon', category: 'casual-logic', description: 'Classic 9x9 logic grid with a holographic number pad.', controls: 'Click a cell, type 1-9', gameClass: null },
  { id: 48, title: 'Reaction Tap Rush', category: 'casual-logic', description: 'Test raw reflexes tapping targets the instant they flare.', controls: 'Click / tap targets as they appear', gameClass: null },
  { id: 49, title: 'Chain Reaction Puzzle', category: 'casual-logic', description: 'Trigger cascading chain reactions to clear the board in one move.', controls: 'Click / tap to place a trigger', gameClass: null },
  { id: 50, title: 'Trivia Terminal', category: 'casual-logic', description: 'Answer rapid-fire trivia across categories to top the leaderboard.', controls: 'Click / tap an answer', gameClass: null },
];

export function getGameById(id) {
  return GAME_REGISTRY.find((g) => g.id === id) || null;
}

export function getCategoryColor(categoryId) {
  return categoryColor(categoryId);
}

export function getImplementedCount() {
  return GAME_REGISTRY.filter((g) => g.gameClass !== null).length;
}
