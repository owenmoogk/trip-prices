import {
  ActionIcon,
  Avatar,
  Button,
  Flex,
  Group,
  Menu,
  Text,
  Tooltip,
  useMantineColorScheme,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { FaGithub, FaRegMoon } from 'react-icons/fa';
import { FiLogOut } from 'react-icons/fi';
import { Link, NavLink, useNavigate } from 'react-router';

import { loginUrl } from '@api/auth';
import { errorMessage } from '@api/client';
import { REPO_URL } from '@global/config';
import { useSession } from '@global/session';

import classes from './HeaderMenu.module.css';

function UserMenu() {
  const { session, me, logout } = useSession();
  const navigate = useNavigate();

  if (session.status === 'loading') return null;
  if (!me) {
    return (
      <Button
        component="a"
        href={loginUrl()}
        size="xs"
        variant="default"
        leftSection={<FaGithub />}
      >
        Sign in
      </Button>
    );
  }

  return (
    <Menu position="bottom-end" withinPortal>
      <Menu.Target>
        <Avatar
          src={me.avatarUrl || null}
          size="sm"
          radius="xl"
          style={{ cursor: 'pointer' }}
        >
          {me.login.slice(0, 2).toUpperCase()}
        </Avatar>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>
          Signed in as <b>{me.login}</b>
        </Menu.Label>
        <Menu.Item
          leftSection={<FiLogOut />}
          onClick={() =>
            void logout()
              .then(async () => navigate('/'))
              .catch((error: unknown) =>
                notifications.show({
                  color: 'red',
                  message: errorMessage(error),
                })
              )
          }
        >
          Sign out
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

export default function Nav() {
  const colorScheme = useMantineColorScheme();
  const { me } = useSession();

  return (
    <Flex
      className={classes.header}
      align="center"
      justify="space-between"
      px="xl"
    >
      <Group gap="2xs">
        <Link to="/" className={classes.link} style={{ borderRadius: '5px' }}>
          <Text fw={700} size="md">
            Trip Prices
          </Text>
        </Link>
        {me && (
          <NavLink
            to="/resorts"
            className={classes.link}
            style={{ borderRadius: '5px' }}
          >
            <Text size="sm">Resorts</Text>
          </NavLink>
        )}
      </Group>
      <Group gap="sm">
        <UserMenu />
        <Tooltip label="Source on GitHub">
          <ActionIcon
            component="a"
            href={REPO_URL}
            target="_blank"
            variant="transparent"
            color="var(--mantine-color-text)"
            aria-label="Source on GitHub"
          >
            <FaGithub size="1.25em" />
          </ActionIcon>
        </Tooltip>
        <ActionIcon
          onClick={colorScheme.toggleColorScheme}
          variant="transparent"
          color="var(--mantine-color-text)"
          aria-label="Toggle dark mode"
        >
          <FaRegMoon size="1.25em" />
        </ActionIcon>
      </Group>
    </Flex>
  );
}
