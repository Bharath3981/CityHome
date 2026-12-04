// Calendar days as "YYYY-MM-DD" text, so that no time zone can move a date.
export const todayIn = (timeZone: string, now = new Date()): string => new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);

export const asDate = (day: string): Date => new Date(`${day}T00:00:00Z`);
export const dayText = (date: Date): string => date.toISOString().slice(0, 10);

export function addDays(day: string, days: number): string {
  const date = asDate(day);
  date.setUTCDate(date.getUTCDate() + days);
  return dayText(date);
}

export const isSunday = (day: string): boolean => asDate(day).getUTCDay() === 0;
