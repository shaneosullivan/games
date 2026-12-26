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

/** One that was shared, and where to. */
export interface Shared {
  /** What its page is called. */
  id: string;
  name: string;
  /** What whoever shared it called it, if they did. */
  called: string;
  small: string;
  at: number;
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
  /** And every one that was shared. These stay when the picture is thrown away,
   *  since the page does as well. */
  shared: ReadonlyArray<Shared> = [];
  /** Only those that could not be put away. */
  private readonly loose = new Map<number, string>();
  private db: IDBDatabase | null = null;
  readonly ready: Promise<void>;

  constructor() {
    this.ready = this.open().catch(() => {});
  }

  private async open(): Promise<void> {
    const asked = indexedDB.open("pets", 2);
    asked.onupgradeneeded = () => {
      const {result: db} = asked;
      // The first version had only these two.
      if (!db.objectStoreNames.contains("small")) {
        db.createObjectStore("small", {keyPath: "id"});
        db.createObjectStore("big");
      }
      db.createObjectStore("shared", {keyPath: "id"});
    };
    this.db = await wait(asked);
    // A newer game in another tab wants to change it, and waits until this lets
    // go. Anything from here on lasts until the page is closed.
    this.db.onversionchange = () => {
      this.db?.close();
      this.db = null;
    };
    const sent: Array<Shared> = await wait(
      this.db.transaction("shared").objectStore("shared").getAll(),
    );
    this.shared = [...this.shared, ...sent.sort((a, b) => b.at - a.at)];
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

  /** Remembers where one was shared to. */
  share(one: Shared): void {
    this.shared = [one, ...this.shared];
    this.db?.transaction("shared", "readwrite").objectStore("shared").put(one);
  }

  /** Forgets one that has been taken down. */
  unshare(id: string): void {
    this.shared = this.shared.filter(one => one.id !== id);
    this.db
      ?.transaction("shared", "readwrite")
      .objectStore("shared")
      .delete(id);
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
