import { useEffect } from 'react';
import { AdminApp } from './admin/AdminApp';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CustomerKioskApp } from './customer/CustomerKioskApp';
import { useRouter } from './hooks/useRouter';

/**
 * STRICT SEPARATION ARCHITECTURE:
 * - /customer (and default /) renders ONLY the standalone Customer Kiosk Display
 *   with zero admin links, navigation, controls, or data.
 * - /admin/* renders the completely separate, authenticated Admin Management System.
 */
export default function App() {
  const { pathname, navigate } = useRouter();
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');

  useEffect(() => {
    if (pathname === '/' || pathname === '') {
      navigate('/customer', true);
    } else if (!isAdminRoute && pathname !== '/customer') {
      navigate('/customer', true);
    }
  }, [pathname, isAdminRoute, navigate]);

  return (
    <ErrorBoundary>
      {isAdminRoute ? (
        <AdminApp pathname={pathname} navigate={navigate} />
      ) : (
        <CustomerKioskApp />
      )}
    </ErrorBoundary>
  );
}
