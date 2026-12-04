// The API sends calendar days as "YYYY-MM-DD". Read and written in UTC, so the day never shifts with the visitor's zone.
export const formatDay = (day: string): string =>
  new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
