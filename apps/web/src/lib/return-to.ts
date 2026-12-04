// Where to go after logging in. Only a path on this site: anything else could send people to a copy of it.
export function safeReturnTo(value: string | string[] | undefined): string {
  if (typeof value !== "string" || !value.startsWith("/") || /^\/[/\\]/.test(value) || /[\t\r\n]/.test(value)) return "/account";
  return value;
}
