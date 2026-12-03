/* TIDEBREAK — game data (weapons, enemies, upgrades, campaign)
 * All balance values live here so designers can tune without touching engine code. */
'use strict';

const WORLD = { W: 1600, H: 900 };

/* unlock = campaign sector index (0-based) where the weapon becomes available */
const WEAPONS = {
  missile: { id: 'missile', name: 'Trident', full: 'Trident Cruise Missile', cost: 22, cd: 1.6, targeted: true, unlock: 0,
    desc: 'Arcing cruise missile. Heavy blast, great vs. groups.' },
  drones:  { id: 'drones', name: 'Hornets', full: 'Hornet Drone Swarm', cost: 35, cd: 9, targeted: false, unlock: 0,
    desc: 'Autonomous kamikaze drones hunt the closest targets.' },
  boats:   { id: 'boats', name: 'Marlins', full: 'Marlin Interceptor Boats', cost: 45, cd: 15, targeted: false, unlock: 1,
    desc: 'High-speed gunboats circle-strafe enemies and scoop salvage.' },
  sonar:   { id: 'sonar', name: 'Abyss', full: 'Abyss Sonar Pulse', cost: 18, cd: 11, targeted: false, unlock: 2,
    desc: 'Reveals stealth submarines for 9 seconds.' },
  cluster: { id: 'cluster', name: 'Monsoon', full: 'Monsoon Cluster Barrage', cost: 65, cd: 16, targeted: true, unlock: 3,
    desc: 'Seven missiles saturate a wide area from every island you hold.' },
  emp:     { id: 'emp', name: 'Leviathan', full: 'Leviathan EMP Shell', cost: 55, cd: 20, targeted: true, unlock: 5,
    desc: 'Disables ships for 4s and fries drones and missiles in the air.' }
};
const WEAPON_ORDER = ['missile', 'drones', 'boats', 'sonar', 'cluster', 'emp'];

const UPGRADES = [
  { id: 'turretDmg',  name: 'Railgun Capacitors',   desc: '+20% coastal turret damage',            base: 40, max: 5 },
  { id: 'turretRate', name: 'Autoloader',           desc: '+12% coastal turret fire rate',         base: 50, max: 5 },
  { id: 'missileDmg', name: 'Thermobaric Warheads', desc: '+20% missile damage, +8% blast radius',  base: 60, max: 5 },
  { id: 'droneCount', name: 'Hornet Hive',          desc: '+1 drone per swarm',                    base: 70, max: 4 },
  { id: 'powerRegen', name: 'Tidal Generators',     desc: '+15% power regeneration',               base: 55, max: 5 },
  { id: 'armor',      name: 'Composite Bastions',   desc: '-8% damage taken by your islands',      base: 80, max: 5 },
  { id: 'boats',      name: 'Marlin Squadron',      desc: '+1 interceptor per launch',             base: 90, max: 3 },
  { id: 'magnet',     name: 'Salvage Magnets',      desc: '+35% pickup radius, +10% salvage value',base: 45, max: 5 }
];

/* Enemy roster. len/wid are hull size in world units. */
const ENEMIES = {
  skiff:    { name: 'Raider Fireboat',      hp: 40,   speed: 88, len: 26,  wid: 9,  range: 0,   ram: 34, score: 50,   salvage: 3,  turn: 3.2 },
  gunboat:  { name: 'Viper Gunboat',        hp: 120,  speed: 50, len: 40,  wid: 13, range: 240, weapon: 'shell',   rate: 1.7, dmg: 7,  score: 120,  salvage: 6,  turn: 2.0 },
  corvette: { name: 'Stinger Corvette',     hp: 240,  speed: 38, len: 58,  wid: 16, range: 400, weapon: 'missile', rate: 4.6, dmg: 20, score: 260,  salvage: 12, turn: 1.4 },
  sub:      { name: 'Wraith Submarine',     hp: 180,  speed: 32, len: 54,  wid: 11, range: 330, weapon: 'torpedo', rate: 5.5, dmg: 28, score: 320,  salvage: 15, turn: 1.2, stealth: true },
  carrier:  { name: 'Hive Hovercarrier',    hp: 300,  speed: 30, len: 62,  wid: 26, range: 470, weapon: 'launch',  rate: 6.5, dmg: 11, score: 380,  salvage: 18, turn: 1.2 },
  frigate:  { name: 'Bastion Frigate',      hp: 650,  speed: 26, len: 86,  wid: 20, range: 430, weapon: 'frigate', rate: 2.2, dmg: 9,  score: 650,  salvage: 30, turn: 0.9 },
  boss:     { name: 'LEVIATHAN Dreadnought',hp: 3800, speed: 14, len: 190, wid: 46, range: 520, weapon: 'boss',    rate: 1.8, dmg: 8, score: 6000, salvage: 150,turn: 0.35, boss: true }
};

