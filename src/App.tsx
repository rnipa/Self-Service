import { useEffect, useState } from 'react';
import { AdminApp } from './admin/AdminApp';
import { ErrorBoundary } from './components/ErrorBoundary';
import { KioskUnlockModal } from './components/KioskUnlockModal';
import { ModeSelector } from './components/ModeSelector';
import { CustomerKioskApp } from './customer/CustomerKioskApp';
import { useRouter } from './hooks/useRouter';
import {
  type DeviceMode,
  getDeviceMode,
  getLastAdminRoute,
  setDeviceMode,
} from './lib/kioskLock';

/**
 * STRICT SEPARATION & PERSISTENT MODE ARCHITECTURE:
 * - Remembers the active device mode ('CUSTOMER' or 'ADMIN') across app restarts.
 * - If set to 'CUSTOMER', reopening / or attempting /#/admin/* stays locked on
 *   Customer View until the configured Kiosk Exit Password is entered.
 * - If set to 'ADMIN', reopening / automatically resumes the Admin Panel
 *   (preserving Google Auth session via browserLocalPersistence).
 */
export default function App() {
  const { pathname, navigate } = useRouter();
  const [deviceMode, setDeviceModeState] = useState<DeviceMode>(() => getDeviceMode());

  const isRootRoute = pathname === '/' || pathname === '';
  const isCustomerRoute = pathname === '/customer';
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');
  const kioskLocked = deviceMode === 'CUSTOMER';

  useEffect(() => {
    setDeviceModeState(getDeviceMode());
  }, [pathname]);

  useEffect(() => {
    if (!isRootRoute && !isCustomerRoute && !isAdminRoute) {
      navigate('/', true);
      return;
    }
    if (isRootRoute && deviceMode === 'ADMIN') {
      navigate(getLastAdminRoute(), true);
    } else if (isRootRoute && deviceMode === 'CUSTOMER') {
      navigate('/customer', true);
    }
  }, [isRootRoute, isCustomerRoute, isAdminRoute, deviceMode, navigate]);

  const handleEnterCustomer = () => {
    setDeviceMode('CUSTOMER');
    setDeviceModeState('CUSTOMER');
    navigate('/customer', true);
  };

  const handleSelectAdmin = () => {
    setDeviceMode('ADMIN');
    setDeviceModeState('ADMIN');
    navigate(getLastAdminRoute(), true);
  };

  const handleExitKiosk = () => {
    setDeviceMode('UNSET');
    setDeviceModeState('UNSET');
    navigate('/', true);
  };

  const handleResetToModeSelect = () => {
    setDeviceMode('UNSET');
    setDeviceModeState('UNSET');
    navigate('/', true);
  };

  return (
    <ErrorBoundary>
      {isAdminRoute ? (
        kioskLocked ? (
          <div className="min-h-screen bg-[#022c22]">
            <KioskUnlockModal
              title="অ্যাডমিন প্যানেল লক করা আছে"
              subtitle="কাস্টমার মোড চালু থাকা অবস্থায় অ্যাডমিন প্যানেলে প্রবেশ করতে নির্ধারিত পাসওয়ার্ড দিন।"
              cancelLabel="কাস্টমার ডিসপ্লেতে ফিরুন"
              onUnlocked={() => {
                setDeviceMode('ADMIN');
                setDeviceModeState('ADMIN');
              }}
              onCancel={() => navigate('/customer', true)}
            />
          </div>
        ) : (
          <AdminApp
            pathname={pathname}
            navigate={navigate}
            onResetMode={handleResetToModeSelect}
          />
        )
      ) : isCustomerRoute || (isRootRoute && kioskLocked) ? (
        <CustomerKioskApp onExitKiosk={handleExitKiosk} />
      ) : isRootRoute && deviceMode === 'ADMIN' ? (
        <AdminApp
          pathname={getLastAdminRoute()}
          navigate={navigate}
          onResetMode={handleResetToModeSelect}
        />
      ) : (
        <ModeSelector
          onSelectCustomer={handleEnterCustomer}
          onSelectAdmin={handleSelectAdmin}
        />
      )}
    </ErrorBoundary>
  );
}
