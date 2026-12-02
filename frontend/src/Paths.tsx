import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';

import Login from '@components/accounts/Login';
import Signup from '@components/accounts/Signup';
import HomePage from '@components/HomePage';
import ResortDetails from '@components/resorts/ResortDetails';
import ResortsList from '@components/resorts/ResortsList';

export type PathList = {
  path: string;
  element: ReactNode;
};

export const paths: PathList[] = [
  { path: '/', element: <HomePage /> },
  { path: '/login', element: <Login /> },
  { path: '/signup', element: <Signup /> },
  { path: '/resorts', element: <ResortsList /> },
  { path: '/resorts/:id', element: <ResortDetails /> },
  { path: '*', element: <Navigate to="/" /> },
];
