import * as THREE from "three";
import {PUB} from "../config";
import {canvas} from "./joinery";
import {Pint} from "./pint";
import {Levels} from "./stout";

// A pint of Murphy's on the bar that is nobody's to drink but Joe's: full,
// settled, and on a mat with his name along the edges of it.

const WIDE = 0.4;
const DEEP = 0.24;
const THICK = 0.007;

export function pintForJoe(): THREE.Group {
  const group = new THREE.Group();
  const [x, z] = PUB.joe;
  group.position.set(x, PUB.bar.top, z);
  const rubber = new THREE.MeshStandardMaterial({
    color: 0x151316,
    roughness: 0.85,
  });
  const top = canvas(1200, 720, (g, w, h) => {
    g.fillStyle = "#1b181c";
    g.fillRect(0, 0, w, h);
    // Little studs, for what is spilt to run between.
    const edge = 226;
    for (let k = 0; k * 24 < w - 90; k++) {
      for (let row = 0; row * 24 < h - edge * 2 - 20; row++) {
        g.fillStyle = "#2c282e";
        g.beginPath();
        g.arc(56 + k * 24, edge + 22 + row * 24, 7, 0, 7);
        g.fill();
      }
    }
    g.strokeStyle = "#a3141d";
    g.lineWidth = 12;
    g.strokeRect(12, 12, w - 24, h - 24);
    g.fillStyle = "#f3e6c4";
    g.font = "bold 220px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    // Along both edges, to be read from both sides of the bar.
    for (const turn of [0, Math.PI]) {
      g.save();
      g.translate(w / 2, h / 2);
      g.rotate(turn);
      g.fillText("For Joe", 0, h / 2 - 118);
      g.restore();
    }
  });
  const face = new THREE.MeshStandardMaterial({map: top, roughness: 0.8});
  const mat = new THREE.Mesh(new THREE.BoxGeometry(WIDE, THICK, DEEP), [
    rubber,
    rubber,
    face,
    rubber,
    rubber,
    rubber,
  ]);
  mat.position.y = THICK / 2;
  const pint = new Pint("murphys");
  pint.group.position.y = THICK;
  group.add(mat, pint.group);
  const levels = new Levels("murphys");
  levels.lean(0);
  group.updateWorldMatrix(false, true);
  const {base} = PUB.glass;
  pint.show(
    {
      top: levels.at(1) + 0.0015,
      under: levels.at(0.87),
      bottom: base,
      cloud: 0,
      stir: 0,
      coarse: 0,
      swing: 0,
    },
    0,
  );
  return group;
}
