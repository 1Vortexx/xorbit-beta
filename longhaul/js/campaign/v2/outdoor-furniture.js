import * as THREE from 'three';
import { box, M } from '../mesh.js';
import { finish } from './building-materials.js';

export const SCHOOL_COURTYARD = [7.85, -17.3, 6.2, 6.6]; // x, z, width, depth in school coordinates
export const PUBLIC_BENCHES = [[-57, -37], [57, -37], [-57, 21], [57, 21]];
const TIMBER = [0x85654a, 0x957251, 0x8f6d50, 0xa27d59];
const STONE = [0xb4a998, 0xb0a28e, 0xb8ad9b, 0xaaa193];

function mount(world, site, x, z, name) {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(site.x + x, site.y, site.z + z);
  world.group.add(group);
  return group;
}

function frame(group) {
  const steel = finish('metal', 0x535d55);
  const hardware = finish('metal', 0xa09f91);
  const block = (name, w, h, d, material, x, y, z) => {
    const mesh = box(group, w, h, d, material, x, y, z);
    mesh.name = name;
    return mesh;
  };
  const plank = (name, w, h, d, x, y, z, tone) =>
    block(name, w, h, d, finish('plank', TIMBER[tone % TIMBER.length]), x, y, z);
  const footing = (x, z, w = .24, d = .23) => {
    block('Concrete footing', w + .08, .047, d + .08, finish('concrete', 0xa69a86), x, .025, z);
    block('Steel base plate', w, .02, d, steel, x, .055, z);
  };
  const bolt = (x, y, z) => {
    const head = block('Carriage bolt', .022, .009, .022, hardware, x, y, z);
    head.rotation.y = Math.PI / 4;
  };
  return { block, plank, footing, bolt, steel };
}

export function picnicTable(world, table) {
  const f = frame(table);
  const { x, y, z } = table.position;
  const centre = -.7, depth = 1.28, length = 4.2, top = .84;
  const seats = [-2.2, .8];
  const solid = (w, d, localX, localZ, bottom, height) =>
    world.solid(x + localX, z + localZ, w, d, y + bottom, y + height);

  for (let i = 0; i < 5; i++) {
    f.plank('Picnic tabletop plank', length, .09, depth / 5 - .012, 0, top - .045, centre + depth * ((i + .5) / 5 - .5), i);
  }
  solid(length, depth, 0, centre, top - .09, top);

  for (const end of [-1.73, 1.73]) {
    // Each trestle meets the tabletop through a transverse rail. The splayed
    // legs land on anchored plates, with a tie spanning the two uprights.
    f.block('Tabletop mounting rail', .16, .085, 1.21, f.steel, end, .716, centre);
    f.block('Trestle crossbar', .12, .072, 1.00, f.steel, end, .34, centre);
    solid(.13, 1.00, end, centre, .304, .376);
    for (const side of [-1, 1]) {
      const foot = centre + side * .54, shoulder = centre + side * .31;
      const rise = .68, run = shoulder - foot;
      const leg = f.block('Splayed table leg', .135, Math.hypot(rise, run), .12, f.steel,
        end, .06 + rise / 2, (foot + shoulder) / 2);
      leg.rotation.x = Math.atan2(run, rise);
      f.footing(end, foot);
      f.bolt(end - .095, .07, foot);
      f.bolt(end + .095, .07, foot);
      solid(.22, Math.abs(run) + .13, end, (foot + shoulder) / 2, 0, top - .09);
    }
    for (let i = -2; i <= 2; i++) f.bolt(end, top + .001, centre + i * depth / 5);
  }
  f.block('Longitudinal table brace', 3.46, .07, .085, f.steel, 0, .34, centre);
  solid(3.46, .085, 0, centre, .305, .375);

  for (const seat of seats) {
    for (const side of [-1, 1]) {
      f.plank('Picnic bench slat', length, .085, .262, 0, .5075, seat + side * .138, side + 2);
    }
    solid(length, .55, 0, seat, .465, .55);
    for (const end of [-1.69, 1.69]) {
      f.footing(end, seat, .24, .36);
      f.block('Picnic bench upright', .12, .402, .12, f.steel, end, .264, seat);
      f.block('Picnic bench mounting rail', .15, .065, .48, f.steel, end, .448, seat);
      for (const side of [-1, 1]) f.bolt(end, .551, seat + side * .138);
      solid(.24, .36, end, seat, 0, .465);
    }
  }

  const workbook = new THREE.Group();
  workbook.name = 'History notebook';
  workbook.position.set(-.82, top, centre + .14);
  workbook.rotation.y = -.18;
  table.add(workbook);
  const paper = M('outdoor:notebook-paper', 0xe5dac0), cover = M('outdoor:notebook-cover', 0x546c66);
  box(workbook, .29, .014, .218, cover, 0, .006, 0);
  box(workbook, .275, .018, .207, paper, .004, .019, 0);
  box(workbook, .025, .025, .214, cover, -.127, .019, 0);
  const ink = M('outdoor:notebook-lines', 0x9aab9f);
  for (let i = 0; i < 6; i++) box(workbook, .214, .0006, .0015, ink, .014, .028, -.073 + i * .024);
  const pencil = box(workbook, .145, .008, .008, M('outdoor:pencil', 0xc99a4e), .05, .034, .035);
  pencil.rotation.y = .38;
  box(workbook, .013, .008, .008, M('outdoor:pencil-eraser', 0x9d5d51), -.024, .034, .005);

  const cup = new THREE.Group();
  cup.name = 'Paper drink cup';
  cup.position.set(1.03, top, centre - .18);
  table.add(cup);
  const rim = M('outdoor:cup-lid', 0xc1b6a0);
  for (const [t, b, h, y, mat] of [[.043, .032, .12, .06, M('outdoor:cup', 0x7c8f82)], [.049, .046, .013, .122, rim]]) {
    const part = new THREE.Mesh(new THREE.CylinderGeometry(t, b, h, 14), mat);
    part.castShadow = part.receiveShadow = true;
    part.position.y = y;
    cup.add(part);
  }
}

