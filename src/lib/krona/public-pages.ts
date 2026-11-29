/** Legal notices must be readable without an account or native app permissions. */
export function isPublicLegalPage(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "");
  return path === "/privacidad" || path === "/terminos" || path === "/descargar" || path === "/eliminar-cuenta";
}