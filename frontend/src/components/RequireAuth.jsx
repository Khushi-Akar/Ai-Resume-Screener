import { Navigate, useLocation } from 'react-router-dom';
import { useDraft } from '../context/DraftContext';
import { useEffect } from 'react';

export default function RequireAuth({ children }) {
  const location = useLocation();
  const token = localStorage.getItem('authToken');
  const { setDraftSourcePath } = useDraft();

  const isAuth = token && token !== 'null' && token !== 'undefined';

  useEffect(() => {
    if (!isAuth) {
      if (location.pathname === '/upload' || location.pathname === '/tailor' || location.pathname.startsWith('/quiz')) {
        setDraftSourcePath(location.pathname);
      }
    }
  }, [isAuth, location.pathname, setDraftSourcePath]);

  if (!isAuth) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children;
}
