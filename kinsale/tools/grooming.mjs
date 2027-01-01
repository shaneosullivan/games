import {execSync} from "node:child_process";
import {cpSync, rmSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {createServer} from "vite";

// Pets, for the salon on Featherbed Lane: src/salon/visit.ts opens it.
//
// It is built here and put in dist/grooming, whole, and not taken from
// wherever the gallery has it, as kinsale.app is this folder's dist and nothing
// else: there is no gallery there. That site is built with all of the repo to
// hand but only this game's packages, so Pets has to get its own.

const PETS = fileURLToPath(new URL("../../pets", import.meta.url));
const WHERE = "grooming";

function buildPets(dist) {
  // Vite says that this is for production, and npm takes that to mean that
  // nothing for building with is wanted.
  const env = {...process.env};
  delete env.NODE_ENV;
  const run = command => execSync(command, {cwd: PETS, env, stdio: "inherit"});
  console.log("grooming   building Pets, for Jenny's");
  run("npm install --no-audit --no-fund --include=dev");
  run("npm run build");
  const to = join(dist, WHERE);
  rmSync(to, {recursive: true, force: true});
  cpSync(join(PETS, "dist"), to, {recursive: true});
}

/** For vite: a build has Pets put in beside the town, and the dev server runs it
 *  from its own source, from the first time that somebody goes in. */
export function groomingSalon() {
  let dist = "";
  return [
    {
      name: "kinsale-grooming-build",
      apply: "build",
      configResolved({root, build}) {
        dist = join(root, build.outDir);
      },
      // After the last of the town is written, as that empties the folder. It
      // is not got to if the town itself would not build.
      writeBundle: {
        order: "post",
        sequential: true,
        handler: () => buildPets(dist),
      },
    },
    {
      name: "kinsale-grooming-dev",
      apply: "serve",
      configureServer(town) {
        let pets = null;
        const start = () =>
          createServer({
            root: PETS,
            configFile: join(PETS, "vite.config.ts"),
            base: `/${WHERE}/`,
            // Two of them cannot both be told of changes at the one address, so
            // in here a change to Pets is seen the next time they go in.
            server: {middlewareMode: true, hmr: false},
          });
        town.middlewares.use((req, res, next) => {
          if (!req.url.startsWith(`/${WHERE}/`)) {
            next();
            return;
          }
          pets ??= start();
          pets.then(({middlewares}) => middlewares(req, res, next), next);
        });
        town.httpServer?.once("close", () => {
          void pets?.then(server => server.close());
        });
      },
    },
  ];
}
