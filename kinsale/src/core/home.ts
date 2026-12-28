// The same build is one of the Chofter Games, where it is at /games/kinsale/,
// and a site all of its own, where it is the front page. It goes by which of
// those it finds itself at, so that nothing has to be built differently.

/** Whether there is a page of other games to go back to. */
export function amongOthers(path = window.location.pathname): boolean {
  return path.replace(/index\.html$/, "") !== "/";
}
