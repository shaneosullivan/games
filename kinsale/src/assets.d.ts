// The map is one binary file, handed over by Vite as the URL to fetch it from.
declare module "*.bin" {
  const url: string;
  export default url;
}
