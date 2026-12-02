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

import { chartRows, colorWheel, priceDomain, seasonsIn } from './priceChart';
import SeasonPicker from './SeasonPicker';

const tripLabel = (trip: TripPrices) => `${trip.startDate} - ${trip.endDate}`;

export default function ResortDetails() {
  const { id = '' } = useParams();
  const [resort, setResort] = useState<Resort>();
  const [allTrips, setTrips] = useState<TripPrices[]>();
  const [chosenSeason, setSeason] = useState<number>();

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
  // The newest season, until another is picked.
  const season = chosenSeason ?? seasons.at(0);
  const trips = allTrips?.filter((trip) => seasonOf(trip.startDate) === season);
  const labels = trips?.map(tripLabel) ?? [];
  const rows = trips?.length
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
        <SeasonPicker seasons={seasons} value={season} onChange={setSeason} />
      )}

      {trips && rows.length > 0 && (
        <>
          <LineChart width={400} height={400} data={rows}>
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
            <Legend />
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
