/** Legal notices must be readable without an account or native app permissions. */
export function isPublicLegalPage(pathname: string): boolean {
  return pathname.replace(/\/+$/, "") === "/privacidad";
}