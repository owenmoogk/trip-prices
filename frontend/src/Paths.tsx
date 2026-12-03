import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';

import HomePage from '@components/HomePage';
import RequireSignIn from '@components/RequireSignIn';
import ResortDetails from '@components/resorts/ResortDetails';
import ResortsList from '@components/resorts/ResortsList';

export type PathList = {
  path: string;
  element: ReactNode;
};

export const paths: PathList[] = [
  { path: '/', element: <HomePage /> },
  {
    path: '/resorts',
    element: (
      <RequireSignIn>
        <ResortsList />
      </RequireSignIn>
    ),
  },
  {
    path: '/resorts/:id',
    element: (
      <RequireSignIn>
        <ResortDetails />
      </RequireSignIn>
    ),
  },
  { path: '*', element: <Navigate to="/" /> },
];