export function parkBench(world, site, x, z, length = 2.5) {
  const group = mount(world, site, x, z, 'Public bench');
  const f = frame(group);
  f.block('Concrete bench pad', length + .34, .075, .94, finish('concrete', 0xaaa193), 0, -.0125, 0);
  for (let i = 0; i < 4; i++) f.plank('Seat slat', length, .075, .119, 0, .48, -.199 + i * .132, i);
  for (let i = 0; i < 3; i++) f.plank('Backrest slat', length, .113, .063, 0, .665 + i * .132, .218, i + 1);
  for (const x of [-length * .4, length * .4]) {
    for (const z of [-.17, .197]) {
      f.footing(x, z, .15, .15);
      f.block('Bench leg', .079, .40, .077, f.steel, x, .26, z);
    }
    f.block('Bench back upright', .077, .51, .076, f.steel, x, .71, .255);
    f.block('Seat support', .095, .06, .46, f.steel, x, .426, .005);
    for (let i = 0; i < 4; i++) f.bolt(x, .519, -.199 + i * .132);
  }
  world.solid(site.x + x, site.z + z, length, .56, site.y, site.y + .99);
}

export function litterBin(world, site, x, z) {
  const group = mount(world, site, x, z, 'Public litter bin');
  const { block, steel } = frame(group);
  const panel = finish('metal', 0x5a7059);
  const opening = M('outdoor:bin-interior', 0x292d2a);
  block('Anchored bin base', .53, .08, .49, steel, 0, .04, 0);
  block('Bin body', .49, .64, .45, panel, 0, .38, 0);
  block('Recessed bin opening', .40, .22, .35, opening, 0, .75, .03);
  for (const x of [-.217, .217]) block('Hood side panel', .055, .23, .46, panel, x, .76, 0);
  block('Bin rain hood', .53, .068, .51, panel, 0, .891, 0);
  block('Bin opening lip', .39, .028, .06, steel, 0, .695, -.213);
  const label = world.label(group, 'LITTER', 0, .57, -.227, .23, .07);
  label.name = 'Bin label';
  world.solid(site.x + x, site.z + z, .53, .51, site.y, site.y + .925);
}

export function schoolCourtyard(world, site) {
  const [x, z, w, d] = SCHOOL_COURTYARD;
  const group = mount(world, site, x, z, 'School courtyard');
  const bedding = finish('concrete', 0x9c9080);
  box(group, w, .08, d, bedding, 0, -.02, 0);
  for (let iz = 0; iz < 4; iz++) for (let ix = 0; ix < 4; ix++) {
    const paving = finish('concrete', STONE[(ix * 13 + iz * 7 + ix * iz) % STONE.length]);
    const tile = box(group, w / 4 - .019, .055, d / 4 - .019, paving,
      w * ((ix + .5) / 4 - .5), .013, d * ((iz + .5) / 4 - .5));
    tile.name = 'Courtyard paving slab';
  }
  litterBin(world, site, 10.57, -20.05);
}
