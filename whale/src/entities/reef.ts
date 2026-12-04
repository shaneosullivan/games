import * as THREE from "three";
import type {Water} from "three/examples/jsm/objects/Water.js";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {ABYSS, REEF, WATER, WRECK} from "../config";
import {Rng} from "../core/rng";
import {makeSeaTop} from "../render/seaTop";
import {coralKinds, coralRock} from "./coral";
import {bladeMaterial, KELP_HEIGHT, kelpPlant, weedTuft} from "./flora";
import {shipwreck} from "./wreck";
import {
  causticTexture,
  driftCaustics,
  paint,
  shaftTexture,
  toonRamp,
} from "../render/materials";

const TAU = Math.PI * 2;

/**
 * The reef: the sea floor, everything growing on it, the surface overhead and
 * the light coming through it.
 *
 * The floor is a function first and a mesh second — `floorAt` is what the
 * whale, the coral, the fish and the camera all ask, and the mesh is only that
 * function sampled on a grid. Doing it the other way round (a mesh, then
 * raycasts against it to find out where the ground is) is how you end up with
 * a whale that swims through a sandbank on one frame in ten.
 */
export class Reef {
  readonly group = new THREE.Group();

  /** Where the run ends, in z. Everything is placed clear of it. */
  readonly finishZ = -(REEF.length - 90);

  /** Where the wreck lies, for anything that wants to keep away from it. */
  readonly wreckAt = new THREE.Vector3();

  /**
   * The deepest sea floor anywhere on the map.
   *
   * Measured rather than written down, because it is the sum of five terms —
   * the base, two rolls, a dune, a trench and the abyss — and what happens
   * where they all line up is not a number anybody would get right by
   * inspection. The depth slider's bottom is set from this, so it always
   * reaches the sea bed wherever you are.
   */
  readonly deepestFloor: number;

  /** The middle of the abyss. Everything about it is measured from here. */
  readonly abyssCentre = new THREE.Vector3(
    0,
    0,
    -(REEF.length - 90) * ABYSS.along,
  );

  private readonly caustics = causticTexture();
  private readonly surface: THREE.Mesh;
  /** The sea from above: see `render/seaTop`. */
  private readonly seaTop: Water;
  private readonly surfaceMat: THREE.MeshBasicMaterial;
  private readonly below = new THREE.Color(WATER.fromBelowColour);
  private readonly above = new THREE.Color(WATER.fromAboveColour);
  private readonly surfaceRest: Float32Array;
  private readonly weeds: THREE.InstancedMesh;
  private readonly kelp: THREE.InstancedMesh;
  /** Rest poses for the two things on the floor that move. Rebuilt into
   *  matrices every frame, so they have to be kept as well as drawn. */
  private readonly weedBase: Array<Planted> = [];
  private readonly kelpBase: Array<Planted> = [];
  /** The bunches everything grows in. See REEF.gardens. */
  private readonly gardens: Array<{x: number; z: number}> = [];
  /** How bright a sunbeam is with clear water over it. Everything else is a
   *  fraction of this — see the flicker in update(). */
  private readonly shaftBase = 0.34;
  private readonly shafts: THREE.Group;
  /**
   * The swell, worked out once.
   *
   * Every term here is fixed for the run, and the surface loop runs this over
   * three thousand vertices a frame — recomputing a wavenumber from a
   * wavelength three thousand times is the kind of thing that turns a cheap
   * effect into an expensive one.
   */
  private readonly swell = WATER.gerstner.map(w => {
    const k = TAU / w.length;
    return {
      k,
      dx: Math.sin(w.angle),
      dz: Math.cos(w.angle),
      height: w.height,
      // The horizontal shove, and the whole point of a Gerstner wave.
      //
      // A wave folds through itself once the shove reaches 1/k, so `steep` is
      // given as a fraction of that and the limit never has to be remembered
      // at the call site. Divided by the number of waves because they all add
      // up and it is the *total* that must stay under one — with four of them
      // summing to 2.9 unshared, the sea would have turned itself inside out.
      //
      // Written as `(steep / k) * (height * k)` first, which cancels the k and
      // leaves `steep * height` — a third of a unit of shove where fourteen
      // were wanted. Measured, the surface was still 49.9% above its own mean,
      // which is to say still a sine.
      pinch: w.steep / (k * WATER.gerstner.length),
      speed: Math.sqrt(9.8 * k) * w.speed,
    };
  });

  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly one = new THREE.Vector3();

