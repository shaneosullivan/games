import * as THREE from "three";

const START = "#elif defined( SHADOWMAP_TYPE_PCF_SOFT )";
const END = "#elif defined( SHADOWMAP_TYPE_VSM )";

/**
 * Soft edges to the shadows for half the work.
 *
 * Three's own reads the map twenty-five times for every pixel of the screen,
 * which is a good part of what an old tablet has to do. Nine, each counted by
 * how much of it the pixel covers, look the same.
 */
export function cheaperShadows(): void {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  const from = chunk.indexOf(START);
  const to = chunk.indexOf(END, from);
  if (from < 0 || to < 0) {
    // A different three. Its own will do.
    return;
  }
  const row = (y: number): string => {
    const read = (x: number): string =>
      `texture2DCompare( shadowMap, at + vec2( ${x}.0, ${y}.0 ) * texel, shadowCoord.z )`;
    return `( read0 * ( 1.0 - f.x ) + read1 + read2 * f.x )`
      .replace("read0", read(-1))
      .replace("read1", read(0))
      .replace("read2", read(1));
  };
  THREE.ShaderChunk.shadowmap_pars_fragment =
    chunk.slice(0, from) +
    `${START}
      vec2 texel = vec2( 1.0 ) / shadowMapSize;
      vec2 f = fract( shadowCoord.xy * shadowMapSize );
      vec2 at = shadowCoord.xy + ( 0.5 - f ) * texel;
      shadow = ( ${row(-1)} * ( 1.0 - f.y ) + ${row(0)} + ${row(1)} * f.y ) * 0.25;
    ` +
    chunk.slice(to);
}
