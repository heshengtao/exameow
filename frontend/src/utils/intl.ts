import type { Locale } from '@/i18n/locales'

/**
 * Locale-aware formatting helpers.
 *
 * The app has always hard-coded `i18n.locale === 'zh' ? 'zh-CN' : 'en-US'`, which
 * silently formatted Japanese, Korean, Arabic … dates as US English. Every date,
 * time and number shown to the user should go through this module instead.
 */

export type DateInput = Date | number | string

/** BCP 47 tag for `Intl`, derived from our own locale codes. */
export function localeTag(locale: Locale): string {
  switch (locale) {
    case 'zh':
      return 'zh-CN'
    case 'zh-TW':
      return 'zh-TW'
    case 'en':
      return 'en-US'
    case 'tr':
      return 'tr-TR'
    default:
      return locale
  }
}

function toDate(value: DateInput): Date {
  return value instanceof Date ? value : new Date(value)
}

function validDate(value: DateInput): Date | null {
  const date = toDate(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export const DEFAULT_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}

export const DEFAULT_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  hour: '2-digit',
  minute: '2-digit',
}

export const DEFAULT_DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  ...DEFAULT_DATE_OPTIONS,
  ...DEFAULT_TIME_OPTIONS,
}

export function formatDate(
  value: DateInput,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = DEFAULT_DATE_OPTIONS,
): string {
  const date = validDate(value)
  if (!date) return ''
  try {
    return new Intl.DateTimeFormat(localeTag(locale), options).format(date)
  } catch {
    return date.toLocaleDateString()
  }
}

export function formatTime(
  value: DateInput,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = DEFAULT_TIME_OPTIONS,
): string {
  const date = validDate(value)
  if (!date) return ''
  try {
    return new Intl.DateTimeFormat(localeTag(locale), options).format(date)
  } catch {
    return date.toLocaleTimeString()
  }
}

export function formatDateTime(
  value: DateInput,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = DEFAULT_DATE_TIME_OPTIONS,
): string {
  const date = validDate(value)
  if (!date) return ''
  try {
    return new Intl.DateTimeFormat(localeTag(locale), options).format(date)
  } catch {
    return date.toLocaleString()
  }
}

export function formatNumber(
  value: number,
  locale: Locale,
  options?: Intl.NumberFormatOptions,
): string {
  if (!Number.isFinite(value)) return ''
  try {
    return new Intl.NumberFormat(localeTag(locale), options).format(value)
  } catch {
    return String(value)
  }
}

/** "5 dakika önce", "dün", "in 2 hours" … */
export function formatRelativeTime(value: DateInput, locale: Locale, now: Date = new Date()): string {
  const date = validDate(value)
  if (!date) return ''
  const diffMs = date.getTime() - now.getTime()
  const absMs = Math.abs(diffMs)

  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour
  const month = 30 * day
  const year = 365 * day

  let amount: number
  let unit: Intl.RelativeTimeFormatUnit
  if (absMs < minute) {
    amount = Math.round(diffMs / 1000)
    unit = 'second'
  } else if (absMs < hour) {
    amount = Math.round(diffMs / minute)
    unit = 'minute'
  } else if (absMs < day) {
    amount = Math.round(diffMs / hour)
    unit = 'hour'
  } else if (absMs < month) {
    amount = Math.round(diffMs / day)
    unit = 'day'
  } else if (absMs < year) {
    amount = Math.round(diffMs / month)
    unit = 'month'
  } else {
    amount = Math.round(diffMs / year)
    unit = 'year'
  }

  try {
    return new Intl.RelativeTimeFormat(localeTag(locale), { numeric: 'auto' }).format(amount, unit)
  } catch {
    return formatDateTime(date, locale)
  }
}

/** Collator for sorting user content (bank names, subjects, chapters) the way the locale expects. */
export function localeCollator(locale: Locale): Intl.Collator {
  return new Intl.Collator(localeTag(locale), { sensitivity: 'base', numeric: true })
}

/** 1 = weeks start on Monday (most of the world), 0 = Sunday (en-US, ja, ko, ar). */
export function firstDayOfWeek(locale: Locale): 0 | 1 {
  return locale === 'en' || locale === 'ja' || locale === 'ko' || locale === 'ar' ? 0 : 1
}