  constructor(rng: Rng) {
    // Before anything is planted: the gardens are what everything else is
    // placed relative to.
    for (let i = 0; i < REEF.gardens; i++) {
      const along = (i + 0.5) / REEF.gardens;
      this.gardens.push({
        x: rng.range(-REEF.halfWidth, REEF.halfWidth) * 0.92,
        z: 20 + (this.finishZ - 60) * along + rng.range(-40, 40),
      });
    }

    // How deep it gets. Sampled across the whole lane on a coarse grid — ten
    // thousand-odd evaluations of a handful of sines, once, at startup.
    let deepest = 0;
    for (let z = 60; z >= this.finishZ - 40; z -= 6) {
      for (let x = -REEF.halfWidth; x <= REEF.halfWidth; x += 10) {
        const d = -this.floorAt(x, z);
        if (d > deepest) {
          deepest = d;
        }
      }
    }
    this.deepestFloor = deepest;

    // Where the wreck will lie, worked out before anything is planted: the
    // coral and the kelp have to know to keep off her.
    this.wreckAt.copy(this.berth());

    this.group.add(this.buildFloor());
    this.group.add(this.buildCoral(rng));
    this.group.add(this.buildRocks(rng));

    this.weeds = this.buildWeeds(rng);
    this.group.add(this.weeds);

    this.kelp = this.buildKelp(rng);
    this.group.add(this.kelp);

    this.surface = this.buildSurface();
    this.surfaceMat = this.surface.material as THREE.MeshBasicMaterial;
    this.surfaceRest = Float32Array.from(
      this.surface.geometry.attributes.position.array,
    );
    this.group.add(this.surface);
    // On the surface's own geometry, so the swell that moves the one moves
    // the other.
    this.seaTop = makeSeaTop(this.surface.geometry);
    this.group.add(this.seaTop);

    this.shafts = this.buildShafts(rng);
    this.group.add(this.shafts);

    this.group.add(this.buildWreck());
    this.group.add(this.buildFinish());
  }

  /**
   * The y of the sea floor under a point. Negative — the surface is y = 0.
   *
   * Two rolling terms along the reef make the sandbanks and trenches the plan
   * asks for, a cross term puts dunes on top of them, and the floor lifts as
   * it nears the sides so the swimmable lane is itself a shallow valley. Past
   * the lane the ridges climb out of it.
   */
  floorAt(x: number, z: number): number {
    let depth =
      REEF.floorBase +
      REEF.floorRoll * Math.sin((z / REEF.floorRollLength) * TAU + 0.7) +
      REEF.floorRoll *
        0.45 *
        Math.sin((z / (REEF.floorRollLength * 0.37)) * TAU + 2.1) +
      REEF.floorDune *
        Math.sin((x / REEF.floorDuneLength) * TAU) *
        Math.cos((z / REEF.floorDuneLength) * TAU * 0.8);

    // The trenches. Cubed and clipped to the positive half, so this is nothing
    // for most of the reef and then the floor drops away — see REEF.trenchDepth.
    const cut = Math.sin((z / REEF.trenchLength) * TAU + 1.3);
    if (cut > 0) {
      depth += REEF.trenchDepth * cut * cut * cut;
    }

    // Shallower toward the sides. Squared, so the middle of the lane stays
    // flat and the lift is all in the last third.
    const edge = Math.min(1, Math.abs(x) / REEF.halfWidth);
    depth -= REEF.floorEdgeLift * edge * edge;

    // The ridges, beyond the lane.
    const out = Math.abs(x) - REEF.halfWidth;
    if (out > 0) {
      depth -= REEF.ridgeHeight * Math.min(1, out / REEF.ridgeWidth);
    }

    // The abyss: a round hole, far deeper than anything else. Its wall is a
    // smootherstep in from the rim so the floor rolls over the lip rather than
    // meeting it at a corner, and the middle is flat-ish — the bottom of a
    // hole should be a place, not a point.
    const hole = this.abyssAt(x, z);
    if (hole > 0) {
      depth += ABYSS.drop * hole;
    }

    // Never let a ridge break the surface. An island would be a lovely thing
    // to swim round and a terrible thing to find out about by hitting it —
    // and it is thirteen rather than nine because the coral standing on the
    // ridge tops is ten units tall, and at nine it grew out into the air.
    return -Math.max(13, depth);
  }

  /**
   * How far into the abyss a point is: 0 outside it, 1 at the middle.
   *
   * Public because the darkness and the sonar both need to know, and because
   * the squid live down there.
   */
  abyssAt(x: number, z: number): number {
    const d = Math.hypot(x - this.abyssCentre.x, z - this.abyssCentre.z);
    if (d >= ABYSS.radius) {
      return 0;
    }
    // 0 at the rim, 1 across the flat middle, eased between.
    const t = 1 - d / ABYSS.radius;
    const e = Math.min(1, t / ABYSS.lip);
    return e * e * (3 - 2 * e);
  }

  /**
   * Where the water goes at a point, as a displacement from it.
   *
   * The sum of the Gerstner waves in WATER.gerstner. Each contributes a rise
   * and a shove along its own direction; the shove is what sharpens the crests
   * and is the whole reason for using these rather than sines.
   *
   * `out` is set to (dx, dy, dz) — the vertex at (x, z) belongs at
   * (x + dx, dy, z + dz).
   */
  waveDisplacement(
    x: number,
    z: number,
    time: number,
    out: THREE.Vector3,
  ): THREE.Vector3 {
    out.set(0, 0, 0);
    for (const w of this.swell) {
      const phase = w.k * (w.dx * x + w.dz * z) - w.speed * time;
      const cos = Math.cos(phase);
      out.x += w.pinch * w.dx * cos;
      out.z += w.pinch * w.dz * cos;
      out.y += w.height * Math.sin(phase);
    }
    return out;
  }

