// Long Haul extended campaign trailer. Poses are [x, y, z] in metres relative
// to the named campaign location or to the moving pickup.
import { openingShots } from '../../js/campaign/v2/direction.js';

// Keep the game's west-street turn, north crossing and east-street reveal as
// one shot. The trailer uses the playable part of the opening's crane path.
const townDuration = 26;
const townKeys = openingShots({ x: 0, y: 0, z: 0 })[0].keys
  .filter(({ t }) => t <= 75)
  .map(({ t, position, target, fov }) => [t * townDuration / 75, position, target, fov]);

export const shots = [
  {
    id: 'westhaven-dawn', seconds: townDuration, site: 'school', hour: [6.25, 7.85],
    keys: townKeys,
    fadeIn: 1.2,
    captions: [
      { kicker: 'X-ORBIT STUDIOS', line: 'Long before the evacuation.', from: 1.4, until: 7.2 },
      { kicker: 'WESTHAVEN / 2085', line: 'Before the dust.', from: 13.2, until: 20.2 },
    ],
  },
  {
    id: 'westhaven-high', seconds: 8, site: 'school', hour: 7.85, setup: 'front doors',
    keys: [
      [0, [-13, 2.9, -31.5], [0, 2.55, -11], 47],
      [4, [-7, 2.2, -24], [-.12, 2.05, -9], 46],
      [8, [-2.2, 1.9, -16.6], [-.15, 1.85, -7.6], 44],
    ],
  },
  {
    id: 'the-window-seat', seconds: 8, site: 'school', hour: 8.05, scene: 'P01.A',
    keys: [
      [0, [-7.6, 1.65, -2.45], [-10.55, 1.12, -4.69], 46],
      [4.3, [-8.1, 1.58, -2.95], [-10.64, 1.17, -4.74], 44],
      [8, [-8.75, 1.48, -3.45], [-10.68, 1.18, -4.79], 42],
    ],
    captions: [{ kicker: 'THE WAY BACK', line: 'It started with a friend.', from: 1.6, until: 7.3 }],
  },
  {
    id: 'the-crew', seconds: 8, site: 'school', hour: 10.3, scene: 'P01.B', fadeOut: .7,
    keys: [
      [0, [12.15, 2.1, -13.3], [6.75, 1.06, -17.55], 47],
      [4.2, [11.4, 1.92, -13.65], [6.8, 1.13, -17.7], 45],
      [8, [10.65, 1.7, -14.12], [6.8, 1.16, -17.7], 43],
    ],
  },
  {
    id: 'what-we-signed', seconds: 9, site: 'depot', hour: 16.1, scene: 'P02.C', fadeIn: .7,
    keys: [
      [0, [3.25, 2.05, -4.55], [-3.72, 1.35, 1.85], 47],
      [4.8, [2.1, 1.91, -4.05], [-3.8, 1.38, 2.08], 44],
      [9, [.8, 1.74, -3.8], [-3.85, 1.39, 2.1], 42],
    ],
    captions: [{ kicker: 'IN SERVICE / 2091', line: 'Grevyn knew what they were hiding.', from: 1.1, until: 7.9 }],
  },
  {
    id: 'no-crossing', seconds: 9, site: 'bridge', hour: [17.1, 17.7], setup: 'barrier', fadeOut: .9,
    keys: [
      [0, [-15.6, 4.35, -39.8], [-.85, 1.15, -7], 48],
      [4.3, [-11, 3.35, -32], [-.55, 1.13, -7.8], 46],
      [9, [-5.5, 2.45, -24], [.6, 1.12, -8.5], 44],
    ],
    captions: [{ kicker: 'THE EVACUATION', line: 'Then she vanished.', from: 1.3, until: 8.1 }],
  },
  {
    id: 'highway-nine', seconds: 25, site: 'pickup', hour: [17.7, 19.7],
    drive: { z: 1380, speed: 16, headlightsAt: 14 }, fill: ['#c7d6ff', .8],
    fadeIn: .8, fadeOut: 1.15, endCardAt: 17.3,
    keys: [
      [0, [10.3, 9.5, -20], [.1, .9, 7.6], 49],
      [5.5, [7.4, 4.65, -12.8], [.1, .54, 8.4], 48],
      [11.6, [4.35, 2.55, -9.5], [.1, .52, 9.6], 46],
      [16.4, [3.3, 2.55, -10.8], [.1, .58, 11], 46],
      [21, [4.15, 6.55, -19.4], [.4, 2.4, 21.4], 48],
      [25, [5.7, 13.3, -31], [.6, 6.25, 31], 50],
    ],
    captions: [{ kicker: 'FIVE YEARS LATER / 2096', line: 'A familiar voice calls him back.', from: 4.2, until: 12.7 }],
  },
];

export const duration = shots.reduce((seconds, shot) => seconds + shot.seconds, 0);
