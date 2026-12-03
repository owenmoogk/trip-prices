import { Container } from '@mantine/core';
import { Route, Routes } from 'react-router';

import Nav from './components/Nav';
import { paths } from './Paths';

export default function App() {
  return (
    <>
      <Nav />
      <Container size={1000} px="md" pb={50} pt={10}>
        <Routes>
          {paths.map((route) => (
            <Route key={route.path} path={route.path} element={route.element} />
          ))}
        </Routes>
      </Container>
    </>
  );
}
