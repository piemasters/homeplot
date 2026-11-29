// A: MapLibre's built-in distance from the pin to the area shape (as clipped into each tile).
export const distanceExpr = (pin, maxM) =>
  ['<=', ['distance', { type: 'Point', coordinates: pin }], maxM];

// B: plain arithmetic from the area's centre point, carried as tile attributes.
export const centroidExpr = ([lng, lat], maxM) => {
  const mLat = 111320;
  const mLng = mLat * Math.cos((lat * Math.PI) / 180);
  return ['<=',
    ['+',
      ['^', ['*', ['-', ['get', 'LONG'], lng], mLng], 2],
      ['^', ['*', ['-', ['get', 'LAT'], lat], mLat], 2]],
    maxM * maxM];
};
