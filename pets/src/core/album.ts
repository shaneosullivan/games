import {ALBUM} from "../config";

/** Where the last version kept its six little pictures. */
const OLD = "pets.photos";

export interface Photo {
  id: number;
  /** Which breed it was. Pictures from before the gallery do not know. */
  name: string;
  /** For the wall. The big one is only fetched when it is looked at. */
  small: string;
}

const wait = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((yes, no) => {
    r.onsuccess = () => yes(r.result);
    r.onerror = () => no(r.error);
  });

const finished = (t: IDBTransaction): Promise<void> =>
  new Promise((yes, no) => {
    t.oncomplete = () => yes();
    t.onerror = t.onabort = () => no(t.error);
  });

/**
 * Every photograph, newest first.
 *
 * They are kept in the browser's database, since the little store the games
 * share would be full after a few dozen and take everybody's saves with it.
 * Where there is no database, in a private window say, they last until the page
 * is closed.
 */
export class Album {
  photos: ReadonlyArray<Photo> = [];
  /** Only those that could not be put away. */
  private readonly loose = new Map<number, string>();
  private db: IDBDatabase | null = null;
  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.open().catch(() => {});
  }

  private async open(): Promise<void> {
    const asked = indexedDB.open("pets", 1);
    asked.onupgradeneeded = () => {
      asked.result.createObjectStore("small", {keyPath: "id"});
      asked.result.createObjectStore("big");
    };
    this.db = await wait(asked);
    const small = this.db.transaction("small").objectStore("small");
    const kept: Array<Photo> = await wait(small.getAll());
    // One may have been taken while this was being fetched.
    this.photos = [...this.photos, ...kept.reverse()];
    await this.bringOver();
  }

  private async bringOver(): Promise<void> {
    const old: Array<string> = JSON.parse(localStorage.getItem(OLD) ?? "[]");
    for (const [i, src] of old.reverse().entries()) {
      // From long ago, so they go behind anything taken since.
      if (!(await this.put({id: i + 1, name: "", small: src}, src))) {
        return;
      }
    }
    localStorage.removeItem(OLD);
  }

  private async put(photo: Photo, big: string): Promise<boolean> {
    this.photos = [photo, ...this.photos.filter(p => p.id !== photo.id)].sort(
      (a, b) => b.id - a.id,
    );
    try {
      const t = this.db!.transaction(["small", "big"], "readwrite");
      t.objectStore("small").put(photo);
      t.objectStore("big").put(big, photo.id);
      await finished(t);
      return true;
    } catch {
      this.loose.set(photo.id, big);
      return false;
    }
  }

  async add(name: string, small: string, big: string): Promise<void> {
    const id = Math.max(Date.now(), (this.photos[0]?.id ?? 0) + 1);
    const put = this.put({id, name, small}, big);
    for (const old of this.photos.slice(ALBUM.most)) {
      this.remove(old.id);
    }
    await put;
  }

  async big(id: number): Promise<string> {
    const {db} = this;
    const kept =
      this.loose.get(id) ??
      (db && (await wait(db.transaction("big").objectStore("big").get(id))));
    return kept || (this.photos.find(p => p.id === id)?.small ?? "");
  }

  remove(id: number): void {
    this.photos = this.photos.filter(p => p.id !== id);
    this.loose.delete(id);
    if (this.db) {
      const t = this.db.transaction(["small", "big"], "readwrite");
      t.objectStore("small").delete(id);
      t.objectStore("big").delete(id);
    }
  }
}
