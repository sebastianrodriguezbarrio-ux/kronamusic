export function matchesSearch(query: string, ...values: string[]): boolean {
  const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es").replace(/^@/, "").replace(/\s+/g, " ").trim();
  const term = normalize(query);
  return !term || values.some((value) => normalize(value).includes(term));
}

export function songShareUrl(id: string): string {
  return `https://kronamusic.app/?song=${encodeURIComponent(id)}`;
}