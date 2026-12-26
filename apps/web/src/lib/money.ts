/** Plain decimals only: blank text must never be read as zero. */
function decimalToHundredths(value: string): number | null {
  const text = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  return Math.round(Number(text) * 100);
}

/** Rupee text from a form to integer minor units; null when it is not a valid price. */
export function rupeesToMinor(value: string): number | null {
  return decimalToHundredths(value);
}

export function minorToRupees(minor: number): string {
  return (minor / 100).toFixed(2).replace(/\.00$/, '');
}

/** Basis points (1600) as a percent string (16), and back. */
export function bpsToPercent(bps: number): string {
  return (bps / 100).toFixed(2).replace(/\.00$/, '');
}

export function percentToBps(value: string): number | null {
  const bps = decimalToHundredths(value);
  return bps !== null && bps <= 10_000 ? bps : null;
}
