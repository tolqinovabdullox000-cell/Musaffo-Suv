import {useEffect, useState} from 'react';
import {AdminPage} from './pages/AdminPage.tsx';
import {StorefrontPage} from './pages/StorefrontPage.tsx';

function getRoute(): 'admin' | 'store' {
  const path = window.location.pathname;
  if (path === '/admin' || path.startsWith('/admin/')) {
    return 'admin';
  }
  return 'store';
}

export default function App() {
  const [route, setRoute] = useState<'admin' | 'store'>(() => getRoute());

  useEffect(() => {
    const onPopState = () => setRoute(getRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    document.title =
      route === 'admin'
        ? 'Musaffo CRM — Admin Panel va Telegram Botlar'
        : 'Musaffo Suv — Toshkent Bo‘ylab Suv Yetkazib Berish';
  }, [route]);

  if (route === 'admin') {
    return <AdminPage />;
  }

  return <StorefrontPage />;
}
