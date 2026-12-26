import type {Build} from "./breeds";
import {carve} from "./carve";

/** Carves whatever it is asked to, one at a time. */
self.addEventListener("message", (event: MessageEvent<Build>) => {
  const carved = carve(event.data);
  self.postMessage(carved, {
    transfer: Object.values(carved).map(a => (a as Float32Array).buffer),
  });
});
