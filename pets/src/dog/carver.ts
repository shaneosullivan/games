import type {Breed, Build} from "./breeds";
import {carve, type Carved} from "./carve";
import CarverWorker from "./carver.worker?worker&inline";

/**
 * Has dogs carved out of the way of everything else, in a worker, so that the
 * shop does not stand still for it.
 *
 * While nobody is waiting it gets on with the rest of them, in the order they
 * are on the wall, so by the time one is chosen it is usually done.
 */
export class Carver {
  private readonly done = new Map<Breed, Carved>();
  /** Still to do, the next one first. */
  private queue: Array<Breed>;
  private doing: Breed | null = null;
  private readonly waiting = new Map<Breed, (carved: Carved) => void>();
  private worker: Worker | null = null;

  constructor(breeds: ReadonlyArray<Breed>) {
    this.queue = [...breeds];
    try {
      const worker = new CarverWorker();
      worker.addEventListener("message", (event: MessageEvent<Carved>) => {
        this.finish(event.data);
      });
      worker.addEventListener("error", () => this.alone());
      this.worker = worker;
    } catch {
      // Not allowed here. Each is carved when it is asked for.
    }
    this.next();
  }

  private next(): void {
    if (this.worker && !this.doing && this.queue.length > 0) {
      this.doing = this.queue.shift()!;
      this.worker.postMessage(this.doing.build);
    }
  }

  private finish(carved: Carved): void {
    const breed = this.doing!;
    this.doing = null;
    const wanted = this.waiting.get(breed);
    if (wanted) {
      this.waiting.delete(breed);
      wanted(carved);
      // It is that dog's own now, so one is made ready for next time.
      this.queue.push(breed);
    } else {
      this.done.set(breed, carved);
    }
    this.next();
  }

  /** The worker is no good. Whoever is waiting is seen to here. */
  private alone(): void {
    this.worker = null;
    this.doing = null;
    for (const [breed, wanted] of this.waiting) {
      wanted(carve(breed.build));
    }
    this.waiting.clear();
  }

  /** The next dog of that breed, as soon as there is one. */
  take(breed: Breed): Promise<Carved> {
    const ready = this.done.get(breed);
    if (ready) {
      this.done.delete(breed);
      this.queue.push(breed);
      this.next();
      return Promise.resolve(ready);
    }
    if (!this.worker) {
      return Promise.resolve(carve(breed.build));
    }
    return new Promise(resolve => {
      this.waiting.set(breed, resolve);
      if (this.doing !== breed) {
        this.queue = [breed, ...this.queue.filter(b => b !== breed)];
        this.next();
      }
    });
  }
}

/** Just the one, for a page with only one dog on it. */
export function carveApart(build: Build): Promise<Carved> {
  return new Promise(resolve => {
    try {
      const worker = new CarverWorker();
      worker.addEventListener("message", (event: MessageEvent<Carved>) => {
        worker.terminate();
        resolve(event.data);
      });
      worker.addEventListener("error", () => resolve(carve(build)));
      worker.postMessage(build);
    } catch {
      resolve(carve(build));
    }
  });
}
