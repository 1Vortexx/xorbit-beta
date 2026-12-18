import { boxSurface } from '../../surfaces.js';

const kinds = { plaster: 'stucco', plank: 'wood', tile: 'terrazzo' };

export function finish(kind, color) {
  return boxSurface(kinds[kind] ?? kind, color);
}
