/* HOLDFAST — game data. Sites, roles, items, zombies, weather, config. */
(function () {
  'use strict';
  const HF = window.HF = window.HF || {};
  HF.CONFIG = {
    WORLD_W: 1280, WORLD_H: 960,
    TILE: 64,
    DAY_MINUTES: 420,
    NIGHT_FACTOR: 0.35,
    SITES: {
      diner: {
        id: 'diner', name: 'Rusty Spur Diner', sub: 'A roadside diner. Coffee, canned food, and a body or two.',
        spawn: { x: 640, y: 520 }, truck: { x: 640, y: 820, facing: 0 }, roadY: 760,
        floors: [{ x: 420, y: 120, w: 440, h: 420 }],
        walls: [
          { x: 420, y: 120, w: 440, h: 12 }, { x: 420, y: 528, w: 440, h: 12 },
          { x: 420, y: 120, w: 12, h: 420 }, { x: 848, y: 120, w: 12, h: 420 }
        ],
        solids: [{ x: 420, y: 120, w: 440, h: 420, kind: 'floor' }],
        mats: [{ x: 420, y: 420, w: 440, h: 108 }],
        props: [
          { kind: 'counter', x: 440, y: 140, w: 380, h: 30 },
          { kind: 'booth', x: 440, y: 380, w: 120, h: 50 },
          { kind: 'booth', x: 580, y: 380, w: 120, h: 50 },
          { kind: 'booth', x: 720, y: 380, w: 120, h: 50 },
          { kind: 'rug', x: 440, y: 200, w: 380, h: 200, color: '#5a4433' },
          { kind: 'sign', x: 640, y: 60, w: 120, h: 40 }
        ],
        containers: [
          { id: 'diner_counter', name: 'Counter', kind: 'counter', x: 520, y: 140, w: 200, h: 30, duration: 3.2, noise: 0.08 },
          { id: 'diner_shelf', name: 'Shelf', kind: 'shelf', x: 440, y: 280, w: 80, h: 60, duration: 2.4, noise: 0.06 },
          { id: 'diner_cooler', name: 'Cooler', kind: 'cooler', x: 800, y: 280, w: 60, h: 60, duration: 2.4, noise: 0.06 }
        ],
        spawns: [{ x: 200, y: 300, type: 'walker' }, { x: 1080, y: 300, type: 'runner' }],
        trees: [],
        decor: [],
        windowDots: [{ x: 420, y: 200, w: 4, h: 120 }, { x: 848, y: 200, w: 4, h: 120 }],
        seeds: 1
      }
    }
  };

  HF.ITEMS = {
    food: { label: 'Food', short: 'FOOD', icon: 'food' },
    meds: { label: 'Medicine', short: 'MEDS', icon: 'med' },
    parts: { label: 'Parts', short: 'PARTS', icon: 'wrench' },
    fuel: { label: 'Fuel', short: 'FUEL', icon: 'fuel' },
    ammo: { label: 'Ammo', short: 'AMMO', icon: 'ammo' }
  };

  HF.ZOMBIES = {
    walker: { name: 'Walker', hp: 80, speed: 68, sight: 260, chase: 105, damage: 12, xp: 8, r: 18 },
    runner: { name: 'Runner', hp: 50, speed: 130, sight: 280, chase: 175, damage: 10, xp: 12, r: 16 },
    brute: { name: 'Brute', hp: 160, speed: 50, sight: 220, chase: 85, damage: 18, xp: 22, r: 24 }
  };

  HF.ROLES = {
    scavenger: { name: 'Scavenger', color: '#66764f', hpMod: 1.0, stamMod: 1.0 },
    nurse: { name: 'Nurse', color: '#6b8a7a', hpMod: 1.1, stamMod: 1.0 },
    mechanic: { name: 'Mechanic', color: '#7a6a4f', hpMod: 1.0, stamMod: 1.1 },
    lookout: { name: 'Lookout', color: '#6a7a8a', hpMod: 1.0, stamMod: 1.1 }
  };

  HF.SITES = HF.CONFIG.SITES;
})();