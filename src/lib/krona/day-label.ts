const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
/** "2026-11-26" -> "Jue 26". */
export function artistDayLabel(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y ?? 0, (m ?? 1) - 1, d ?? 1);
  return `${DAYS[date.getDay()]} ${date.getDate()}`;
}
