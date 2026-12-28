// What is left to look at: every building in the survey plan that has no
// record yet in tools/survey/, written out as fresh lists.
//
//   node tools/survey-todo.mjs          # writes .cache/survey/todo-NN.json
//
// A list that was interrupted half way leaves its unseen half here, so no
// building is looked at twice and none is forgotten.

import {readFileSync, readdirSync, rmSync, writeFileSync} from "node:fs";

const plan = new URL("../.cache/survey/", import.meta.url);
const done = new URL("./survey/", import.meta.url);
/** Buildings to a list. */
const BATCH = 40;

const recorded = new Set();
for (const name of readdirSync(done)) {
  if (!name.endsWith(".json")) {
    continue;
  }
  try {
    for (const r of JSON.parse(readFileSync(new URL(name, done), "utf8"))) {
      recorded.add(r.id);
    }
  } catch {
    // Being written this moment: its buildings stay on the list for now.
  }
}
const left = [];
let total = 0;
for (const name of readdirSync(plan).sort()) {
  if (name.startsWith("todo-")) {
    rmSync(new URL(name, plan));
    continue;
  }
  if (!/^batch-\d+\.json$/.test(name)) {
    continue;
  }
  // Lists somebody is still working through are left to them.
  const skip = process.argv.slice(2).includes(name.slice(6, 8));
  for (const b of JSON.parse(readFileSync(new URL(name, plan), "utf8"))) {
    total++;
    if (!recorded.has(b.id) && !skip) {
      left.push(b);
    }
  }
}
let n = 0;
for (let k = 0; k < left.length; k += BATCH) {
  const name = `todo-${String(n++).padStart(2, "0")}.json`;
  writeFileSync(
    new URL(name, plan),
    JSON.stringify(left.slice(k, k + BATCH), null, 1),
  );
}
console.log(
  `${recorded.size} recorded of ${total}; ${left.length} left in ${n} lists`,
);
