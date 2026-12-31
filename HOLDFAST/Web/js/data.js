/* HOLDFAST — static game data. All gameplay code reads from here. */
(function () {
  'use strict';
  var HF = (window.HF = window.HF || {});

  HF.CONFIG = {
    VERSION: 1,
    SAVE_KEY: 'holdfast-save-v1',
    START_MINUTES: 7 * 60 + 10,
    START_DAY: 1,
    WORLD_W: 1400,
    WORLD_H: 900,
    ZOMBIE_HIT: 36,
    SUNSET: 19 * 60
  };

  HF.ITEMS = {
    food: { label: 'Food', short: 'FOOD' },
    meds: { label: 'Meds', short: 'MEDS' },
    parts: { label: 'Parts', short: 'PARTS' },
    fuel: { label: 'Fuel', short: 'FUEL' },
    ammo: { label: 'Ammo', short: 'AMMO', bundle: 4 }
  };

  HF.WEATHER = ['Fog', 'Drizzle', 'Overcast', 'Mist', 'Rain'];

  HF.ROLES = {
    scavenger: { name: 'Scavenger', trait: '+1 backpack slot' },
    mechanic: { name: 'Mechanic', trait: '+8 melee damage' },
    lookout: { name: 'Lookout', trait: '−30% movement noise' },
    nurse: { name: 'Nurse', trait: '+15 health from bandages' },
    driver: { name: 'Driver', trait: '−20% fuel use on the road' },
    builder: { name: 'Builder', trait: '−20% parts cost where assigned' }
  };

  HF.SURVIVORS = [
    { id: 'jonah', name: 'Jonah Mercer', initials: 'JM', role: 'scavenger', age: 34, color: '#6c7b58', accent: '#a3b47b' },
    { id: 'mara', name: 'Mara Vance', initials: 'MV', role: 'mechanic', age: 38, color: '#9a5b3c', accent: '#f0a63a', quote: '“She always said she would fix the gate tomorrow. Tomorrow is ours now.”' },
    { id: 'dev', name: 'Dev Patel', initials: 'DP', role: 'lookout', age: 29, color: '#4f6c82', accent: '#9abbd0', quote: '“He watched the treeline so nobody else had to.”' },
    { id: 'june', name: 'June Takahashi', initials: 'JT', role: 'nurse', age: 41, color: '#4f8275', accent: '#9fd3c2', quote: '“She patched everyone else first. Every single time.”' },
    { id: 'tommy', name: 'Tomas Reyes', initials: 'TR', role: 'driver', age: 27, color: '#8b7040', accent: '#e0b45f', quote: '“He knew every back road in the valley by heart.”' },
    { id: 'lena', name: 'Lena Okafor', initials: 'LO', role: 'builder', age: 45, color: '#7a5f86', accent: '#c7a7d6', quote: '“She built walls that outlived her. We will keep them standing.”' }
  ];

  HF.FACILITIES = {
    workshop: {
      name: 'Workshop', icon: 'wrench', desc: 'Repair gear. Press ammo.',
      maxLevel: 3,
      costs: { 2: { parts: 4, fuel: 1 }, 3: { parts: 7, fuel: 2 } }
    },
    garden: {
      name: 'Garden', icon: 'leaf', desc: 'Grow food for the community.',
      maxLevel: 3,
      costs: { 2: { parts: 3 }, 3: { parts: 5, fuel: 1 } }
    },
    infirmary: {
      name: 'Infirmary', icon: 'med', desc: 'Treat the hurt. Patch the wounded.',
      maxLevel: 3,
      costs: { 2: { parts: 4, meds: 2 }, 3: { parts: 6, meds: 3 } }
    },
    watchtower: {
      name: 'Watchtower', icon: 'eye', desc: 'Watch the treeline. Warn of raids.',
      maxLevel: 3,
      costs: { 2: { parts: 4, fuel: 1 }, 3: { parts: 6, fuel: 2 } }
    },
    garage: {
      name: 'Garage', icon: 'truck', desc: 'Keep the truck alive. Save fuel.',
      maxLevel: 3,
      costs: { 1: { parts: 5, fuel: 1 }, 2: { parts: 5, fuel: 1 }, 3: { parts: 7, fuel: 2 } }
    },
    kitchen: {
      name: 'Kitchen', icon: 'food', desc: 'Stretch every meal. Lift spirits.',
      maxLevel: 3,
      costs: { 1: { parts: 4, fuel: 1 }, 2: { parts: 5, fuel: 1 }, 3: { parts: 7, fuel: 2 } }
    }
  };

  HF.BASES = {
    motel: {
      id: 'motel', name: 'Holden Motel', kicker: 'Starter compound · Valley floor', beds: 6, level: 1,
      art: 'art/base_crop.jpg',
      facilityOrder: ['workshop', 'garden', 'infirmary', 'watchtower'],
      callouts: [
        { fac: 'workshop', left: 37.0, top: 48.7, side: 'right' },
        { fac: 'infirmary', left: 62.5, top: 52.7, side: 'right' },
        { fac: 'garden', left: 36.9, top: 80.9, side: 'right' },
        { fac: 'watchtower', left: 62.75, top: 27.8, side: 'left' }
      ],
      relocateTo: 'farm'
    },
    farm: {
      id: 'farm', name: 'Valley Farm', kicker: 'Farmstead compound · Valley ridge', beds: 8, level: 2,
      art: 'art/farm_crop.jpg',
      facilityOrder: ['workshop', 'garden', 'infirmary', 'watchtower', 'garage', 'kitchen'],
      callouts: [
        { fac: 'infirmary', left: 18.0, top: 59.0, side: 'right' },
        { fac: 'kitchen', left: 30.5, top: 49.0, side: 'left' },
        { fac: 'garden', left: 34.5, top: 75.0, side: 'right' },
        { fac: 'workshop', left: 58.5, top: 53.5, side: 'right' },
        { fac: 'garage', left: 66.0, top: 64.5, side: 'right' },
        { fac: 'watchtower', left: 10.5, top: 35.0, side: 'right' }
      ]
    }
  };

  HF.RELOCATE_COST = { parts: 8, fuel: 4 };

  HF.SITES = {
    diner: {
      id: 'diner', name: 'Rusty Spur Diner', short: 'DINER', route: 'Route 9 · Rusty Spur', km: 1.2,
      map: { x: 365, y: 330 }, danger: 1, threat: 'Low',
      sub: 'One infected by the pumps. Fog is hiding the road.',
      floor: '#49473c', floorAlt: '#3e3f37', ground: '#2f3b35', roadY: 700,
      truck: { x: 1128, y: 762, facing: -1 }, spawn: { x: 1050, y: 808 },
      floors: [
        { x: 300, y: 170, w: 640, h: 380, color: '#4a473c', label: 'RUSTY SPUR DINER' },
        { x: 812, y: 182, w: 128, h: 178, color: '#3d3b32', label: 'OFFICE' },
        { x: 340, y: 556, w: 520, h: 90, color: '#3b3c36' }
      ],
      walls: [
        { x: 300, y: 170, w: 652, h: 12 }, { x: 300, y: 170, w: 12, h: 392 },
        { x: 940, y: 170, w: 12, h: 392 }, { x: 300, y: 538, w: 300, h: 12 },
        { x: 696, y: 538, w: 256, h: 12 }, { x: 800, y: 170, w: 12, h: 205 },
        { x: 800, y: 372, w: 22, h: 12 }, { x: 884, y: 372, w: 56, h: 12 }
      ],
      mats: [{ x: 602, y: 538, w: 92, h: 16 }],
      windowDots: [{ x: 360, y: 186, w: 74, h: 5 }, { x: 470, y: 186, w: 74, h: 5 }, { x: 580, y: 186, w: 74, h: 5 }, { x: 300, y: 300, w: 5, h: 56 }, { x: 300, y: 410, w: 5, h: 50 }],
      solids: [{ x: 480, y: 300, w: 170, h: 28, kind: 'counter' }, { x: 365, y: 460, w: 86, h: 38, kind: 'booth' }, { x: 520, y: 460, w: 86, h: 38, kind: 'booth' }],
      props: [
        { kind: 'counter', x: 480, y: 300, w: 170, h: 28 }, { kind: 'booth', x: 365, y: 460, w: 86, h: 38 }, { kind: 'booth', x: 520, y: 460, w: 86, h: 38 },
        { kind: 'rug', x: 590, y: 505, w: 120, h: 36, color: '#6b4a35' }, { kind: 'sign', x: 690, y: 205, w: 88, h: 20, text: 'RUSTY SPUR' }
      ],
      containers: [
        { id: 'shelves', name: 'Shop shelves', x: 384, y: 292, w: 46, h: 28, kind: 'shelf', duration: 1.4, noise: 8, loot: [{ type: 'food', qty: 2 }, { type: 'parts', qty: 1 }] },
        { id: 'counter', name: 'Counter till', x: 686, y: 298, w: 42, h: 26, kind: 'counter', duration: 1.2, noise: 6, loot: [{ type: 'food', qty: 1 }, { type: 'ammo', qty: 4 }] },
        { id: 'office', name: 'Back office', x: 880, y: 262, w: 44, h: 28, kind: 'desk', duration: 1.8, noise: 6, loot: [{ type: 'meds', qty: 1 }] },
        { id: 'pump', name: 'Fuel pump', x: 1042, y: 500, w: 24, h: 34, kind: 'pump', duration: 2.2, noise: 14, loot: [{ type: 'fuel', qty: 2 }] }
      ],
      spawns: [
        { x: 660, y: 648, type: 'walker' }, { x: 1010, y: 446, type: 'walker' }, { x: 424, y: 520, type: 'walker' }
      ],
      decor: [
        { kind: 'puddle', x: 1120, y: 690, rx: 62, ry: 20 }, { kind: 'puddle', x: 980, y: 850, rx: 70, ry: 16 },
        { kind: 'puddle', x: 760, y: 660, rx: 42, ry: 12 }, { kind: 'puddle', x: 520, y: 790, rx: 80, ry: 18 }
      ],
      seed: 1107
    },
    pharmacy: {
      id: 'pharmacy', name: 'Millbrook Pharmacy', short: 'PHARMACY', route: 'Millbrook Road', km: 2.7,
      map: { x: 690, y: 210 }, danger: 2, threat: 'High',
      sub: 'Medicine for the infirmary. A runner on the lot.',
      floor: '#444940', ground: '#2d3934', roadY: 700,
      truck: { x: 1128, y: 762, facing: -1 }, spawn: { x: 1050, y: 808 },
      floors: [
        { x: 340, y: 160, w: 600, h: 400, color: '#474b43', label: 'MILLBROOK PHARMACY' },
        { x: 796, y: 172, w: 144, h: 214, color: '#3a3e37', label: 'STOCK ROOM' },
        { x: 380, y: 560, w: 520, h: 86, color: '#383b37' }
      ],
      walls: [
        { x: 340, y: 160, w: 612, h: 12 }, { x: 340, y: 160, w: 12, h: 412 }, { x: 940, y: 160, w: 12, h: 412 },
        { x: 340, y: 548, w: 250, h: 12 }, { x: 675, y: 548, w: 265, h: 12 },
        { x: 784, y: 160, w: 12, h: 250 }, { x: 784, y: 398, w: 28, h: 12 }, { x: 866, y: 398, w: 74, h: 12 }
      ],
      mats: [{ x: 592, y: 548, w: 82, h: 16 }],
      windowDots: [{ x: 400, y: 176, w: 82, h: 5 }, { x: 520, y: 176, w: 82, h: 5 }, { x: 640, y: 176, w: 82, h: 5 }, { x: 340, y: 280, w: 5, h: 60 }, { x: 340, y: 400, w: 5, h: 60 }],
      solids: [{ x: 640, y: 400, w: 170, h: 26, kind: 'counter' }, { x: 394, y: 470, w: 118, h: 28, kind: 'bench' }],
      props: [
        { kind: 'counter', x: 640, y: 400, w: 170, h: 26 }, { kind: 'bench', x: 394, y: 470, w: 118, h: 28 },
        { kind: 'rug', x: 584, y: 512, w: 100, h: 34, color: '#435247' }, { kind: 'shelves', x: 560, y: 210, w: 88, h: 24 },
        { kind: 'cross', x: 744, y: 214, w: 26, h: 26 }
      ],
      containers: [
        { id: 'shelves', name: 'Medicine shelves', x: 392, y: 282, w: 46, h: 28, kind: 'shelf', duration: 1.7, noise: 8, loot: [{ type: 'meds', qty: 2 }, { type: 'food', qty: 1 }] },
        { id: 'cooler', name: 'Cold case', x: 512, y: 212, w: 46, h: 28, kind: 'cooler', duration: 1.4, noise: 6, loot: [{ type: 'meds', qty: 1 }, { type: 'food', qty: 1 }] },
        { id: 'cabinet', name: 'Controlled cabinet', x: 866, y: 268, w: 42, h: 28, kind: 'cabinet', duration: 2.0, noise: 7, loot: [{ type: 'meds', qty: 2 }, { type: 'ammo', qty: 4 }] },
        { id: 'register', name: 'Counter till', x: 710, y: 392, w: 40, h: 24, kind: 'register', duration: 1.2, noise: 6, loot: [{ type: 'parts', qty: 1 }] }
      ],
      spawns: [
        { x: 560, y: 656, type: 'walker' }, { x: 590, y: 318, type: 'walker' }, { x: 884, y: 690, type: 'runner' }, { x: 428, y: 680, type: 'walker' }
      ],
      decor: [
        { kind: 'puddle', x: 1130, y: 682, rx: 60, ry: 18 }, { kind: 'puddle', x: 930, y: 838, rx: 74, ry: 16 },
        { kind: 'puddle', x: 700, y: 650, rx: 46, ry: 12 }, { kind: 'puddle', x: 470, y: 800, rx: 72, ry: 18 }
      ],
      seed: 2207
    },
    hardware: {
      id: 'hardware', name: 'Miller Hardware', short: 'HARDWARE', route: 'Millbrook · Quarry Road', km: 3.1,
      map: { x: 832, y: 430 }, danger: 3, threat: 'Severe',
      sub: 'Parts and fuel. A brute guards the yard.',
      floor: '#45433b', ground: '#2c3832', roadY: 700,
      truck: { x: 1128, y: 762, facing: -1 }, spawn: { x: 1050, y: 808 },
      floors: [
        { x: 300, y: 180, w: 680, h: 400, color: '#47443b', label: 'MILLER HARDWARE' },
        { x: 1040, y: 300, w: 220, h: 300, color: '#3b3d37', label: 'LUMBER YARD' }
      ],
      walls: [
        { x: 300, y: 180, w: 692, h: 12 }, { x: 300, y: 180, w: 12, h: 412 }, { x: 980, y: 180, w: 12, h: 412 },
        { x: 300, y: 568, w: 330, h: 12 }, { x: 780, y: 568, w: 212, h: 12 }
      ],
      mats: [{ x: 634, y: 568, w: 142, h: 16 }],
      windowDots: [{ x: 350, y: 196, w: 90, h: 5 }, { x: 470, y: 196, w: 90, h: 5 }, { x: 590, y: 196, w: 90, h: 5 }, { x: 300, y: 290, w: 5, h: 60 }, { x: 980, y: 320, w: 5, h: 70 }],
      solids: [
        { x: 370, y: 262, w: 170, h: 22, kind: 'rack' }, { x: 690, y: 262, w: 170, h: 22, kind: 'rack' },
        { x: 370, y: 452, w: 150, h: 22, kind: 'rack' }
      ],
      props: [
        { kind: 'rack', x: 370, y: 262, w: 170, h: 22 }, { kind: 'rack', x: 690, y: 262, w: 170, h: 22 }, { kind: 'rack', x: 370, y: 452, w: 150, h: 22 },
        { kind: 'barrel', x: 910, y: 268 }, { kind: 'barrel', x: 942, y: 286 }, { kind: 'pallet', x: 1056, y: 330, w: 66, h: 44 },
        { kind: 'pallet', x: 1142, y: 360, w: 66, h: 44 }, { kind: 'rug', x: 648, y: 596, w: 110, h: 24, color: '#5e5140' }
      ],
      containers: [
        { id: 'toolcrib', name: 'Tool crib', x: 470, y: 326, w: 44, h: 28, kind: 'crate', duration: 1.8, noise: 8, loot: [{ type: 'parts', qty: 2 }, { type: 'fuel', qty: 1 }] },
        { id: 'pallet', name: 'Parts pallet', x: 760, y: 332, w: 48, h: 30, kind: 'pallet', duration: 1.6, noise: 9, loot: [{ type: 'parts', qty: 3 }] },
        { id: 'fuelcage', name: 'Fuel cage', x: 872, y: 496, w: 50, h: 32, kind: 'cage', duration: 2.1, noise: 12, loot: [{ type: 'fuel', qty: 2 }, { type: 'parts', qty: 2 }] },
        { id: 'locker', name: 'Office locker', x: 560, y: 510, w: 40, h: 28, kind: 'cabinet', duration: 1.3, noise: 5, loot: [{ type: 'parts', qty: 1 }, { type: 'ammo', qty: 4 }] }
      ],
      spawns: [
        { x: 700, y: 672, type: 'runner' }, { x: 426, y: 668, type: 'walker' }, { x: 910, y: 676, type: 'walker' },
        { x: 640, y: 492, type: 'brute' }, { x: 680, y: 372, type: 'walker' }
      ],
      decor: [
        { kind: 'puddle', x: 1110, y: 690, rx: 66, ry: 20 }, { kind: 'puddle', x: 900, y: 846, rx: 76, ry: 16 },
        { kind: 'puddle', x: 760, y: 650, rx: 52, ry: 13 }, { kind: 'puddle', x: 460, y: 792, rx: 82, ry: 18 }
      ],
      seed: 3307
    },
    gas: {
      id: 'gas', name: 'Route 9 Gas & Go', short: 'GAS & GO', route: 'Route 9 · Mile 4', km: 1.6,
      map: { x: 555, y: 505 }, danger: 2, threat: 'Moderate',
      sub: 'Fuel pumps and snacks. Watch the canopy.',
      floor: '#44463e', ground: '#2e3a34', roadY: 700,
      truck: { x: 1128, y: 762, facing: -1 }, spawn: { x: 1050, y: 808 },
      floors: [
        { x: 330, y: 180, w: 320, h: 220, color: '#46473e', label: 'GAS & GO' },
        { x: 700, y: 240, w: 360, h: 260, color: '#3d403c', label: 'FUEL CANOPY' },
        { x: 350, y: 556, w: 540, h: 84, color: '#393c38' }
      ],
      walls: [
        { x: 330, y: 180, w: 332, h: 12 }, { x: 330, y: 180, w: 12, h: 232 }, { x: 650, y: 180, w: 12, h: 232 },
        { x: 330, y: 388, w: 110, h: 12 }, { x: 530, y: 388, w: 132, h: 12 }
      ],
      mats: [{ x: 440, y: 388, w: 90, h: 16 }],
      windowDots: [{ x: 360, y: 196, w: 70, h: 5 }, { x: 460, y: 196, w: 70, h: 5 }, { x: 560, y: 196, w: 60, h: 5 }],
      solids: [
        { x: 700, y: 240, w: 18, h: 18, kind: 'pillar' }, { x: 1042, y: 240, w: 18, h: 18, kind: 'pillar' },
        { x: 700, y: 482, w: 18, h: 18, kind: 'pillar' }, { x: 1042, y: 482, w: 18, h: 18, kind: 'pillar' }
      ],
      props: [
        { kind: 'pillar', x: 700, y: 240, w: 18, h: 18 }, { kind: 'pillar', x: 1042, y: 240, w: 18, h: 18 },
        { kind: 'pillar', x: 700, y: 482, w: 18, h: 18 }, { kind: 'pillar', x: 1042, y: 482, w: 18, h: 18 },
        { kind: 'canopyStripe', x: 718, y: 258, w: 306, h: 8 }, { kind: 'canopyStripe', x: 718, y: 474, w: 306, h: 8 },
        { kind: 'air', x: 360, y: 440, w: 34, h: 26 }, { kind: 'barrel', x: 1040, y: 544 }, { kind: 'barrel', x: 1070, y: 552 },
        { kind: 'rug', x: 440, y: 354, w: 100, h: 26, color: '#534b3e' }
      ],
      containers: [
        { id: 'cooler', name: 'Cooler', x: 384, y: 242, w: 46, h: 28, kind: 'cooler', duration: 1.4, noise: 6, loot: [{ type: 'food', qty: 2 }, { type: 'meds', qty: 1 }] },
        { id: 'shelves', name: 'Snack shelves', x: 566, y: 248, w: 46, h: 28, kind: 'shelf', duration: 1.3, noise: 8, loot: [{ type: 'food', qty: 1 }, { type: 'parts', qty: 1 }] },
        { id: 'pump1', name: 'Pump one', x: 770, y: 352, w: 24, h: 36, kind: 'pump', duration: 2.2, noise: 14, loot: [{ type: 'fuel', qty: 3 }] },
        { id: 'pump2', name: 'Pump two', x: 936, y: 352, w: 24, h: 36, kind: 'pump', duration: 2.2, noise: 14, loot: [{ type: 'fuel', qty: 3 }] }
      ],
      spawns: [
        { x: 650, y: 640, type: 'walker' }, { x: 760, y: 520, type: 'walker' }, { x: 996, y: 452, type: 'walker' }, { x: 486, y: 672, type: 'runner' }
      ],
      decor: [
        { kind: 'puddle', x: 1110, y: 690, rx: 64, ry: 20 }, { kind: 'puddle', x: 880, y: 846, rx: 76, ry: 16 },
        { kind: 'puddle', x: 700, y: 640, rx: 52, ry: 13 }, { kind: 'puddle', x: 450, y: 790, rx: 82, ry: 18 }
      ],
      seed: 4407
    }
  };

  HF.SITE_ORDER = ['diner', 'gas', 'pharmacy', 'hardware'];

  HF.ZOMBIES = {
    walker: { name: 'Infected', hp: 50, speed: 48, chase: 62, damage: 8, sight: 180, r: 13, color: '#657064', shirt: '#4c4b43', xp: 1 },
    runner: { name: 'Runner', hp: 34, speed: 64, chase: 104, damage: 6, sight: 215, r: 12, color: '#7e806f', shirt: '#5d4038', xp: 2 },
    brute: { name: 'Brute', hp: 125, speed: 38, chase: 50, damage: 16, sight: 170, r: 18, color: '#767a66', shirt: '#3b433c', xp: 4 }
  };

  HF.LEVEL_THRESHOLDS = [0, 4, 10];
})();
