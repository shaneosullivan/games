import * as THREE from "three";
import {BALLOON, HEADLIGHTS} from "../config";

// The light that headlights throw on the town. Every lit material asks for it
// (render/lit.ts), a lamp at a time, and only close to them and at night. They
// have no shadows, which would need the town drawn again from each of them.

const vectors = (): Array<THREE.Vector4> =>
  Array.from({length: HEADLIGHTS.most}, () => new THREE.Vector4());

export const beams = {
  beamCount: {value: 0},
  /** Where each is, and how bright. */
  beamAt: {value: vectors()},
  /** Which way it shines, and how far it has spread a metre from it. */
  beamTo: {value: vectors()},
  /** A ball round all that they reach. */
  beamBall: {value: new THREE.Vector4()},
  /** A balloon with its burner lit, all of it shining like a lantern: where,
   *  and how bright. */
  burnAt: {value: new THREE.Vector4()},
};

export const BEAMS_PARS = /* glsl */ `
uniform int beamCount;
uniform vec4 beamAt[${HEADLIGHTS.most}];
uniform vec4 beamTo[${HEADLIGHTS.most}];
uniform vec4 beamBall;
uniform vec4 burnAt;
float beamsOn(vec3 spot, vec3 n) {
  float sum = 0.0;
  for (int i = 0; i < ${HEADLIGHTS.most}; i++) {
    if (i >= beamCount) break;
    vec3 way = spot - beamAt[i].xyz;
    float along = dot(way, beamTo[i].xyz);
    if (along < 0.02) continue;
    vec3 off = way - beamTo[i].xyz * along;
    // Flat, and cut off at the top so as not to dazzle anybody.
    off.y *= off.y > 0.0 ? ${HEADLIGHTS.above.toFixed(2)} : ${HEADLIGHTS.below.toFixed(2)};
    float wide = beamTo[i].w * along + 0.06;
    float in_ = 1.0 - dot(off, off) / (wide * wide);
    if (in_ <= 0.0) continue;
    float d2 = dot(way, way);
    // A road is lit from almost along it, and would hardly be at all.
    float faces = pow(max(1e-4, -dot(n, way) / sqrt(d2)), 0.38);
    sum += beamAt[i].w * in_ * in_ * faces / (1.0 + d2 / ${HEADLIGHTS.fades.toFixed(1)});
  }
  float far = distance(spot, beamBall.xyz) / beamBall.w;
  return sum * (1.0 - far * far);
}
`;

export const BEAMS = /* glsl */ `
if (beamCount > 0 && distance(vWorld, beamBall.xyz) < beamBall.w) {
  float lampLight = beamsOn(vWorld, inverseTransformDirection(normal, viewMatrix));
  reflectedLight.directDiffuse += lampLight * vec3(${HEADLIGHTS.colour.map(n => n.toFixed(2)).join(", ")}) * diffuseColor.rgb;
}
if (burnAt.w > 0.0) {
  vec3 way = burnAt.xyz - vWorld;
  float off = length(way) / ${BALLOON.lantern.reach.toFixed(1)};
  if (off < 1.0) {
    // It is wide, and so lights what is half turned from it as well.
    float faces = 0.5 + 0.5 * dot(inverseTransformDirection(normal, viewMatrix), normalize(way));
    float fades = 1.0 - off * off;
    reflectedLight.directDiffuse += burnAt.w * faces * fades * fades * vec3(${BALLOON.lantern.colour.map(n => n.toFixed(2)).join(", ")}) * diffuseColor.rgb;
  }
}
`;
