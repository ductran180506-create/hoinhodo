const UTC_PLUS_SEVEN = 7 * 60 * 60 * 1000;
export const DAY_MS = 86_400_000;

export function vietnamDay(timestamp = Date.now(), offsetDays = 0): string {
  return new Date(timestamp + UTC_PLUS_SEVEN + offsetDays * DAY_MS).toISOString().slice(0, 10);
}

export function timeUntilVietnamMidnight(timestamp = Date.now()): number {
  return DAY_MS - ((timestamp + UTC_PLUS_SEVEN) % DAY_MS);
}
