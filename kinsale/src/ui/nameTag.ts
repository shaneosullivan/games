import * as THREE from "three";

// A name over the head of whoever has one, for as long as they are met.

const CSS = `
.k-name { position: absolute; left: 0; top: 0; pointer-events: none;
  padding: 5px 16px; border-radius: 999px; white-space: nowrap;
  color: #fff; background: rgba(20,40,60,0.62); opacity: 0;
  font: 700 20px/1.3 system-ui, -apple-system, sans-serif;
  transition: opacity 200ms; }
.k-name.on { opacity: 1; }
`;

let styled = false;

export class NameTag {
  private readonly root = document.createElement("div");
  private readonly spot = new THREE.Vector3();

  private said = "";

  constructor(
    private readonly host: HTMLElement,
    colour?: string,
  ) {
    if (!styled) {
      styled = true;
      const style = document.createElement("style");
      style.textContent = CSS;
      document.head.appendChild(style);
    }
    this.root.className = "k-name";
    if (colour) {
      this.root.style.background = colour;
    }
    host.appendChild(this.root);
  }

  remove(): void {
    this.root.remove();
  }

  /** Over that place, as the camera sees it; or put away, if there is none. */
  show(name: string, at: THREE.Vector3 | null, camera: THREE.Camera): void {
    const {root, spot, host} = this;
    if (name !== this.said) {
      this.said = root.textContent = name;
    }
    let on = false;
    if (at) {
      spot.copy(at).project(camera);
      // What is behind the camera is past the far end of what it sees.
      on = spot.z < 1 && Math.abs(spot.x) < 1 && Math.abs(spot.y) < 1;
    }
    root.classList.toggle("on", on);
    if (on) {
      const x = ((spot.x + 1) / 2) * host.clientWidth;
      const y = ((1 - spot.y) / 2) * host.clientHeight;
      root.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    }
  }
}
