export function parseBoolean(value: string): boolean {
  return value.toLowerCase() === "true" || value === "1";
}

export function toRawAmount(amount: number, decimals: number): bigint {
  const factor = 10 ** decimals;
  return BigInt(Math.floor(amount * factor));
}

export function pctChange(current: number, entry: number): number {
  if (entry === 0) {
    return 0;
  }
  return ((current - entry) / entry) * 100;
}
