// Site-local pedestrian circuits shared by Westhaven and Drywell.
// A crossing belongs to the edge leaving its curb waypoint.
const point = ([x, z, crossing]) => ({ x, z, crossing });
const route = (id, points) => ({ id, points: points.map(point) });

export const TOWN_CROSSWALKS = [-40, 18, 66];
export const OUTER_WALK_X = 103;
export const PEDESTRIAN_PATHS = [
  route('west-storefronts', [[-65.1,-49.85],[-5.1,-49.85],[-5.1,-40],[-65.1,-40]]),
  route('east-storefronts', [[5.1,-49.85],[65.1,-49.85],[65.1,-40],[5.1,-40]]),
  route('west-houses', [[-65.1,60.15],[-5.1,60.15],[-5.1,66],[-65.1,66]]),
  route('east-houses', [[5.1,61.15],[65.1,61.15],[65.1,66],[5.1,66]]),
  route('west-water-office', [[-76.2,18],[-76.2,49.85],[-OUTER_WALK_X,49.85],[-OUTER_WALK_X,18]]),
  route('east-town-walk', [[76.2,18],[76.2,49.85],[OUTER_WALK_X,49.85],[OUTER_WALK_X,18]]),
  route('north-shop-crossing', [[-15,65],[-5.3,65,'marked'],[5.3,65],[15,65],[15,67.25],[5.3,67.25,'marked'],[-5.3,67.25],[-15,67.25]]),
  route('west-high-street', [[-76.4,-40,'marked'],[-65.2,-40],[-65.2,18,'marked'],[-76.4,18]]),
  route('east-high-street', [[65.4,-40,'marked'],[76.35,-40],[76.35,18,'marked'],[65.4,18]]),
  route('south-school-crossing', [[-5.8,-39.2,'marked'],[5.8,-39.2],[14,-39.2],[14,-40.75],[5.8,-40.75,'marked'],[-5.8,-40.75],[-14,-40.75],[-14,-39.2]]),
];

// Standing groups occupy small paved areas beside the through lanes.
export const TOWN_GROUPS = [[-92,-39.6,3],[-42,-38.2,4],[42,-38.2,2],[92,-39.6,3],[-42,20,3],[-92,20,2],[44,63.9,2]];
// Westhaven High (school/layout.js): students wait in pairs on the front lawns and in the courtyard, clear of the
// entrance, and walk loops of the front walk and the courtyard paving.
export const SCHOOL_FRONT = [[-9,-40],[9,-40],[-22,-30],[22,-31]];
export const SCHOOL_PATHS = [
  // up the front walk on the inside, round the courtyard, back down on the outside (no head-on meetings)
  route('west-school-walk', [[-1.2,-46],[-1.2,-13.2],[-5,-13.2],[-5,-30.5],[-2.5,-30.5],[-2.5,-46]]),
  route('east-school-walk', [[1.2,-46],[1.2,-13.2],[5,-13.2],[5,-30.5],[2.5,-30.5],[2.5,-46]]),
];
// Westhaven's downtown routes since the school took the central block: the storefront loops become the school's
// front sidewalk and the shops across the street (over the new school crossings at x ±7 and the corners).
const WESTHAVEN_ROUTES = {
  'west-storefronts': route('west-front-street', [[-63.6,-49.2],[-7.6,-49.2,'marked'],[-7.6,-60.8],[-63.4,-60.8,'marked']]),
  'east-storefronts': route('east-front-street', [[63.6,-49.2],[7.6,-49.2,'marked'],[7.6,-60.8],[63.4,-60.8,'marked']]),
  'south-school-crossing': route('school-gate-walk', [[-6,-49],[6,-49],[6,-49.9],[-6,-49.9]]),
};
export const WESTHAVEN_PATHS = PEDESTRIAN_PATHS.map(r => WESTHAVEN_ROUTES[r.id] || r);
// the circuits for a town: 0 Westhaven, 1 Drywell
export const pathsFor = i => i === 0 ? WESTHAVEN_PATHS : PEDESTRIAN_PATHS;

export const JAYWALK_PATHS = [
  route('west-midblock', [[-76.4,-26,'jaywalk'],[-65.2,-26],[-65.2,18,'marked'],[-76.4,18]]),
  route('east-midblock', [[76.35,-13,'jaywalk'],[65.4,-13],[65.4,-40,'marked'],[76.35,-40]]),
];

export function crossingIsClear(start, end, vehicles) {
  const acrossX = Math.abs(end.x - start.x) > Math.abs(end.z - start.z);
  const along = acrossX ? 'z' : 'x';
  const across = acrossX ? 'x' : 'z';
  const low = Math.min(start[across], end[across]);
  const high = Math.max(start[across], end[across]);
  return !vehicles.some(({ pos, vel }) => {
    if (!pos || pos[across] < low || pos[across] > high) return false;
    const gap = start[along] - pos[along];
    const approach = vel?.[along] ?? 0;
    if (Math.abs(gap) < 3.5) return true;
    return gap * approach > 0 && Math.abs(gap / approach) < 5;
  });
}
