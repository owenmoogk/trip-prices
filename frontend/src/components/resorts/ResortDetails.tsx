import type { Resort, TripPrices } from '@trip/shared';
import { seasonOf } from '@trip/shared';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { getResort, getResortPrices } from '@api/resorts';

import {
  chartRows,
  colorWheel,
  defaultSeason,
  priceDomain,
  seasonsIn,
} from './priceChart';
import SeasonPicker from './SeasonPicker';
import WeekPicker from './WeekPicker';

const tripKey = (trip: TripPrices) => `${trip.startDate} - ${trip.endDate}`;

const dayFormat = new Intl.DateTimeFormat('en-CA', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const day = (date: string) => dayFormat.format(new Date(date));
/** "Dec 2 – Dec 9, 2026". */
const tripLabel = (trip: TripPrices) =>
  `${day(trip.startDate)} – ${day(trip.endDate)}, ${trip.endDate.slice(0, 4)}`;

/** Weeks shown until others are picked: the next few that haven't departed. */
const UPCOMING_WEEKS = 4;

export default function ResortDetails() {
  const { id = '' } = useParams();
  const [resort, setResort] = useState<Resort>();
  const [allTrips, setTrips] = useState<TripPrices[]>();
  const [chosenSeason, setSeason] = useState<number>();
  // Picked weeks belong to a season, so picking another season starts over.
  const [chosenWeeks, setWeeks] = useState<{
    season: number;
    keys: string[];
  }>();

  useEffect(() => {
    let cancelled = false;
    getResort(id)
      .then((data) => !cancelled && setResort(data))
      .catch((error: unknown) => console.error(error));
    getResortPrices(id)
      .then((data) => !cancelled && setTrips(data))
      .catch((error: unknown) => console.error(error));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const seasons = seasonsIn(
    allTrips?.map((trip) => seasonOf(trip.startDate)) ?? []
  );
  const season = chosenSeason ?? defaultSeason(seasons);
  const seasonTrips =
    allTrips?.filter((trip) => seasonOf(trip.startDate) === season) ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const departing = seasonTrips.filter((trip) => trip.startDate >= today);
  // A past season has no upcoming weeks: show its last few instead.
  const upcoming = (
    departing.length
      ? departing.slice(0, UPCOMING_WEEKS)
      : seasonTrips.slice(-UPCOMING_WEEKS)
  ).map(tripKey);
  const selected =
    chosenWeeks && chosenWeeks.season === season ? chosenWeeks.keys : upcoming;
  const trips = seasonTrips.filter((trip) => selected.includes(tripKey(trip)));
  const labels = trips.map(tripLabel);
  const rows = trips.length
    ? chartRows(
        trips.map((trip) => ({ key: tripLabel(trip), prices: trip.prices }))
      )
    : [];

  return (
    <div id="resortDetails">
      {resort && (
        <>
          <h1>{resort.name.trim()}</h1>
          <p>{resort.destination}</p>
        </>
      )}

      {season !== undefined && (
        <div className="pickers">
          <SeasonPicker seasons={seasons} value={season} onChange={setSeason} />
          <WeekPicker
            weeks={seasonTrips.map((trip) => ({
              key: tripKey(trip),
              label: tripLabel(trip),
            }))}
            selected={selected}
            upcoming={upcoming}
            onChange={(keys) => setWeeks({ season, keys })}
          />
        </div>
      )}

      {rows.length > 0 && (
        <>
          <LineChart width={800} height={400} data={rows}>
            {labels.map((label, index) => (
              <Line
                key={label}
                type="monotone"
                dataKey={label}
                stroke={colorWheel(index, labels.length)}
                connectNulls
              />
            ))}
            <CartesianGrid stroke="#ccc" strokeDasharray="5 5" />
            <XAxis dataKey="dateCollected" />
            <YAxis domain={priceDomain(trips)} />
            <Tooltip />
            {/* In week order (it sorts by name by default). */}
            <Legend itemSorter={(item) => labels.indexOf(String(item.value))} />
          </LineChart>
          <table>
            <tbody>
              <tr>
                <th>Date</th>
                {labels.map((label) => (
                  <th key={label}>Price ({label})</th>
                ))}
              </tr>
              {rows.map((row) => (
                <tr key={row.dateCollected}>
                  <td>{row.dateCollected}</td>
                  {labels.map((label) => (
                    <td key={label}>{row[label]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
