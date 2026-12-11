import { useEffect, useState } from 'react';

export function go(path: string) {
  window.location.hash = '/' + path;
}
export function useRoute() {
  const read = () => window.location.hash.replace(/^#\/?/, '') || 'dashboard';
  const [path, setPath] = useState(read);
  useEffect(() => {
    const fn = () => setPath(read());
    window.addEventListener('hashchange', fn);
    return () => window.removeEventListener('hashchange', fn);
  }, []);
  return path;
}
export function readRouteFilters() {
  const query = window.location.hash.split('?')[1] || '';
  return new URLSearchParams(query);
}
