const peers = new WeakMap<Request, string>();

/** The TCP peer of a request the Node server accepted. Tests set this too. */
export function setPeer(request: Request, address: string | null | undefined): void {
  if (address) peers.set(request, address);
}

export function peerOf(request: Request): string | undefined {
  return peers.get(request);
}