/* Campaign. Wave entry: [type, count, interval(s), edge('N','E','S','W','any'), startDelay(s)] */
const LEVELS = [
  { name: 'Coral Gate', sub: 'Home atoll', env: { night: 0, dusk: 0, storm: 0 }, map: { x: 14, y: 70 },
    brief: 'Raiders are probing our home atoll. TAP THE SEA to fire Trident missiles. Launch Hornet drones to hunt fast boats. Tap floating salvage before it sinks.',
    islands: [ { x: 800, y: 480, r: 80, hq: true }, { x: 520, y: 360, r: 46 } ],
    waves: [
      [ ['skiff', 5, 1.4, 'E'] ],
      [ ['skiff', 6, 1.0, 'W'], ['gunboat', 2, 3, 'E', 2] ],
      [ ['gunboat', 4, 2.5, 'any'], ['skiff', 8, 0.8, 'any', 3] ]
    ] },
  { name: 'Saltglass Shoals', sub: 'First conquest', env: { night: 0, dusk: 0.2, storm: 0 }, map: { x: 27, y: 52 },
    brief: 'The enemy holds a fortress island in the north-east. Destroy its bastion to CAPTURE it — its guns will then fight for you. Marlin interceptors are online.',
    islands: [ { x: 760, y: 520, r: 78, hq: true }, { x: 1010, y: 650, r: 44 }, { x: 1290, y: 250, r: 54, enemy: true, hp: 650 } ],
    waves: [
      [ ['skiff', 6, 1.0, 'S'], ['gunboat', 2, 3, 'W', 1] ],
      [ ['corvette', 2, 6, 'E'], ['skiff', 6, 0.9, 'W', 3] ],
      [ ['gunboat', 5, 2.0, 'any'], ['corvette', 2, 5, 'N', 4], ['skiff', 6, 0.7, 'S', 6] ]
    ] },
  { name: "Kraken's Rest", sub: 'Silent hunters', env: { night: 0.15, dusk: 0.85, storm: 0 }, map: { x: 40, y: 72 },
    brief: 'Sonar contacts. Wraith submarines are invisible to turrets and drones until you fire an ABYSS SONAR pulse. Missiles still hit them blind.',
    islands: [ { x: 820, y: 450, r: 80, hq: true }, { x: 560, y: 640, r: 44 }, { x: 1080, y: 300, r: 44 } ],
    waves: [
      [ ['gunboat', 4, 2, 'E'], ['sub', 1, 1, 'W', 4] ],
      [ ['sub', 3, 4, 'any'], ['skiff', 8, 0.8, 'any', 2] ],
      [ ['corvette', 3, 4, 'N'], ['sub', 3, 3, 'S', 3], ['gunboat', 4, 2, 'E', 5] ]
    ] },
  { name: 'Ember Reef', sub: 'Night assault', env: { night: 0.85, dusk: 0, storm: 0 }, map: { x: 52, y: 46 },
    brief: 'Night raid. Hive Hovercarriers launch attack drones — your coastal turrets will shoot them down automatically. Monsoon cluster barrage unlocked.',
    islands: [ { x: 780, y: 470, r: 80, hq: true }, { x: 1050, y: 560, r: 46 }, { x: 330, y: 230, r: 52, enemy: true, hp: 800 } ],
    waves: [
      [ ['carrier', 1, 1, 'E'], ['skiff', 8, 0.7, 'any', 1] ],
      [ ['gunboat', 6, 1.5, 'any'], ['carrier', 2, 6, 'N', 3] ],
      [ ['corvette', 3, 3, 'E'], ['sub', 2, 3, 'W', 2], ['carrier', 2, 5, 'S', 5] ],
      [ ['skiff', 14, 0.45, 'any'], ['gunboat', 4, 2, 'any', 3] ]
    ] },
  { name: 'Monsoon Straits', sub: 'Storm front', env: { night: 0.3, dusk: 0, storm: 0.9 }, map: { x: 64, y: 66 },
    brief: 'A monsoon rolls in. Heavy seas, lightning and reduced turret range. Use the storm: enemy formations bunch up in the swell.',
    islands: [ { x: 820, y: 460, r: 80, hq: true }, { x: 560, y: 300, r: 44 }, { x: 600, y: 680, r: 44 }, { x: 1250, y: 680, r: 50, enemy: true, hp: 900 } ],
    waves: [
      [ ['gunboat', 5, 1.6, 'E'], ['skiff', 8, 0.6, 'N', 2] ],
      [ ['corvette', 3, 3, 'any'], ['sub', 3, 3, 'any', 3] ],
      [ ['carrier', 2, 4, 'E'], ['gunboat', 6, 1.2, 'W', 2], ['skiff', 10, 0.5, 'S', 6] ],
      [ ['corvette', 4, 2.5, 'N'], ['sub', 3, 2, 'S', 4] ]
    ] },
  { name: 'Iron Atoll', sub: 'Heavy fleet', env: { night: 0, dusk: 0.45, storm: 0.15 }, map: { x: 74, y: 40 },
    brief: 'Bastion Frigates lead the enemy battle group, guarded by two fortress islands. The Leviathan EMP shell is ready — stun the line, then break it.',
    islands: [ { x: 700, y: 520, r: 80, hq: true }, { x: 460, y: 700, r: 44 }, { x: 1180, y: 220, r: 52, enemy: true, hp: 900 }, { x: 1330, y: 640, r: 52, enemy: true, hp: 900 } ],
    waves: [
      [ ['frigate', 1, 1, 'E'], ['gunboat', 5, 1.5, 'any', 2] ],
      [ ['corvette', 3, 3, 'N'], ['carrier', 2, 5, 'S', 2], ['skiff', 10, 0.5, 'W', 4] ],
      [ ['frigate', 2, 8, 'E'], ['sub', 3, 3, 'any', 3] ],
      [ ['frigate', 1, 1, 'N'], ['frigate', 1, 1, 'S', 2], ['corvette', 4, 2, 'E', 4], ['skiff', 12, 0.4, 'any', 6] ]
    ] },
  { name: 'The Maelstrom', sub: 'Eye of the storm', env: { night: 0.75, dusk: 0, storm: 1.0 }, map: { x: 85, y: 62 },
    brief: 'Night and storm together. Everything they have left is coming through the Maelstrom. Hold every island.',
    islands: [ { x: 800, y: 450, r: 82, hq: true }, { x: 520, y: 260, r: 44 }, { x: 520, y: 650, r: 44 }, { x: 1080, y: 260, r: 44 }, { x: 1080, y: 650, r: 44 } ],
    waves: [
      [ ['skiff', 16, 0.4, 'any'], ['gunboat', 6, 1.2, 'any', 2] ],
      [ ['sub', 5, 2, 'any'], ['corvette', 4, 2.5, 'any', 3] ],
      [ ['carrier', 3, 4, 'any'], ['frigate', 2, 6, 'E', 3] ],
      [ ['frigate', 2, 5, 'W'], ['corvette', 5, 2, 'any', 2], ['sub', 4, 2, 'any', 4], ['skiff', 16, 0.35, 'any', 6] ]
    ] },
  { name: 'Leviathan Deep', sub: 'Final battle', env: { night: 0.25, dusk: 0.9, storm: 0.35 }, map: { x: 93, y: 30 },
    brief: 'The LEVIATHAN Dreadnought — a floating fortress — leads the last fleet. Break it and the ocean is ours.',
    islands: [ { x: 560, y: 480, r: 82, hq: true }, { x: 330, y: 260, r: 46 }, { x: 360, y: 720, r: 46 }, { x: 900, y: 230, r: 50, enemy: true, hp: 1000 }, { x: 960, y: 720, r: 50, enemy: true, hp: 1000 } ],
    waves: [
      [ ['gunboat', 6, 1.2, 'E'], ['corvette', 3, 3, 'E', 2] ],
      [ ['frigate', 2, 4, 'E'], ['sub', 4, 2, 'any', 2], ['carrier', 2, 4, 'any', 4] ],
      [ ['boss', 1, 1, 'E'], ['skiff', 12, 0.6, 'any', 4], ['corvette', 4, 4, 'any', 8], ['gunboat', 6, 2, 'any', 14] ]
    ] }
];
