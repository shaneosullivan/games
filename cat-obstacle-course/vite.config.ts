import {readFileSync} from "node:fs";
import {fileURLToPath, URL} from "node:url";
import {defineConfig, type Plugin} from "vite";
import {viteSingleFile} from "vite-plugin-singlefile";

/** Puts the few small recordings inside the page, as base64. Vite's `?inline`
 *  would do, but gives way to the inline limit of nought below, and is not
 *  done at all by the dev server. */
const recordings: Plugin = {
  name: "recordings",
  enforce: "pre",
  load(id) {
    return id.endsWith(".mp3")
      ? `export default ${JSON.stringify(readFileSync(id, "base64"))}`
      : undefined;
  },
};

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
    },
  },

  // Relative URLs so the built file works from any sub-path, not just a root.
  base: "./",

  plugins: [recordings, viteSingleFile({useRecommendedBuildConfig: false})],

  // Vite's built-in asset list doesn't include models, so a bare `.glb` import
  // would be handed to the JS parser and the build would die. This treats them
  // as assets — content-hashed, never inlined, beside index.html.
  assetsInclude: ["**/*.glb"],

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
