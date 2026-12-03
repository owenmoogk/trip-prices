import { load } from 'cheerio';

/*
 * tripcentral.ca's "vacation grid": one row per resort (or cruise), one column
 * per week of departures around the searched month (always 8 weeks), each cell
 * the cheapest price for two adults. The search is the Python scraper's (from
 * Toronto, 7 nights, all-inclusive), so prices compare across years; since
 * December 2026 it covers the countries and destinations below, not only
 * Riviera Maya, at any star rating.
 */

/**
 * Countries and regions, as tripcentral.ca ids (143 is Mexico, 1112 Antigua,
 * 1212 Aruba). With only 143 the grid is Mexico's destinations alone.
 */
const COUNTRIES =
  '1112-1212-18-1278-24-49-54-84652-4397-63-2973-2978-98-110-4047-143-4654-5327-191-4398-5894';
/** Destinations (19942 is Riviera Maya, the original search). */
const DESTINATIONS =
  '1112-1212-1243-1251-1278-1296-2004-2237-75310-70983-70984-70985-70986-4397-2363-2365-2362-2367-2369-2973-2978-3076-3583-4047-4080-4095-4104-4114-19942-4118-4138-4654-5327-5332-4398-5894';
/**
 * 7 nights (2), all-inclusive (1), any star rating (0). Left at 0, the stay
 * length lets in shorter trips, far cheaper than a week: that was the
 * December 2, 2026 scrape.
 */
const FILTERS = '0,2,1,0';
/** Toronto, as a tripcentral.ca departure city id. */
const TORONTO = '11101';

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

type GridPrice = { tripStart: string; tripEnd: string; price: number };
export type GridResort = {
  name: string;
  destination: string;
  prices: GridPrice[];
};

type GridResult =
  | { status: 'blocked' }
  | { status: 'unexpected'; message: string }
  | { status: 'ok'; resorts: GridResort[] };

/** searchMonth is "YYYYMM", e.g. "202701". */
export function searchUrl(searchMonth: string) {
  // 1000 is the most resorts returned (about 660 for January 2027).
  const params = `0,${COUNTRIES},${DESTINATIONS},${FILTERS},${searchMonth},0,${TORONTO},0,0,0,0,2,1,0,0-0-0,0,0,1000,0-0-0,0,0,0,0,0,0,1,6,0,0,0,0,0,0`;
  return `https://www.tripcentral.ca/vacationgrid/index.php?params=${params}&numberOfAdults=2&numberOfRooms=1&sg=0`;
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
function resortName(text: string) {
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
      const destination = $(row)
        .find('td.destDisplay')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim();
      if (!destination) {
        throw new Error(`No destination for "${name}"`);
      }
      const prices = weeks.flatMap(({ column, tripStart, tripEnd }) => {
        const price = priceOf($(row).find(`td.${column}`).first().text());
        return price === undefined ? [] : [{ tripStart, tripEnd, price }];
      });
      return [{ name, destination, prices }];
    });

  return { status: 'ok', resorts };
}