  /**
   * The height of the water at a point.
   *
   * Public because the gulls sit on it. A bird bobbing to its own idea of
   * where the water is, half a unit off the water the player can see, is worse
   * than a bird that does not bob at all.
   *
   * This reads the height at the *undisplaced* point rather than solving for
   * which bit of water ended up here, which a Gerstner surface cannot be asked
   * directly. For something floating on it the difference is a fraction of a
   * unit and nobody will ever see it.
   */
  waveAt(x: number, z: number, time: number): number {
    let y = 0;
    for (const w of this.swell) {
      y += w.height * Math.sin(w.k * (w.dx * x + w.dz * z) - w.speed * time);
    }
    return y;
  }

  /** The leading wave's phase at a point. The dapple and the sunbeams both
   *  ride it, so that the light under the water belongs to the water. */
  swellPhase(x: number, z: number, time: number): number {
    const w = this.swell[0];
    return w.k * (w.dx * x + w.dz * z) - w.speed * time;
  }

  /** 0 at the start of the reef, 1 at the finish. For the bar along the top. */
  progressAt(z: number): number {
    return Math.min(1, Math.max(0, z / this.finishZ));
  }

  /**
   * Which side of the surface the camera is on, 0 under and 1 over.
   *
   * Everything about the surface changes with it: from below it is a thin
   * bright ceiling you can see the arch through, and from above it is the sea.
   */
  setAir(air: number): void {
    const a = Math.min(1, Math.max(0, air));
    // Out of the water, the sea is the reflecting one; under it, the bright
    // ceiling. The camera goes through the surface between the two, so
    // there is no moment where both or neither are wanted.
    this.seaTop.visible = a > 0;
    this.surface.visible = a <= 0;
    this.surfaceMat.color.copy(this.below).lerp(this.above, a);
    this.surfaceMat.opacity =
      WATER.fromBelowOpacity +
      (WATER.fromAboveOpacity - WATER.fromBelowOpacity) * a;
  }

  /**
   * The dapple slides, the waves roll, the weeds lean and the surface follows
   * the whale so it is always overhead.
   *
   * `time` is seconds since the run began — passed in rather than read from a
   * clock here, so a paused game has a still sea.
   */
  update(time: number, centre: THREE.Vector3): void {
    // The dapple travels with the wave that casts it, and breathes with its
    // phase — see WATER.causticSurge.
    driftCaustics(
      this.caustics,
      time,
      this.swell[0],
      this.swellPhase(centre.x, centre.z, time),
    );

    // The surface is a patch, not the whole ocean: it is moved to sit over the
    // whale, and the waves are computed from world coordinates so it does not
    // drag its own pattern along with it.
    this.surface.position.set(centre.x, 0, centre.z);
    this.seaTop.position.set(centre.x, 0, centre.z);
    this.seaTop.material.uniforms.time.value = time * 0.55;
    const pos = this.surface.geometry.attributes.position;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      // The plane is built in XY and laid flat by a -90° turn about X, which
      // sends its local y to world -z and its local z to world y. So the wave
      // is asked about a world point, and its answer is unpacked back into
      // that frame — the horizontal part of a Gerstner wave has to go
      // somewhere, and getting this wrong shears the sea sideways.
      const wx = this.surfaceRest[i] + centre.x;
      const wz = centre.z - this.surfaceRest[i + 1];
      this.waveDisplacement(wx, wz, time, this.v);
      arr[i] = this.surfaceRest[i] + this.v.x;
      arr[i + 1] = this.surfaceRest[i + 1] - this.v.z;
      arr[i + 2] = this.v.y;
    }
    pos.needsUpdate = true;

    // The beams stand still in the world. One that has fallen far enough
    // behind is moved the same distance ahead — a jump of fourteen hundred
    // units, twice the fog's reach, so what moves is always something nobody
    // can see. See WATER.shaftWrap.
    for (const beam of this.shafts.children) {
      const behind = beam.position.z - centre.z;
      if (behind > WATER.shaftWrap) {
        beam.position.z -= WATER.shaftWrap * 2;
        beam.position.x = centre.x + (beam.position.x - centre.x);
      } else if (behind < -WATER.shaftWrap) {
        beam.position.z += WATER.shaftWrap * 2;
      }

      // Each beam is the light that got through one patch of surface, so a
      // crest passing over it puts it out and a trough lets it through. Read
      // at the beam's own place in the world, which is what stops them all
      // pulsing together like a light on a timer.
      const open =
        0.5 +
        0.5 * Math.sin(this.swellPhase(beam.position.x, beam.position.z, time));
      const mat = (beam as THREE.Mesh).material as THREE.MeshBasicMaterial;
      mat.opacity =
        this.shaftBase * (1 - WATER.shaftFlicker + WATER.shaftFlicker * open);
      // Leaning, each on its own — the group used to be turned as one, which
      // at this spread would have swung the far ones through the reef.
      beam.rotation.z =
        beam.userData.lean +
        Math.sin(time * 0.21 + beam.userData.phase) * WATER.shaftSway;
    }

