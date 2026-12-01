const currencyFormatters = new Map<string, Intl.NumberFormat>();

export function getCurrencyFormatter(currency: string = 'USD'): Intl.NumberFormat {
  const code = (currency || 'USD').trim().toUpperCase();
  let formatter = currencyFormatters.get(code);
  if (!formatter) {
    try {
      formatter = new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: code,
      });
    } catch {
      formatter = new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: 'USD',
      });
    }
    currencyFormatters.set(code, formatter);
  }
  return formatter;
}

export function formatCurrency(value: number, currency: string = 'USD'): string {
  return getCurrencyFormatter(currency).format(value);
}

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
});

export function formatDate(isoDate: string): string {
  // Parse the date part only so the displayed day does not shift by timezone.
  return dateFormatter.format(new Date(`${isoDate.slice(0, 10)}T00:00:00`));
}

const monthYearFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
});

export function formatMonthYear(date: Date): string {
  return monthYearFormatter.format(date);
}

export function getMonthRange(year: number, month: number): {
  from_date: string;
  to_date: string;
  daysInMonth: number;
} {
  // month is 0-indexed (0 = Jan, 11 = Dec)
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const mStr = String(month + 1).padStart(2, '0');
  const lastDayStr = String(daysInMonth).padStart(2, '0');
  return {
    from_date: `${year}-${mStr}-01`,
    to_date: `${year}-${mStr}-${lastDayStr}`,
    daysInMonth,
  };
}
