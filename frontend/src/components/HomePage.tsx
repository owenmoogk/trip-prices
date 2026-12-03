import {
  Anchor,
  Button,
  ColorSwatch,
  Group,
  Loader,
  MultiSelect,
  Paper,
  Table,
  Text,
  Title,
} from '@mantine/core';
import type { UpcomingPrices } from '@trip/shared';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { getFavoritesUpcoming } from '@api/resorts';
import { useSession } from '@global/session';

import FavoriteButton from './resorts/FavoriteButton';
import { formatPrice, SERIES_COLORS, weekLabel } from './resorts/priceChart';
import UpcomingPricesChart from './resorts/UpcomingPricesChart';
import WelcomePage from './WelcomePage';

/** "Le Blanc Spa Resort (Cancun)": names alone repeat across destinations. */
const seriesName = (resort: UpcomingPrices) =>
  `${resort.name} (${resort.destination.split(',')[0] ?? ''})`;

function StarredResorts() {
  const [resorts, setResorts] = useState<UpcomingPrices[]>();
  // More resorts than chart colors: the chart compares the ones picked.
  const [picked, setPicked] = useState<string[]>();

  useEffect(() => {
    let cancelled = false;
    getFavoritesUpcoming()
      .then((data) => !cancelled && setResorts(data))
      .catch((error: unknown) => console.error(error));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!resorts) return <Loader />;
  if (!resorts.length) {
    return (
      <Paper ta="center" py="xl">
        <Text mb="md">Star resorts to compare their upcoming weeks here.</Text>
        <Button component={Link} to="/resorts" variant="light">
          Find resorts
        </Button>
      </Paper>
    );
  }

  const ids = resorts.map((r) => String(r.id));
  const chosen = picked ?? ids.slice(0, SERIES_COLORS.length);
  const charted = resorts.filter((r) => chosen.includes(String(r.id)));
  const colorOf = (resort: UpcomingPrices) => {
    const index = charted.indexOf(resort);
    return index === -1 ? undefined : SERIES_COLORS[index];
  };

  return (
    <>
      {resorts.length > SERIES_COLORS.length && (
        <MultiSelect
          label={`Compare up to ${String(SERIES_COLORS.length)}`}
          data={resorts.map((r) => ({
            value: String(r.id),
            label: seriesName(r),
          }))}
          value={chosen}
          // Kept in list order, so each resort keeps its color.
          onChange={(value) =>
            setPicked(ids.filter((id) => value.includes(id)))
          }
          maxValues={SERIES_COLORS.length}
          mb="md"
        />
      )}
      <Paper>
        <UpcomingPricesChart
          series={charted.map((r, index) => ({
            name: seriesName(r),
            color: SERIES_COLORS[index],
            prices: r.trips,
          }))}
        />
      </Paper>

      <Table mt="xl" verticalSpacing="xs" highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th w={40} />
            <Table.Th>Resort</Table.Th>
            <Table.Th>Cheapest upcoming week</Table.Th>
            <Table.Th ta="right">Price</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {resorts.map((resort) => {
            const cheapest = resort.trips.reduce<
              UpcomingPrices['trips'][number] | undefined
            >(
              (best, t) => (!best || t.price < best.price ? t : best),
              undefined
            );
            const color = colorOf(resort);
            return (
              <Table.Tr key={resort.id}>
                <Table.Td>
                  <FavoriteButton
                    resortId={resort.id}
                    liked
                    onChange={() =>
                      setResorts(resorts.filter((r) => r.id !== resort.id))
                    }
                  />
                </Table.Td>
                <Table.Td>
                  <Group gap="xs" wrap="nowrap">
                    {color && <ColorSwatch color={color} size={12} />}
                    <div>
                      <Anchor
                        component={Link}
                        to={`/resorts/${String(resort.id)}`}
                      >
                        {resort.name}
                      </Anchor>
                      <Text size="xs" c="dimmed">
                        {resort.destination}
                      </Text>
                    </div>
                  </Group>
                </Table.Td>
                <Table.Td>
                  {cheapest ? (
                    weekLabel(cheapest)
                  ) : (
                    <Text c="dimmed">None on sale</Text>
                  )}
                </Table.Td>
                <Table.Td ta="right" fw={500}>
                  {cheapest && formatPrice(cheapest.price)}
                </Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </>
  );
}

export default function HomePage() {
  const { session } = useSession();

  if (session.status === 'loading') return null;
  if (session.status === 'anonymous') return <WelcomePage />;
  return (
    <>
      <Title order={2}>Starred resorts</Title>
      <Text c="dimmed" mb="md">
        The latest price of each week that hasn&apos;t left yet, for two adults.
      </Text>
      <StarredResorts />
    </>
  );
}
