/** Metres from a spot to the nearest wall of an outline; none if inside. */
export function ringDistance(
  c: ArrayLike<number>,
  x: number,
  z: number,
): number {
  let inside = false;
  let best = Infinity;
  const n = c.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = c[i * 2];
    const az = c[i * 2 + 1];
    const bx = c[j * 2];
    const bz = c[j * 2 + 1];
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) {
      inside = !inside;
    }
    const len2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
    const t = Math.min(
      1,
      Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / len2),
    );
    const dx = ax + (bx - ax) * t - x;
    const dz = az + (bz - az) * t - z;
    best = Math.min(best, dx * dx + dz * dz);
  }
  return inside ? 0 : Math.sqrt(best);
}
