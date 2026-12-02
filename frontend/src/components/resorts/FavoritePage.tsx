import type { FavoriteResortPrices } from '@trip/shared';
import { resortLabel } from '@trip/shared';
import { useEffect, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { getFavoritePrices } from '@api/resorts';

import { chartRows, colorWheel, priceDomain, seasonsIn } from './priceChart';
import SeasonPicker from './SeasonPicker';

/** Price history of the user's favorite resorts, averaged over trip weeks. */
export default function FavoritePage() {
  const [allResorts, setResorts] = useState<FavoriteResortPrices[]>();
  const [chosenSeason, setSeason] = useState<number>();

  useEffect(() => {
    let cancelled = false;
    getFavoritePrices()
      .then((data) => !cancelled && setResorts(data))
      .catch((error: unknown) => console.error(error));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!allResorts) return null;

  const seasons = seasonsIn(
    allResorts.flatMap((r) => r.prices.map((p) => p.season))
  );
  // The newest season, until another is picked.
  const season = chosenSeason ?? seasons.at(0);
  const resorts = allResorts.map((resort) => ({
    ...resort,
    prices: resort.prices.filter((p) => p.season === season),
  }));
  const rows = chartRows(
    resorts.map((r) => ({ key: resortLabel(r), prices: r.prices }))
  );

  return (
    <div id="favoritesPage">
      <h1 style={{ textAlign: 'center' }}>Welcome to TripPlanner</h1>
      {season !== undefined && (
        <SeasonPicker seasons={seasons} value={season} onChange={setSeason} />
      )}
      <LineChart width={800} height={400} data={rows}>
        {resorts.map((resort, index) => (
          <Line
            key={resort.id}
            type="monotone"
            dataKey={resortLabel(resort)}
            stroke={colorWheel(index, resorts.length)}
            dot={false}
            connectNulls
          />
        ))}
        <CartesianGrid stroke="#ccc" strokeDasharray="5 5" />
        <XAxis dataKey="dateCollected" />
        {rows.length > 0 && <YAxis domain={priceDomain(resorts)} />}
        <Tooltip />
        <Legend position="top" height={40} />
      </LineChart>
    </div>
  );
}
