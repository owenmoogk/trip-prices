import { load } from 'cheerio';

/*
 * tripcentral.ca's "vacation grid": one row per resort, one column per week of
 * departures around the searched month, each cell the cheapest price for two
 * adults. The search (Toronto → Riviera Maya, 7 nights, all-inclusive, 2 adults)
 * is the one the Python scraper used; only the month changes.
 */

const WEEK_COLUMNS = [
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
] as const;

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export type GridPrice = { tripStart: string; tripEnd: string; price: number };
export type GridResort = { name: string; prices: GridPrice[] };

export type GridResult =
  | { status: 'blocked' }
  | { status: 'unexpected'; message: string }
  | { status: 'ok'; resorts: GridResort[] };

/** searchMonth is "YYYYMM", e.g. "202701". */
export function searchUrl(searchMonth: string) {
  const params = `0,143,19942,0,2,1,2,${searchMonth},0,11101,0,0,0,0,2,1,0,0-0-0,0,0,100,0,0,0,0,0,0,0,1,1,0,0`;
  return `https://www.tripcentral.ca/vacationgrid/index.php?params=${params}&numberOfAdults=2&numberOfRooms=1`;
}

/** The January search for the coming winter (this January until March). */
export function defaultSearchMonth(today = new Date()) {
  const year =
    today.getMonth() >= 2 ? today.getFullYear() + 1 : today.getFullYear();
  return `${String(year)}01`;
}

/**
 * "Dec 23" in a grid searched for January 2027 → "2026-12-23": the year is the
 * one that puts the date within six months of the searched month.
 */
function headerDate(text: string, searchMonth: string) {
  const match = /^([A-Z][a-z]{2})\s+(\d{1,2})$/.exec(text.trim());
  const month = MONTHS.indexOf(match?.[1] ?? '');
  if (!match || month < 0) {
    throw new Error(`Unreadable week date "${text}"`);
  }
  const dayNumber = parseInt(match[2], 10);
  const searchYear = parseInt(searchMonth.slice(0, 4), 10);
  const searchIndex = parseInt(searchMonth.slice(4), 10) - 1;
  let year = searchYear;
  if (month - searchIndex > 6) year -= 1;
  if (searchIndex - month > 6) year += 1;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${String(year)}-${pad(month + 1)}-${pad(dayNumber)}`;
}

/**
 * Resort names as the old scraper stored them: no "(4+)" rating, and no
 * apostrophes ("Sian Ka'an" → "Sian Kaan"), so new prices join existing resorts.
 */
export function resortName(text: string) {
  return text
    .replace(/'/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "2,245" → 2245; "-" (sold out or no flights) → undefined. */
function priceOf(text: string) {
  const cleaned = text.replace(/[$,\s]/g, '');
  const price = Number(cleaned);
  return cleaned && Number.isFinite(price) ? price : undefined;
}

export function parseGrid(html: string, searchMonth: string): GridResult {
  if (
    html.includes('captcha-delivery.com') ||
    html.includes('Please enable JS and disable any ad blocker')
  ) {
    return { status: 'blocked' };
  }

  const $ = load(html);
  const body = $('#resultstbody');
  if (!body.length) {
    return { status: 'unexpected', message: 'No results table on the page' };
  }
  const table = body.closest('table');

  const weeks = WEEK_COLUMNS.flatMap((column) => {
    const link = table.find(`thead th.month.${column} a`).first();
    const end = link.find('em').text();
    const start = link.text().replace(end, '');
    if (!start.trim() || !end.trim()) return [];
    return [
      {
        column,
        tripStart: headerDate(start, searchMonth),
        tripEnd: headerDate(end, searchMonth),
      },
    ];
  });
  if (!weeks.length) {
    return { status: 'unexpected', message: 'No week columns in the header' };
  }

  const resorts = body
    .find('.linkRow')
    .toArray()
    .flatMap((row) => {
      const name = resortName($(row).find('th').first().text());
      if (!name) return [];
      const prices = weeks.flatMap(({ column, tripStart, tripEnd }) => {
        const price = priceOf($(row).find(`td.${column}`).first().text());
        return price === undefined ? [] : [{ tripStart, tripEnd, price }];
      });
      return [{ name, prices }];
    });

  return { status: 'ok', resorts };
}
