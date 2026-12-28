// Lists of numbers, written small. What is worked out about the town before it
// is published (src/bake.ts) travels like this and is unpacked here.
//
// Neighbouring numbers are nearly the same, so what is written is how far each
// is from what its neighbours would have you guess; and the bytes that are
// nearly always nothing are kept together. The web server squeezes the file as
// it sends it, and that is what this is for: it is no smaller by itself.

/** Several lists in one file, by name. */
export type Parcel = Map<string, Uint8Array>;

export function wrap(parts: Parcel): Uint8Array {
  const sizes = JSON.stringify([...parts].map(([k, v]) => [k, v.length]));
  const head = new TextEncoder().encode(sizes);
  // Whoever reads a part may want it to start on a whole number of words.
  const start = 4 + round(head.length);
  let size = start;
  for (const p of parts.values()) {
    size += round(p.length);
  }
  const out = new Uint8Array(size);
  new DataView(out.buffer).setUint32(0, head.length, true);
  out.set(head, 4);
  let at = start;
  for (const p of parts.values()) {
    out.set(p, at);
    at += round(p.length);
  }
  return out;
}

export function unwrap(buffer: ArrayBuffer): Parcel {
  const length = new DataView(buffer).getUint32(0, true);
  const sizes = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 4, length)),
  ) as Array<[string, number]>;
  const parts: Parcel = new Map();
  let at = 4 + round(length);
  for (const [name, size] of sizes) {
    parts.set(name, new Uint8Array(buffer, at, size));
    at += round(size);
  }
  return parts;
}

const round = (n: number): number => Math.ceil(n / 4) * 4;

/** Whole numbers in rows of a given width, each guessed from the one before
 *  it, the one above, and the one before that. One long row is a plain list.
 *  They take as many bytes each as the worst guess needs. */
export function pack(
  values: ArrayLike<number>,
  width = values.length,
): Uint8Array {
  const n = values.length;
  const offs = new Uint32Array(n);
  let most = 0;
  for (let k = 0; k < n; k++) {
    const off = Math.round(values[k]) - guess(values, k, width);
    // Small either way is a small number: 0, -1, 1, -2...
    offs[k] = off < 0 ? -off * 2 - 1 : off * 2;
    most = Math.max(most, offs[k]);
  }
  const each = most < 1 << 8 ? 1 : most < 1 << 16 ? 2 : 4;
  const out = new Uint8Array(1 + n * each);
  out[0] = each;
  for (let b = 0; b < each; b++) {
    for (let k = 0; k < n; k++) {
      out[1 + b * n + k] = (offs[k] >>> (b * 8)) & 255;
    }
  }
  return out;
}

export function unpack(bytes: Uint8Array, width?: number): Int32Array {
  const each = bytes[0];
  const n = (bytes.length - 1) / each;
  const wide = width ?? n;
  const out = new Int32Array(n);
  for (let b = 0; b < each; b++) {
    const from = 1 + b * n;
    for (let k = 0; k < n; k++) {
      out[k] |= bytes[from + k] << (b * 8);
    }
  }
  // As `guess` has it, but a row at a time: this is over a million numbers,
  // and somebody is waiting.
  for (let row = 0; row < n; row += wide) {
    let before = 0;
    let corner = 0;
    for (let k = row; k < row + wide; k++) {
      const v = out[k];
      const above = row > 0 ? out[k - wide] : 0;
      before += above - corner + (v & 1 ? -((v + 1) >>> 1) : v >>> 1);
      corner = above;
      out[k] = before;
    }
  }
  return out;
}

function guess(v: ArrayLike<number>, k: number, width: number): number {
  const before = k % width > 0 ? Math.round(v[k - 1]) : 0;
  if (k < width) {
    return before;
  }
  const above = Math.round(v[k - width]);
  return k % width > 0 ? before + above - Math.round(v[k - width - 1]) : above;
}

/** A table, written a column at a time. */
export function packRows(
  rows: ReadonlyArray<ReadonlyArray<number>>,
): Uint8Array {
  const wide = rows[0]?.length ?? 1;
  const flat: Array<number> = [];
  for (let c = 0; c < wide; c++) {
    for (const row of rows) {
      flat.push(row[c]);
    }
  }
  return wrap(
    new Map([
      ["wide", Uint8Array.of(wide)],
      ["rows", pack(flat)],
    ]),
  );
}

export function unpackRows(bytes: Uint8Array): Array<Array<number>> {
  // Its own copy: the inner parcel starts wherever the outer one put it.
  const parts = unwrap(bytes.slice().buffer);
  const wide = (parts.get("wide") as Uint8Array)[0];
  const flat = unpack(parts.get("rows") as Uint8Array);
  const n = flat.length / wide;
  return Array.from({length: n}, (_, r) =>
    Array.from({length: wide}, (_, c) => flat[c * n + r]),
  );
}
