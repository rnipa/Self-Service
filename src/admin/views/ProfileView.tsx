import React from 'react';
import { LogOut, ShieldCheck, UserCircle2 } from 'lucide-react';
import { formatDateTimeBn } from '../../lib/bn';
import type { AdminUser } from '../../lib/types';

interface ProfileViewProps {
  userEmail: string;
  displayName: string;
  admins: AdminUser[];
  onSignOut: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  userEmail,
  displayName,
  admins,
  onSignOut,
}) => {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-[#0f1f18]">অ্যাডমিন প্রোফাইল ও নিরাপত্তা</h2>
        <p className="text-sm text-slate-500">বর্তমান লগইনকৃত সেশন ও অনুমোদিত অ্যাডমিনদের তালিকা।</p>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
            <UserCircle2 className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-lg font-extrabold text-[#0f1f18]">{displayName || 'মালিক / অ্যাডমিন'}</h3>
            <p className="text-sm text-slate-600">{userEmail}</p>
            <p className="text-xs text-emerald-700 font-semibold mt-0.5 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              যাচাইকৃত অ্যাডমিন সেশন
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="h-11 px-5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-sm font-bold flex items-center gap-2 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          নিরাপদে লগআউট করুন
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-base font-bold text-[#0f1f18]">অনুমোদিত অ্যাডমিন তালিকা</h3>
        </div>
        <div className="divide-y divide-slate-100">
          {admins.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 text-center">
              এই অ্যাকাউন্টটি প্রাথমিক মালিক হিসেবে অনুমোদিত।
            </p>
          ) : (
            admins.map((a) => (
              <div key={a.uid} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[#0f1f18]">{a.displayName}</p>
                  <p className="text-xs text-slate-500">{a.email}</p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-semibold text-emerald-800">{a.role}</p>
                  <p className="text-slate-400">{formatDateTimeBn(a.updatedAt)}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
