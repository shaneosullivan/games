// The map is one binary file, handed over by Vite as the URL to fetch it from.
declare module "*.bin" {
  const url: string;
  export default url;
}

declare module "*.glb" {
  const url: string;
  export default url;
}

declare module "*.png" {
  const url: string;
  export default url;
}

declare module "*.webp" {
  const url: string;
  export default url;
}

// A worker packed into the page itself, as the game is published as one file.
declare module "*?worker&inline" {
  const Made: new () => Worker;
  export default Made;
}