    // The weed and the kelp lean, which is the only motion on the sea floor
    // and does more for "this is under water" than anything else here. The
    // kelp swings further and slower: it is forty units of rope with floats on
    // it, and it moves like one.
    this.sway(
      this.weeds,
      this.weedBase,
      time,
      0.9,
      0.16,
      centre,
      REEF.weedPartShare,
    );
    this.sway(this.kelp, this.kelpBase, time, 0.42, 0.12, centre, 1);
  }

  /** Rebuilds a planted thing's matrices with a lean on them. */
  private sway(
    mesh: THREE.InstancedMesh,
    base: Array<Planted>,
    time: number,
    rate: number,
    amount: number,
    centre: THREE.Vector3,
    part: number,
  ): void {
    const reach = REEF.partRadius;
    for (let i = 0; i < base.length; i++) {
      const w = base[i];
      const lean = w.lean + Math.sin(time * rate + w.phase) * amount;
      let tiltX = Math.cos(w.phase) * lean * 0.6;
      let tiltZ = lean;

      // Out of the whale's way. Read off the current distance every frame, so
      // a plant bends as it is passed and stands back up behind — there is no
      // state to keep and nothing to reset.
      const dx = w.pos.x - centre.x;
      const dz = w.pos.z - centre.z;
      const d = Math.hypot(dx, dz);
      if (d < reach && d > 0.001) {
        const push = (1 - d / reach) * REEF.partLean * part;
        // Leaning along +x is a turn about z, and along +z a turn about x.
        tiltX += (dz / d) * push;
        tiltZ -= (dx / d) * push;
      }

      // XZY, so the plant's own random yaw is applied first and the two tilts
      // are then taken in world space. In the default order the yaw sits
      // between them and a plant would lean off in a direction of its own.
      this.e.set(tiltX, w.phase, tiltZ, "XZY");
      this.q.setFromEuler(this.e);
      this.one.setScalar(w.scale);
      this.m.compose(w.pos, this.q, this.one);
      mesh.setMatrixAt(i, this.m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  // ---- building ------------------------------------------------------------

  /**
   * The floor, as one grid sampled off `floorAt`.
   *
   * Vertex-coloured sand where it is flat and rock where it climbs, and the
   * caustic tile multiplied over the lot. The map is what makes it a sea floor
   * — an unlit expanse of one sand colour is a hundred metres of cardboard.
   */
  private buildFloor(): THREE.Mesh {
    const halfSpan = REEF.halfWidth + REEF.ridgeWidth + 60;
    const cols = Math.ceil((halfSpan * 2) / REEF.cell);
    const rows = Math.ceil((REEF.length + 260) / REEF.cell);
    const geo = new THREE.PlaneGeometry(
      halfSpan * 2,
      REEF.length + 260,
      cols,
      rows,
    );
    geo.rotateX(-Math.PI / 2);
    // The reef runs away down -Z from the start, with a little behind you.
    geo.translate(0, 0, -REEF.length / 2 + 60);

    const pos = geo.attributes.position;
    const colours = new Float32Array(pos.count * 3);
    const sand = new THREE.Color(0xf3e3b8).convertSRGBToLinear();
    const deepSand = new THREE.Color(0xdecda4).convertSRGBToLinear();
    const rock = new THREE.Color(0x7f8f86).convertSRGBToLinear();
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = this.floorAt(x, z);
      pos.setY(i, y);

      // Sand pales as it shallows and greys as it climbs the ridges.
      const deep = Math.min(1, Math.max(0, (-y - 30) / 60));
      c.copy(sand).lerp(deepSand, deep);
      const out = Math.abs(x) - REEF.halfWidth * 0.86;
      if (out > 0) {
        c.lerp(rock, Math.min(1, out / (REEF.ridgeWidth * 0.8)));
      }
      colours[i * 3] = c.r;
      colours[i * 3 + 1] = c.g;
      colours[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    geo.computeVertexNormals();

    const map = this.caustics;
    map.repeat.set(
      halfSpan * 2 * WATER.causticScale,
      (REEF.length + 260) * WATER.causticScale,
    );
    return new THREE.Mesh(
      geo,
      new THREE.MeshToonMaterial({
        vertexColors: true,
        gradientMap: toonRamp(),
        map,
      }),
    );
  }

  /**
   * The coral gardens.
   *
   * Four shapes, each an InstancedMesh, each instance tinted its own colour.
   * The geometry is painted in greys rather than in colours, because the
   * instance colour multiplies it — greys give the shape its light and shade
   * and the instance decides the hue, so one branching coral can be pink here
   * and orange twenty units along.
   */
  private buildCoral(rng: Rng): THREE.Group {
    const group = new THREE.Group();
    const kinds = coralKinds();
    // Straight out of the reference photographs: pinks, magentas, purples,
    // oranges and reds, and exactly one blue. Bright, because a reef is.
    const palette = [
      0xff5fa2, 0xe8397a, 0xa64bd6, 0x7b5bd6, 0xff7a3d, 0xe8452c, 0xff9ec2,
      0xc44bb0, 0x3fa9e8,
    ];
    const rockColours = [0xb9ad96, 0x9a8f7c, 0xc8bda6, 0x8b8477];

    // How tall each shape is at scale 1, so a coral over shallow water can be
    // held down to the room it has. Measured off the geometry rather than
    // written down here, because these are grown and their heights are not a
    // number anybody chose.
    const heights = kinds.map(geo => {
      geo.computeBoundingBox();
      return geo.boundingBox ? geo.boundingBox.max.y : 8;
    });

    const share = Math.ceil(REEF.coral / kinds.length);
    const total = share * kinds.length;
    const mat = new THREE.MeshToonMaterial({
      vertexColors: true,
      gradientMap: toonRamp(),
    });

    // Every coral's transform, kept so the rocks can be put under them. The
    // rock is a separate mesh because it shares the transform and not the
    // colour — a coral is magenta and the boulder it grew on is not.
    const placed: Array<THREE.Matrix4> = [];
    const colour = new THREE.Color();

    for (let k = 0; k < kinds.length; k++) {
      const mesh = new THREE.InstancedMesh(kinds[k], mat, share);
      for (let i = 0; i < share; i++) {
        const {x, z} = this.scatter(rng);
        const y = this.floorAt(x, z);
        this.v.set(x, y - 0.4, z);
        this.e.set(0, rng.range(0, TAU), 0);
        this.q.setFromEuler(this.e);
        this.one.setScalar(
          Math.max(
            0.3,
            Math.min(rng.range(0.8, 2), this.fits(y, heights[k], 0.4)),
          ),
        );
        this.m.compose(this.v, this.q, this.one);
        mesh.setMatrixAt(i, this.m);
        placed.push(this.m.clone());
        colour.set(rng.pick(palette)).convertSRGBToLinear();
        mesh.setColorAt(i, colour);
      }
      mesh.instanceMatrix.needsUpdate = true;
      keepDrawn(mesh);
      group.add(mesh);
    }

    const rocks = new THREE.InstancedMesh(coralRock(), mat, total);
    for (let i = 0; i < total; i++) {
      rocks.setMatrixAt(i, placed[i]);
      colour.set(rng.pick(rockColours)).convertSRGBToLinear();
      rocks.setColorAt(i, colour);
    }
    rocks.instanceMatrix.needsUpdate = true;
    keepDrawn(rocks);
    group.add(rocks);

    return group;
  }

  /** Boulders, in greys and browns. Nothing to hit — they are scenery. */
  private buildRocks(rng: Rng): THREE.InstancedMesh {
    const geo = paint(new THREE.IcosahedronGeometry(3.2, 0), 0xffffff);
    const mesh = new THREE.InstancedMesh(
      geo,
      new THREE.MeshToonMaterial({
        vertexColors: true,
        gradientMap: toonRamp(),
      }),
      REEF.rocks,
    );
    const greys = [0x8a938c, 0x6f7a74, 0xa39a86, 0x5d6a66];
    const colour = new THREE.Color();
    for (let i = 0; i < REEF.rocks; i++) {
      const {x, z} = this.scatter(rng);
      const y = this.floorAt(x, z);
      this.v.set(x, y + rng.range(-1.4, 0.6), z);
      this.e.set(rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU));
      this.q.setFromEuler(this.e);
      this.one.set(
        rng.range(0.8, 2.6),
        rng.range(0.5, 1.5),
        rng.range(0.8, 2.6),
      );
      this.m.compose(this.v, this.q, this.one);
      mesh.setMatrixAt(i, this.m);
      colour.set(rng.pick(greys)).convertSRGBToLinear();
      mesh.setColorAt(i, colour);
    }
    mesh.instanceMatrix.needsUpdate = true;
    keepDrawn(mesh);
    return mesh;
  }

  /** Sea grass. Kept in `weedBase` as well as in the matrices, because these
   *  are the one thing on the floor that moves and the sway is rebuilt every
   *  frame from the rest pose. */
  private buildWeeds(rng: Rng): THREE.InstancedMesh {
    const tuft = weedTuft();
    tuft.computeBoundingBox();
    const tall = tuft.boundingBox ? tuft.boundingBox.max.y : 7;
    const mesh = new THREE.InstancedMesh(
      tuft,
      bladeMaterial(toonRamp()),
      REEF.weeds,
    );
    const greens = [0x4f9e5c, 0x76b84a, 0x3f8f77, 0x9dc45a, 0x2f7f62];
    const colour = new THREE.Color();
    for (let i = 0; i < REEF.weeds; i++) {
      const {x, z} = this.scatter(rng);
      const floor = this.floorAt(x, z);
      this.weedBase.push({
        pos: new THREE.Vector3(x, floor - 0.5, z),
        scale: Math.max(
          0.25,
          Math.min(rng.range(0.7, 1.9), this.fits(floor, tall, 0.5)),
        ),
        lean: rng.range(-0.12, 0.12),
        phase: rng.range(0, TAU),
      });
      colour.set(rng.pick(greens)).convertSRGBToLinear();
      mesh.setColorAt(i, colour);
    }
    keepDrawn(mesh);
    return mesh;
  }

  /**
   * The kelp forest.
   *
   * In stands rather than scattered, because that is the whole point of kelp:
   * a thicket you swim into and cannot see through, with open water either
   * side. Each plant is built at unit height and scaled to the water it is
   * standing in, so a stand in a trench is a tall wood and one on a sandbank
   * is a low one — which is what real kelp does, growing until it reaches the
   * light and then stopping.
   */
  private buildKelp(rng: Rng): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(
      kelpPlant(),
      bladeMaterial(toonRamp()),
      REEF.kelp,
    );
    const golds = [0xe6cf6a, 0xf0dd88, 0xd2bb52, 0xe8d878, 0xc9c563];
    const colour = new THREE.Color();
    const perStand = Math.ceil(REEF.kelp / REEF.kelpStands);

    // The middle of each stand, drawn once. Drawing it per plant instead —
    // which is what this did — gave every plant its own centre, so a "stand"
    // was a band of open water a hundred and fifty units wide with eighteen
    // lone plants in it. A thicket you can swim into has to be planted as one.
    const middles: Array<number> = [];
    for (let n = 0; n < REEF.kelpStands; n++) {
      middles.push(rng.range(-REEF.halfWidth, REEF.halfWidth) * 0.8);
    }

    for (let i = 0; i < REEF.kelp; i++) {
      const stand = Math.floor(i / perStand) % REEF.kelpStands;
      const along = (stand + 0.5) / REEF.kelpStands;
      const cx = middles[stand];
      const cz = 40 + (this.finishZ - 100) * along;
      const x = cx + rng.range(-REEF.kelpSpread, REEF.kelpSpread);
      const z = cz + rng.range(-REEF.kelpSpread, REEF.kelpSpread);
      if (!this.clearOfWreck(x, z)) {
        // Scaled to nothing rather than skipped: an instanced mesh cannot skip
        // an instance, and a stand that happens to fall on the wreck losing a
        // few plants is exactly what should happen to it.
        this.kelpBase.push({
          pos: new THREE.Vector3(x, this.floorAt(x, z), z),
          scale: 0,
          lean: 0,
          phase: 0,
        });
        continue;
      }
      // Sized to the water above it: how far up toward the light it gets,
      // divided by how tall the model is. One number, all three axes.
      const floor = this.floorAt(x, z);
      const reach = rng.range(REEF.kelpReachLow, REEF.kelpReachHigh);
      // The room above wins over the minimum size. A floor of 0.35 alone gave
      // a twenty-one unit plant, which over the thirteen units of water on a
      // ridge top stood eight units out into the air.
      const wanted = Math.min(1.6, (-floor * reach) / KELP_HEIGHT);
      this.kelpBase.push({
        pos: new THREE.Vector3(x, floor - 1, z),
        scale: Math.min(
          Math.max(0.35, wanted),
          this.fits(floor, KELP_HEIGHT, 1),
        ),
        lean: rng.range(-0.05, 0.05),
        phase: rng.range(0, TAU),
      });
      colour.set(rng.pick(golds)).convertSRGBToLinear();
      mesh.setColorAt(i, colour);
    }
    keepDrawn(mesh);
    return mesh;
  }

  /**
   * The surface, seen from underneath: a wide patch of rippling light.
   *
   * Basic rather than toon, because there is nothing to light — this is the
   * sky, and it should be the brightest thing in the game. Double-sided so a
   * whale that noses up through it still sees water rather than nothing.
   */
  private buildSurface(): THREE.Mesh {
    const cells = Math.ceil(WATER.surfaceSpan / WATER.surfaceCell);
    const geo = new THREE.PlaneGeometry(
      WATER.surfaceSpan,
      WATER.surfaceSpan,
      cells,
      cells,
    );
    const map = causticTexture().clone();
    map.needsUpdate = true;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(14, 14);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        map,
        color: WATER.fromBelowColour,
        side: THREE.DoubleSide,
        transparent: true,
        // Not opaque from below, and this is not only prettier: the surface is
        // a ceiling, and any ray heading upward meets it before it meets
        // anything tall and far away. An opaque one would hide the finish arch
        // behind a sheet of water for the whole approach. See setAir for what
        // happens to it when the whale puts its head out.
        opacity: WATER.fromBelowOpacity,
      }),
    );
    // The plane is built in XY and laid flat here, which is why `update` reads
    // the rest positions as x and *y* and writes the wave into z.
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  }

  /**
   * Sunbeams. Open cones, widest at the surface, fading as they go down.
   *
   * Additive and very faint: one of these is invisible and twenty of them
   * crossing is the whole look of a sunny day underwater. They sway together
   * as a group rather than individually — light through a swell moves as one
   * thing.
   */
  private buildShafts(rng: Rng): THREE.Group {
    const group = new THREE.Group();
    for (let i = 0; i < WATER.shafts; i++) {
      const height = rng.range(80, 150);
      const width = WATER.shaftWidth * rng.range(0.5, 1.2);
      // Two planes crossed at a right angle, merged into one geometry. A
      // single plane vanishes edge-on, which for beams scattered all round the
      // whale means half of them blinking out every time it turns — and merged
      // rather than parented, because these were two meshes apiece and the
      // sunbeams alone were most of the game's draw calls.
      const planes: Array<THREE.BufferGeometry> = [];
      for (const turn of [0, Math.PI / 2]) {
        const plane = new THREE.PlaneGeometry(width, height);
        plane.rotateY(turn);
        planes.push(plane);
      }
      const beam = new THREE.Mesh(
        mergeGeometries(planes, false),
        // A material each, because each one is dimmed by the water directly
        // above it and they are not all under the same wave. Same shader, so
        // they still batch as far as anything cares.
        new THREE.MeshBasicMaterial({
          map: shaftTexture(),
          color: 0xeafaff,
          transparent: true,
          opacity: this.shaftBase,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      // In the world, not around the whale, and spread over the stretch of
      // reef the wrapping keeps them in. Tops just *under* the surface:
      // sitting them at the waterline put a white additive smudge on the sea
      // in every shot taken from the air.
      beam.position.set(
        rng.range(-WATER.shaftLane, WATER.shaftLane),
        -height / 2 - 1.5,
        rng.range(-WATER.shaftWrap, WATER.shaftWrap),
      );
      beam.userData.lean = rng.range(-0.14, 0.14);
      beam.userData.phase = rng.range(0, TAU);
      beam.rotation.z = beam.userData.lean;
      group.add(beam);
    }
    return group;
  }

  /**
   * The wreck, laid on the bottom of the deepest trench she can be found in.
   *
   * Rolled onto her side and settled into the sand, and turned so the gap
   * amidships faces down the reef — the way through has to be visible from
   * where a whale is coming from, not from the side.
   */
  /**
   * Where the wreck lies: deep water, but water the whale can get to the
   * bottom of.
   *
   * The deepest trench on the reef is about a hundred and seventy down and the
   * slider only reaches a hundred and ten, so a wreck put in the deepest spot
   * available is a wreck nobody can ever swim through — which was the first
   * version of this, sitting at a hundred and twenty-three. The search is for
   * the deepest floor that still leaves her within reach.
   */
  private berth(): THREE.Vector3 {
    let at = this.finishZ * 0.36;
    let deepest = 0;
    for (let z = this.finishZ * 0.15; z > this.finishZ * 0.55; z -= 6) {
      // Never in the hole: she is a thing to find in the light.
      if (this.abyssAt(WRECK.offset, z) > 0.02) {
        continue;
      }
      const d = -this.floorAt(WRECK.offset, z);
      if (d > deepest && d < WRECK.deepest) {
        deepest = d;
        at = z;
      }
    }
    return new THREE.Vector3(WRECK.offset, this.floorAt(WRECK.offset, at), at);
  }

  private buildWreck(): THREE.Group {
    const group = new THREE.Group();
    const at = this.wreckAt.z;

    const hull = new THREE.Mesh(
      shipwreck(),
      new THREE.MeshToonMaterial({
        vertexColors: true,
        gradientMap: toonRamp(),
      }),
    );
    // On her side, and heeled a little further so she leans into the slope.
    hull.rotation.z = Math.PI * 0.42;
    hull.rotation.y = 0.24;
    // Half-buried: the floor takes the lower part of her, which is what stops
    // her looking like a model on a shelf.
    hull.position.set(WRECK.offset, this.wreckAt.y + WRECK.settle, at);
    group.add(hull);
    return group;
  }

  /**
   * The finish: an arch of bright coral across the lane, with the water
   * shallowing behind it.
   *
   * A gate rather than a line, because a child needs to see the end coming
   * from a long way off and know it when they get there.
   */
  private buildFinish(): THREE.Group {
    const group = new THREE.Group();
    const floor = this.floorAt(0, this.finishZ);
    const span = 62;
    const legHeight = 17;
    const rng = new Rng(66001);

    // An arch of rock that coral has grown over, rather than a smooth pink
    // croquet hoop. The hoop was the first version and read as playground
    // equipment: perfectly round, one colour, and the same thickness the whole
    // way over, which nothing in the sea is.
    const parts: Array<THREE.BufferGeometry> = [];

    // The span itself, as a chain of lumps of rock following a curve. Each is
    // a different size and sits a little off the line, so the arch has a bulge
    // and a narrow point like a thing that grew.
    const bands = 15;
    for (let i = 0; i <= bands; i++) {
      const t = i / bands;
      const a = Math.PI * t;
      const lump = new THREE.IcosahedronGeometry(
        4.2 + Math.sin(t * Math.PI) * 1.6 + rng.range(-0.9, 0.9),
        0,
      );
      lump.scale(1, 1, rng.range(0.7, 1.3));
      lump.rotateY(rng.range(0, TAU));
      lump.translate(
        Math.cos(a) * (span / 2) + rng.range(-1.2, 1.2),
        Math.sin(a) * (span / 2) * 0.92 + rng.range(-1, 1),
        rng.range(-2.2, 2.2),
      );
      parts.push(paint(lump, 0x9c8f7d));
    }

    // The two feet, thicker than the span and buried in the sand.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const foot = new THREE.IcosahedronGeometry(rng.range(5.5, 8), 0);
        foot.scale(1, 0.85, 1);
        foot.translate(
          (side * span) / 2 + rng.range(-2.5, 2.5),
          -legHeight + i * 6 + rng.range(-1, 1),
          rng.range(-3, 3),
        );
        parts.push(paint(foot, 0x8d8271));
      }
    }

    const rock = new THREE.Mesh(
      mergeGeometries(parts, false),
      new THREE.MeshToonMaterial({
        vertexColors: true,
        gradientMap: toonRamp(),
      }),
    );
    rock.position.set(0, floor + legHeight, this.finishZ);
    group.add(rock);

    // And the coral growing all over it, which is what makes it the end of a
    // reef rather than a rock. Pink and gold, thick enough to see from a long
    // way off — this is the thing a child is aiming at.
    const kinds = coralKinds();
    const bright = [0xff5fa2, 0xe8397a, 0xff9ec2, 0xffc65e, 0xff7a3d];
    const encrust = new THREE.InstancedMesh(
      kinds[1],
      new THREE.MeshToonMaterial({
        vertexColors: true,
        gradientMap: toonRamp(),
      }),
      54,
    );
    const colour = new THREE.Color();
    for (let i = 0; i < 54; i++) {
      // Round the arch, facing out of it — coral on an arch grows away from
      // the stone, so each one is tipped along the outward normal.
      const t = rng.next();
      const a = Math.PI * t;
      const out = rng.range(-1, 1);
      this.v.set(
        Math.cos(a) * (span / 2 + rng.range(-1, 4)),
        Math.sin(a) * (span / 2) * 0.92 + rng.range(-2, 3),
        out * rng.range(2, 5),
      );
      this.v.y += floor + legHeight;
      this.v.z += this.finishZ;
      this.e.set(rng.range(-0.6, 0.6), rng.range(0, TAU), a - Math.PI / 2);
      this.q.setFromEuler(this.e);
      this.one.setScalar(rng.range(0.6, 1.5));
      this.m.compose(this.v, this.q, this.one);
      encrust.setMatrixAt(i, this.m);
      colour.set(rng.pick(bright)).convertSRGBToLinear();
      encrust.setColorAt(i, colour);
    }
    encrust.instanceMatrix.needsUpdate = true;
    keepDrawn(encrust);
    group.add(encrust);

    return group;
  }

  /**
   * The biggest a thing of this height may be scaled to here without its top
   * coming out of the water.
   *
   * `sink` is how far below the floor the thing is planted, which every one of
   * them is by a little so it does not appear to be balanced on the sand.
   */
  private fits(floorY: number, height: number, sink: number): number {
    return (-REEF.surfaceClear - (floorY - sink)) / height;
  }

  /**
   * A spot on the floor to put something on.
   *
   * Mostly in a garden — coral comes in heads and thickets with bare sand
   * between them, and a reef laid out at random reads as wallpaper. A `loose`
   * share ignores the gardens so the gaps between them are not too tidy, and
   * everything may go out to the ridges rather than only inside the lane: a
   * bare grey wall either side would undo the work the coral is doing.
   */
  private scatter(rng: Rng): {x: number; z: number} {
    const reach = REEF.halfWidth + REEF.ridgeWidth * 0.7;
    // Up to a few tries to land somewhere that is not on top of the wreck. A
    // handful is plenty — her clearing is a small share of a reef this long —
    // and a bounded loop cannot hang however the numbers move later.
    for (let attempt = 0; attempt < 6; attempt++) {
      const spot = this.pick(rng, reach);
      if (this.clearOfWreck(spot.x, spot.z)) {
        return spot;
      }
    }
    return this.pick(rng, reach);
  }

  /**
   * True if a point is somewhere a plant can live: clear of the wreck, and not
   * far down inside the abyss.
   *
   * Sunlight does not reach the bottom of the hole and neither does anything
   * that needs it. Coral growing down there would also undo the darkness — a
   * garden lit by nothing is a garden nobody can see, so it is only cost.
   */
  private clearOfWreck(x: number, z: number): boolean {
    const dx = x - this.wreckAt.x;
    const dz = z - this.wreckAt.z;
    if (dx * dx + dz * dz <= WRECK.clearing * WRECK.clearing) {
      return false;
    }
    return this.abyssAt(x, z) < 0.35;
  }

  private pick(rng: Rng, reach: number): {x: number; z: number} {
    if (rng.next() < REEF.loose || this.gardens.length === 0) {
      return {
        x: rng.range(-reach, reach),
        z: rng.range(40, this.finishZ - 40),
      };
    }
    const garden = rng.pick(this.gardens);
    // Two draws added together rather than one: it heaps things toward the
    // middle of the bunch instead of filling a disc evenly, which is the
    // difference between a thicket and a circle.
    const spread = REEF.gardenSpread;
    const dx = rng.range(-spread, spread) + rng.range(-spread, spread);
    const dz = rng.range(-spread, spread) + rng.range(-spread, spread);
    return {
      x: Math.max(-reach, Math.min(reach, garden.x + dx)),
      z: Math.max(this.finishZ - 40, Math.min(40, garden.z + dz)),
    };
  }
}

/**
 * Never cull one of these as a whole.
 *
 * An InstancedMesh's bounding volume is its *geometry's* — one plant's, a few
 * units across and sitting at the world origin — and not the volume its three
 * hundred instances actually occupy, which here is the entire reef. So the
 * renderer decides the whole mesh is off screen the moment you swim away from
 * the origin, and every kelp, coral and weed in the game vanishes at once.
 *
 * These are five draw calls between them and they always have something on
 * screen, so there was never anything to win by culling them.
 */
function keepDrawn(mesh: THREE.InstancedMesh): void {
  mesh.frustumCulled = false;
}

/** Something growing out of the sand, kept so its sway can be rebuilt. */
interface Planted {
  pos: THREE.Vector3;
  /** Uniform, always. Kelp is fitted to its water by choosing this, never by
   *  stretching one axis — see kelpPlant. */
  scale: number;
  lean: number;
  phase: number;
}
