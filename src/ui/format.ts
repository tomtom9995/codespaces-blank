import { locale } from '../i18n';

/** Formatters follow the language (created on first use per locale). */
const cache = new Map<string, { money: Intl.NumberFormat; exact: Intl.NumberFormat; date: Intl.DateTimeFormat }>();
function fmt() {
  const loc = locale();
  let f = cache.get(loc);
  if (!f) {
    f = {
      money: new Intl.NumberFormat(loc, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }),
      exact: new Intl.NumberFormat(loc, { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 }),
      date: new Intl.DateTimeFormat(loc, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
    };
    cache.set(loc, f);
  }
  return f;
}

export function formatMoney(value: number): string {
  return fmt().money.format(Math.round(value));
}

export function formatMoneyExact(value: number): string {
  return fmt().exact.format(value);
}

/** "+12 €" / "−5 €" */
export function formatSigned(value: number): string {
  const v = Math.round(value);
  return `${v >= 0 ? '+' : '−'}${fmt().money.format(Math.abs(v))}`;
}

export function formatBuildTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : fmt().date.format(d);
}
