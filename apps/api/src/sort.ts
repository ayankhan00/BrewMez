const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** Natural order, so T2 comes before T10. */
export function byLabel(a: { label: string }, b: { label: string }): number {
  return collator.compare(a.label, b.label);
}
