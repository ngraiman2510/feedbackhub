import type { DateRange } from '@/types/analytics';

export const PRESET_DAYS = [7, 30, 90] as const;
export type PresetDays = (typeof PRESET_DAYS)[number];
export type RangeChoice = PresetDays | 'custom';

export const MAX_RANGE_DAYS = 366;
const DEFAULT_DAYS: PresetDays = 30;
const DAY_MS = 86_400_000;

const toTime = (date: string): number => Date.parse(`${date}T00:00:00Z`);
const toDate = (time: number): string => new Date(time).toISOString().slice(0, 10);

/** Today in UTC, because the API groups activity by UTC day. */
export const getToday = (): string => toDate(Date.now());

/** A range of `days` days that ends on, and includes, `today`. */
export const getPresetRange = (days: PresetDays, today: string): DateRange => ({
  from: toDate(toTime(today) - (days - 1) * DAY_MS),
  to: today,
});

/** False for impossible dates such as 2026-02-30, which JavaScript would move to March. */
function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = toTime(value);
  return !Number.isNaN(time) && toDate(time) === value;
}

export type RangeErrors = Partial<Record<keyof DateRange, string>>;

/** Checks the API's rules before anything is sent. Returns no keys when the range is fine. */
export function validateRange({ from, to }: DateRange, today: string): RangeErrors {
  const errors: RangeErrors = {};
  if (!isDate(from)) errors.from = 'Choose a start date.';
  if (!isDate(to)) errors.to = 'Choose an end date.';
  else if (to > today) errors.to = 'The end date can’t be in the future (UTC).';
  if (errors.from || errors.to) return errors;

  if (from > to) return { from: 'The start date must be on or before the end date.' };
  const days = (toTime(to) - toTime(from)) / DAY_MS + 1;
  if (days > MAX_RANGE_DAYS) {
    return { from: `Choose ${MAX_RANGE_DAYS} days or fewer. This range has ${formatCount(days)}.` };
  }
  return {};
}

export interface UrlRange {
  choice: RangeChoice;
  range: DateRange;
  /** The address held dates that can't be used, so `range` is the default. */
  isInvalid: boolean;
}

/** Quick ranges are saved as `?range=7`, so a bookmark keeps moving with the calendar. */
export function readRange(params: URLSearchParams, today: string): UrlRange {
  const from = params.get('from');
  const to = params.get('to');
  if (from !== null || to !== null) {
    const range = { from: from ?? '', to: to ?? '' };
    if (Object.keys(validateRange(range, today)).length === 0) {
      return { choice: 'custom', range, isInvalid: false };
    }
  }
  const saved = params.get('range');
  const preset = PRESET_DAYS.find((days) => String(days) === saved);
  const choice = preset ?? DEFAULT_DAYS;
  return {
    choice,
    range: getPresetRange(choice, today),
    isInvalid: from !== null || to !== null || (saved !== null && preset === undefined),
  };
}

const shortDate = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const longDate = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const numbers = new Intl.NumberFormat();
const percents = new Intl.NumberFormat(undefined, { style: 'percent' });

export const formatShortDate = (date: string): string => shortDate.format(toTime(date));
export const formatDate = (date: string): string => longDate.format(toTime(date));
export const formatRange = ({ from, to }: DateRange): string =>
  longDate.formatRange(toTime(from), toTime(to));
export const formatCount = (value: number): string => numbers.format(value);
export const formatShare = (part: number, total: number): string =>
  percents.format(total === 0 ? 0 : part / total);

const rating = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
/** A star rating with one decimal, such as 4.3. */
export const formatRating = (value: number): string => rating.format(value);
