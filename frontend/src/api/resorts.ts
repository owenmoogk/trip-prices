import { parseResponse } from 'hono/client';

import { client } from './client';

export async function getResorts() {
  return parseResponse(client.api.resorts.$get());
}

export async function getResort(id: string) {
  return parseResponse(client.api.resorts[':id'].$get({ param: { id } }));
}

export async function getResortPrices(id: string) {
  return parseResponse(
    client.api.resorts[':id'].prices.$get({ param: { id } })
  );
}

export async function getResortUpcoming(id: string) {
  return parseResponse(
    client.api.resorts[':id'].upcoming.$get({ param: { id } })
  );
}

export async function getFavoritesUpcoming() {
  return parseResponse(client.api.favorites.$get());
}

export async function setFavorite(id: number, favorite: boolean) {
  const param = { id: String(id) };
  await parseResponse(
    favorite
      ? client.api.favorites[':id'].$put({ param })
      : client.api.favorites[':id'].$delete({ param })
  );
}
