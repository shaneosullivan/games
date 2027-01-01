import {fileURLToPath, URL} from "node:url";
import {defineConfig} from "vite";
import {viteSingleFile} from "vite-plugin-singlefile";
import {bakedTown} from "./tools/bake.mjs";
import {devApi} from "./tools/devApi.mjs";
import {groomingSalon} from "./tools/grooming.mjs";

// The same single-file setup the gallery expects of every game: one built
// index.html with the JS and CSS inlined, images and models left as siblings
// with content-hashed names. See bee/vite.config.ts for the full reasoning.
export default defineConfig({
  /**
   * `three` always means this game's own copy.
   *
   * The shared widgets in the repo's shared/ folder import three like anybody
   * else, but they sit above this folder, so a bare import from up there
   * resolves to whatever is at the repo root — a second copy, bundled
   * alongside this one, where nothing is quite the same class as anything
   * else. Pinning it here means shared code gets ours.
   */
  resolve: {
    alias: {
      three: fileURLToPath(new URL("./node_modules/three", import.meta.url)),
      // And for the same reason, what shared/room.ts and shared/qr.ts use.
      ...Object.fromEntries(
        ["peerjs", "qrcode-generator"].map(name => [
          name,
          fileURLToPath(new URL(`./node_modules/${name}`, import.meta.url)),
        ]),
      ),
    },
  },

  // Relative URLs so the built file works from any sub-path, not just a root.
  base: "./",

  plugins: [
    bakedTown(),
    devApi(),
    groomingSalon(),
    viteSingleFile({useRecommendedBuildConfig: false}),
  ],

  // Vite's built-in asset list doesn't include models, so a bare `.glb` import
  // would be handed to the JS parser and the build would die. This treats them
  // as assets — content-hashed, never inlined, beside index.html.
  assetsInclude: ["**/*.glb", "**/*.bin"],

  // host: true binds 0.0.0.0 so a tablet on the same Wi-Fi can reach it.
  server: {
    // The shared widgets live above this game's root, and the dev server
    // refuses to serve anything outside it unless told to.
    fs: {allow: [".", ".."]},
    host: true,
    port: 5173,
  },

  build: {
    target: "es2022",
    chunkSizeWarningLimit: 2000,
    cssCodeSplit: false,
    // Never inline an asset; each gets a content hash so it caches for good.
    assetsInlineLimit: 0,
    // Assets beside index.html, not under assets/, because the inlined chunk
    // resolves their URLs against the document.
    assetsDir: "",
    rollupOptions: {
      output: {inlineDynamicImports: true},
    },
  },
});
