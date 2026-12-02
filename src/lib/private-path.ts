/** Personal account and staff screens must not report URLs or profile data to analytics. */
export function isPrivatePath(pathname: string) {
  return /^\/(?:kundeklub|admin|login)(?:\/|$)/.test(pathname);
}
