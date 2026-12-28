/** A list of what happened, kept only in this tab. Testers can copy it. Nothing is ever sent anywhere. */
const START = performance.now();
const entries: string[] = [];
export function log(event: string, detail: Record<string, unknown> = {}): void {
  if (entries.length > 2000) entries.splice(0, 500);
  entries.push(JSON.stringify({ s: Math.round((performance.now() - START) / 100) / 10, event, ...detail }));
}
export const readLog = (): string => entries.join('\n');
