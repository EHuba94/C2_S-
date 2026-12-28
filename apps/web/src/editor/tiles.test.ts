import { expect, it } from 'vitest';
import { tilesIn } from './tiles';

const italy = { west: 10, south: 37, east: 20, north: 47 };

it('finds the tiles that cover an area', () => {
  expect(tilesIn(italy, 0)).toEqual([{ z: 0, x: 0, y: 0 }]);
  expect(tilesIn(italy, 4)).toEqual([
    { z: 4, x: 8, y: 5 },
    { z: 4, x: 8, y: 6 },
  ]);
  expect(tilesIn(italy, 9)).toHaveLength(300);
});

it('stays inside the world', () => {
  const world = { west: -180, south: -85, east: 180, north: 85 };
  expect(tilesIn(world, 2)).toHaveLength(16);
});
