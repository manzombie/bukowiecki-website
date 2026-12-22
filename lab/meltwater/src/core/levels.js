/* levels.js — ten stretches of river, glacier to sea.
 * pool: spawn pattern weights · gap: metres between patterns · boss: the modules bolted to the dam. */

const T = (dx, ds, hp = 26) => ({ k: "turret", dx, ds, hp }), S = (dx, ds, hp = 40) => ({ k: "spinner", dx, ds, hp }), L = (dx, ds, hp = 44) => ({ k: "laser", dx, ds, hp }), H = (dx, ds, hp = 46) => ({ k: "hatch", dx, ds, hp });

export const LEVELS = [
  { id: "glacier", name: "Glacier Gate", line: "Where the river wakes.", seed: 11, len: 820, speed: 15, width: 14, vary: 2.5, bend: [9, 2], gap: 30,
    feats: [["island", 0.34, 90, 4], ["narrow", 0.66, 60, 9.5]],
    pool: { nippers: 5, floes: 4, wasps: 3 }, boss: { name: "THE STOPCOCK", core: 110, mods: [T(-11, 0), T(11, 0)] } },
  { id: "pines", name: "Pinewall", line: "They cut the forest to feed the dam.", seed: 23, len: 900, speed: 16, width: 13, vary: 3, bend: [13, 3], gap: 28,
    feats: [["island", 0.2, 110, 5], ["narrow", 0.48, 70, 8.5], ["island", 0.72, 90, 4]],
    pool: { nippers: 4, wasps: 4, guns: 4, floes: 2, buoys: 2 }, boss: { name: "TIMBERJACK", core: 150, mods: [T(-14, 0), S(0, -2), T(14, 0)] } },
  { id: "delta", name: "Mossback Delta", line: "Slow water. Fast teeth.", seed: 37, len: 940, speed: 16, width: 16, vary: 4, bend: [12, 4], gap: 27,
    feats: [["island", 0.12, 120, 7], ["island", 0.4, 130, 8], ["island", 0.74, 110, 6]],
    pool: { lamprey: 4, buoys: 4, sawfish: 4, wasps: 3, nippers: 2 }, boss: { name: "THE BLOAT", core: 180, mods: [H(-13, 0), S(0, -3), H(13, 0)] } },
  { id: "canyon", name: "Red Canyon", line: "Nowhere to go but through.", seed: 41, len: 1000, speed: 19, width: 11, vary: 2.5, bend: [17, 4], gap: 28,
    feats: [["narrow", 0.15, 80, 7], ["lake", 0.38, 80, 20], ["narrow", 0.58, 100, 6.8], ["island", 0.8, 90, 4]],
    pool: { guns: 5, sawfish: 4, wasps: 4, barge: 3, gate: 2 }, boss: { name: "ROCKJAW", core: 210, mods: [L(-15, 0), T(-6, -1), T(6, -1), L(15, 0)] } },
  { id: "storm", name: "Storm Reach", line: "Count the seconds after the flash.", seed: 59, len: 1020, speed: 18, width: 14, vary: 4, bend: [15, 5], gap: 25,
    feats: [["island", 0.22, 110, 5], ["narrow", 0.5, 70, 7.5], ["lake", 0.7, 120, 21]],
    pool: { wasps: 5, spinner: 3, barge: 3, buoys: 3, sawfish: 3, lamprey: 2 }, boss: { name: "STATIC MOTHER", core: 240, mods: [S(-13, 0), L(0, -2, 60), S(13, 0)] } },
  { id: "salt", name: "Salt Mirror", line: "The water remembers every colour.", seed: 67, len: 1040, speed: 20, width: 16, vary: 3, bend: [18, 3], gap: 25,
    feats: [["lake", 0.15, 120, 21], ["island", 0.42, 140, 9], ["island", 0.76, 90, 5]],
    pool: { carrier: 2, wasps: 5, spinner: 4, lamprey: 4, gate: 3, nippers: 2 }, boss: { name: "THE CRYSTALLINE", core: 270, mods: [S(-15, 0), H(-6, -2), H(6, -2), S(15, 0)] } },
  { id: "cinder", name: "Cinder Run", line: "Steam, stone and fire.", seed: 73, len: 1080, speed: 20, width: 12, vary: 3, bend: [16, 5], gap: 24,
    feats: [["narrow", 0.12, 90, 6.8], ["island", 0.34, 110, 5], ["narrow", 0.6, 110, 6.6], ["lake", 0.82, 70, 20]],
    pool: { floes: 4, sawfish: 4, guns: 4, barge: 3, buoys: 4, gate: 3 }, boss: { name: "FURNACE HEART", core: 310, mods: [L(-15, 0), H(-7, -1), S(0, -4, 60), H(7, -1), L(15, 0)] } },
  { id: "drowned", name: "Drowned City", line: "The lights never went out.", seed: 83, len: 1120, speed: 21, width: 13, vary: 3, bend: [15, 3], gap: 23,
    feats: [["island", 0.1, 90, 5], ["island", 0.32, 120, 7], ["narrow", 0.55, 80, 7], ["island", 0.76, 120, 6]],
    pool: { gate: 5, guns: 4, wasps: 5, spinner: 4, carrier: 2, sawfish: 3 }, boss: { name: "THE LANDLORD", core: 350, mods: [T(-16, 0, 36), L(-9, -1, 56), S(0, -4, 70), L(9, -1, 56), T(16, 0, 36)] } },
  { id: "rust", name: "Rustworks", line: "This is where they are made.", seed: 97, len: 1160, speed: 21, width: 12, vary: 2, bend: [13, 2], gap: 21,
    feats: [["narrow", 0.1, 90, 7], ["island", 0.28, 130, 6], ["narrow", 0.52, 100, 6.8], ["island", 0.74, 120, 7]],
    pool: { gate: 5, barge: 5, carrier: 3, guns: 5, buoys: 4, spinner: 3, lamprey: 3 }, boss: { name: "FOREMAN ZERO", core: 400, mods: [H(-16, 0, 60), T(-9, -2, 44), L(-3, -4, 70), L(3, -4, 70), T(9, -2, 44), H(16, 0, 60)] } },
  { id: "mouth", name: "The Mouth", line: "One wall left. Then the sea.", seed: 101, len: 1240, speed: 22, width: 16, vary: 4, bend: [18, 4], gap: 20,
    feats: [["island", 0.12, 130, 8], ["narrow", 0.34, 90, 7], ["lake", 0.52, 120, 21], ["island", 0.78, 130, 8]],
    pool: { carrier: 4, spinner: 5, lamprey: 4, barge: 4, wasps: 5, sawfish: 4, gate: 3, guns: 3 }, boss: { name: "THE INTAKE", core: 480, mods: [L(-17, 0, 70), S(-10, -3, 80), H(-4, -5, 70), H(4, -5, 70), S(10, -3, 80), L(17, 0, 70)] } },
];
