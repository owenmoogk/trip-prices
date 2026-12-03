import { ActionIcon, Tooltip } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useState } from 'react';
import { FaRegStar, FaStar } from 'react-icons/fa';

import { errorMessage } from '@api/client';
import { setFavorite } from '@api/resorts';

/** A star that adds the resort to (or removes it from) the home page. */
export default function FavoriteButton({
  resortId,
  liked,
  onChange,
}: {
  resortId: number;
  liked: boolean;
  onChange: (liked: boolean) => void;
}) {
  const [saving, setSaving] = useState(false);
  const label = liked ? 'Unstar' : 'Star: follow it on the home page';

  const toggle = () => {
    setSaving(true);
    setFavorite(resortId, !liked)
      .then(() => onChange(!liked))
      .catch((error: unknown) =>
        notifications.show({ color: 'red', message: errorMessage(error) })
      )
      .finally(() => setSaving(false));
  };

  return (
    <Tooltip label={label}>
      <ActionIcon
        variant="subtle"
        color={liked ? 'yellow.7' : 'gray'}
        onClick={toggle}
        loading={saving}
        aria-label={label}
        aria-pressed={liked}
      >
        {liked ? <FaStar /> : <FaRegStar />}
      </ActionIcon>
    </Tooltip>
  );
}
