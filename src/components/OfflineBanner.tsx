import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="alert"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-2xl bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg whitespace-nowrap"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>ইন্টারনেট সংযোগ বিচ্ছিন্ন — সংযোগ ফিরে এলে স্বয়ংক্রিয়ভাবে সিঙ্ক হবে।</span>
    </div>
  );
};
