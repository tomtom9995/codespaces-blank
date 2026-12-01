const money = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const moneyExact = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatMoney(value: number): string {
  return money.format(Math.round(value));
}

export function formatMoneyExact(value: number): string {
  return moneyExact.format(value);
}

/** "+12 €" / "−5 €" */
export function formatSigned(value: number): string {
  const v = Math.round(value);
  return `${v >= 0 ? '+' : '−'}${money.format(Math.abs(v))}`;
}

export function formatBuildTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : dateTime.format(d);
}
