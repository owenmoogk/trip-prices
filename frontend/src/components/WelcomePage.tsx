import { Button, Stack, Text, Title } from '@mantine/core';
import { FaGithub } from 'react-icons/fa';

import { loginUrl } from '@api/auth';

export default function WelcomePage() {
  return (
    <Stack align="center" gap="md" py={80}>
      <Title order={1}>Trip Prices</Title>
      <Text c="dimmed" ta="center" maw={480}>
        Tracks the price of a week in the sun at every resort tripcentral.ca
        lists. Star the resorts you like to compare their upcoming weeks.
      </Text>
      <Button
        component="a"
        href={loginUrl()}
        size="md"
        leftSection={<FaGithub />}
      >
        Sign in with GitHub
      </Button>
    </Stack>
  );
}
