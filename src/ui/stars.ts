/** "★★★☆☆" for a 0..5 rating (x.75 and above counts as a full star). */
export function stars(rating: number): string {
  const full = Math.floor(Math.max(0, Math.min(5, rating)) + 0.25);
  return '★'.repeat(full) + '☆'.repeat(5 - full);
}

export function ratingText(rating: number): string {
  return rating.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
