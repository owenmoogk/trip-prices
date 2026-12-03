import { ColorSwatch, Group, Paper, Stack, Text } from '@mantine/core';
import type { TooltipContentProps } from 'recharts';

import { formatPrice, priceChange } from './priceChart';

/**
 * The charts' hover card: each line's price there. With `baseline` (the
 * line for now), every other line also says how the baseline compares with it.
 */
export default function PriceTooltip({
  active,
  label,
  payload,
  title,
  baseline,
}: Pick<TooltipContentProps, 'active' | 'label' | 'payload'> & {
  title: (label: string) => string;
  baseline?: string;
}) {
  const entries = payload
    .filter((entry) => typeof entry.value === 'number')
    .map((entry) => ({
      name: String(entry.name),
      color: String(entry.color),
      price: entry.value as number,
    }));
  if (!active || !entries.length) return null;
  const current = entries.find((entry) => entry.name === baseline);

  return (
    <Paper p="sm" shadow="md" withBorder miw={200}>
      <Text fw={600} size="sm" mb={6}>
        {title(String(label))}
      </Text>
      <Stack gap={4}>
        {entries.map((entry) => (
          <div key={entry.name}>
            <Group justify="space-between" gap="lg" wrap="nowrap">
              <Group gap={6} wrap="nowrap">
                <ColorSwatch color={entry.color} size={10} withShadow={false} />
                <Text size="sm">{entry.name}</Text>
              </Group>
              <Text size="sm" fw={500}>
                {formatPrice(entry.price)}
              </Text>
            </Group>
            {current && entry !== current && (
              <Text size="xs" c="dimmed" pl={16}>
                {current.name}: {priceChange(current.price, entry.price)}
              </Text>
            )}
          </div>
        ))}
      </Stack>
    </Paper>
  );
}
