/** Structured logs on stdout and stderr. */
export function log(level: "info" | "warn" | "error", message: string, details = {}): void {
  const line = JSON.stringify({ time: new Date().toISOString(), level, message, ...details });
  if (level === "error") console.error(line);
  else console.log(line);
}
