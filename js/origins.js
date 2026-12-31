// Everything the page says about the Origins. The numbers come from Jeecore as of 24 December 2026.
// Only the primary ability and the passives are told here. `locked` is how many others there are.
export const ORIGINS = {
  nimbus: {
    name: 'Nimbus',
    locked: 1,
    line: 'Made of cloud. Hard to hit, easy to throw across a field.',
    abilities: [
      { icon: 'nimbus_primary', name: 'Dash', key: 'R', wait: '10 s', text: 'You turn into a cloud and shoot off wherever you look, up included. Nothing can hurt you on the way.' },
    ],
    always: ['Sprinting stores up to three dodges, and each one cancels a hit', 'No fall damage, and sneaking in the air makes you float down'],
    cost: ['One heart less than everybody else', 'Knockback throws you three times as hard'],
  },
  dryad: {
    name: 'Dryad',
    locked: 1,
    line: 'The one your friends shout for when they are on two hearts.',
    abilities: [
      { icon: 'dryad_primary', name: 'Healing Fruit', key: 'R', wait: '30 s', text: 'Throw it and it bursts into a circle that heals everyone inside for ten seconds. It clears Poison and Wither too.' },
    ],
    always: ['Standing in the sun slowly fills your hunger', 'In a fight you drop spores, and whoever on your team picks one up gets two extra hearts', 'One hit in five on you hurts the attacker back'],
    cost: ['Your own hits are weaker', 'Fire hurts half again as much, blinds you and blocks your abilities'],
  },
  infernal: {
    name: 'Infernal',
    locked: 2,
    line: 'Walks through fire. Hates rain.',
    abilities: [
      { icon: 'infernal_primary', name: 'Smoke Form', key: 'R', wait: '3 s', text: 'Become smoke and swim through the air. Anything you brush past starts to wither.' },
    ],
    always: ['Fire, lava and explosions do nothing to you', 'You swing faster than the others'],
    cost: ['Water burns you, and it gets worse the longer you stay in', 'Rain does the same unless you wear a helmet'],
  },
  terragolem: {
    name: 'Terragolem',
    locked: 2,
    line: 'A walking wall with a laser. Runs on coal.',
    abilities: [
      { icon: 'terragolem_primary', name: 'Beam', key: 'R', wait: '5 s', text: 'Charge it for up to three seconds and let go. Wait too long and it stuns you instead.' },
    ],
    always: ['You take half damage and hit 30% harder', 'You cannot drown', 'Pick up smaller mobs and carry them off', 'A long fall ends in a shockwave'],
    cost: ['Food does nothing for you, only coal fills you up', 'A quarter slower on foot, and slower still when hot', 'Your swings take longer'],
  },
};

export const SHOTS = [
  ['meadow', 'A river valley, early in the morning'],
  ['workshop', 'Inside a copper workshop'],
  ['end', 'The End, once you get there'],
  ['manor', 'A manor on a floating slab of land'],
  ['cafe', 'A café somebody grew over'],
  ['towers', 'Copper towers at night'],
  ['clouds', 'Flying between the clouds'],
  ['geode', 'Crystals deep underground'],
  ['reef', 'Another corner of The End'],
  ['coast', 'Waves on the rocks at sunset'],
  ['forest', 'Old trees, very little light'],
];
