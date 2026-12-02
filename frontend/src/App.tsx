import { Route, Routes } from 'react-router';

import Nav from './components/Nav';
import { paths } from './Paths';

export default function App() {
  return (
    <>
      <Nav />
      <div id="body">
        <Routes>
          {paths.map((route) => (
            <Route key={route.path} path={route.path} element={route.element} />
          ))}
        </Routes>
      </div>
    </>
  );
}
