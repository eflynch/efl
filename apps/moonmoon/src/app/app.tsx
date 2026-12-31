import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';

import { Calendar } from './calendar/calendar';
import { HouseHome } from './house/house-home';
import { HouseLayout } from './house/house-layout';
import { Housemates } from './house/housemates';
import { UsernamePage } from './house/username';
import { Landing } from './public/landing';
import { Directory } from './wiki/directory';
import { Images } from './wiki/images';
import { WikiEdit } from './wiki/wiki-edit';
import { WikiHistory } from './wiki/wiki-history';
import { WikiIndex } from './wiki/wiki-index';
import { WikiPage } from './wiki/wiki-page';

function NotFound() {
  return (
    <main style={{ padding: '64px 16px', textAlign: 'center' }}>
      <h1>Nothing here</h1>
      <p>
        <Link to="/">Back to Moon Moon Farm</Link>
      </p>
    </main>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/house" element={<HouseLayout />}>
          <Route index element={<HouseHome />} />
          <Route path="username" element={<UsernamePage />} />
          <Route path="calendar" element={<Calendar />} />
          <Route element={<Directory />}>
            <Route path="wiki" element={<WikiIndex />} />
            <Route path="images" element={<Images />} />
            <Route path="people" element={<Housemates />} />
          </Route>
          <Route path="wiki/:slug" element={<WikiPage />} />
          <Route path="wiki/:slug/edit" element={<WikiEdit />} />
          <Route path="wiki/:slug/history" element={<WikiHistory />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}
