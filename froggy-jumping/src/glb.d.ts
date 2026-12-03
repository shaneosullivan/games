// A model imported by Vite is its URL: see `assetsInclude` in vite.config.ts.
declare module "*.glb" {
  const url: string;
  export default url;
}
