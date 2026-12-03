import {
  Anchor,
  Loader,
  SegmentedControl,
  Group,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import type { ResortSummary } from '@trip/shared';
import { useEffect, useState } from 'react';
import { FiSearch } from 'react-icons/fi';
import { Link } from 'react-router-dom';

import { getResorts } from '@api/resorts';

import FavoriteButton from './FavoriteButton';

/** Every resort, to search and star. */
export default function ResortsList() {
  const [resorts, setResorts] = useState<ResortSummary[]>();
  const [query, setQuery] = useState('');
  const [show, setShow] = useState('all');

  useEffect(() => {
    let cancelled = false;
    getResorts()
      .then((data) => !cancelled && setResorts(data))
      .catch((error: unknown) => console.error(error));
    return () => {
      cancelled = true;
    };
  }, []);

  const setLiked = (id: number, liked: boolean) =>
    setResorts((current) =>
      current?.map((r) => (r.id === id ? { ...r, liked } : r))
    );

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = resorts?.filter(
    (r) =>
      (show === 'all' || r.liked) &&
      words.every((word) =>
        `${r.name} ${r.destination}`.toLowerCase().includes(word)
      )
  );

  return (
    <>
      <Title order={2}>Resorts</Title>
      <Group mb="md" gap="sm">
        <TextInput
          placeholder="Search by resort or destination"
          leftSection={<FiSearch />}
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
          style={{ flex: 1 }}
        />
        <SegmentedControl
          value={show}
          onChange={setShow}
          data={[
            { value: 'all', label: 'All' },
            { value: 'starred', label: 'Starred' },
          ]}
        />
      </Group>
      {!shown ? (
        <Loader />
      ) : shown.length === 0 ? (
        <Text c="dimmed">No resorts match.</Text>
      ) : (
        <Table highlightOnHover verticalSpacing="xs">
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={40} />
              <Table.Th>Resort</Table.Th>
              <Table.Th>Destination</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {shown.map((resort) => (
              <Table.Tr key={resort.id}>
                <Table.Td>
                  <FavoriteButton
                    resortId={resort.id}
                    liked={resort.liked}
                    onChange={(liked) => setLiked(resort.id, liked)}
                  />
                </Table.Td>
                <Table.Td>
                  <Anchor component={Link} to={`/resorts/${String(resort.id)}`}>
                    {resort.name}
                  </Anchor>
                </Table.Td>
                <Table.Td c="dimmed">{resort.destination}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </>
  );
}
