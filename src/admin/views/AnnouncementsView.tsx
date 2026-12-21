import React, { useState } from 'react';
import { Megaphone, MessageSquareHeart, Plus, Trash2 } from 'lucide-react';
import { generateSafeId } from '../../lib/bn';
import {
  deleteAnnouncement,
  deleteCustomerMessage,
  upsertAnnouncement,
  upsertCustomerMessage,
} from '../../lib/db';
import { getFriendlyBnError } from '../../lib/firebase';
import type { Announcement, CustomerMessage, CustomerMessageType } from '../../lib/types';

interface AnnouncementsViewProps {
  announcements: Announcement[];
  messages: CustomerMessage[];
  adminUid: string;
  adminEmail: string;
  onToast: (text: string, tone?: 'success' | 'error') => void;
}

const MSG_TYPE_LABELS: Record<CustomerMessageType, string> = {
  PROCESSING: 'প্রক্রিয়াধীন বার্তা',
  SUCCESS: 'সফল শিরোনাম বার্তা',
  THANK_YOU: 'ধন্যবাদ বার্তা (ঘূর্ণায়মান)',
};

export const AnnouncementsView: React.FC<AnnouncementsViewProps> = ({
  announcements,
  messages,
  adminUid,
  adminEmail,
  onToast,
}) => {
  const [newAnn, setNewAnn] = useState('');
  const [newMsgText, setNewMsgText] = useState('');
  const [newMsgType, setNewMsgType] = useState<CustomerMessageType>('THANK_YOU');

  const handleAddAnn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAnn.trim()) return;
    try {
      await upsertAnnouncement(
        {
          id: generateSafeId('ann'),
          textBn: newAnn.trim(),
          order: announcements.length + 1,
          active: true,
        },
        adminUid,
        adminEmail
      );
      setNewAnn('');
      onToast('নতুন ঘোষণা যুক্ত হয়েছে।');
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    }
  };

  const handleAddMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMsgText.trim()) return;
    try {
      await upsertCustomerMessage(
        {
          id: generateSafeId('msg'),
          type: newMsgType,
          textBn: newMsgText.trim(),
          order: messages.filter((m) => m.type === newMsgType).length + 1,
          active: true,
        },
        adminUid,
        adminEmail
      );
      setNewMsgText('');
      onToast('নতুন কাস্টমার বার্তা যুক্ত হয়েছে।');
    } catch (err) {
      onToast(getFriendlyBnError(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-[#0f1f18]">ঘোষণা ও কাস্টমার বার্তা ব্যবস্থাপনা</h2>
        <p className="text-sm text-slate-500">
          নিচের চলমান ঘোষণা, প্রক্রিয়াধীন বার্তা, সফল বার্তা এবং ৭টি ঘূর্ণায়মান ধন্যবাদ বার্তা সরাসরি এখান থেকে পরিবর্তন করুন।
        </p>
      </div>

      {/* Running Announcements */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Megaphone className="w-5 h-5 text-emerald-700" />
          <h3 className="text-base font-bold text-[#0f1f18]">চলমান বাংলা ঘোষণা (Bottom Ticker)</h3>
        </div>

        <form onSubmit={handleAddAnn} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            placeholder="নতুন ঘোষণা লিখুন..."
            value={newAnn}
            onChange={(e) => setNewAnn(e.target.value)}
            className="flex-1 h-11 px-4 rounded-xl border border-slate-200 text-sm"
          />
          <button
            type="submit"
            className="h-11 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            ঘোষণা যুক্ত করুন
          </button>
        </form>

        <div className="divide-y divide-slate-100">
          {announcements.map((a) => (
            <div key={a.id} className="py-3 flex items-start justify-between gap-3">
              <p className="text-sm text-slate-800 leading-relaxed flex-1">{a.textBn}</p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    void upsertAnnouncement({ ...a, active: !a.active }, adminUid, adminEmail).then(
                      () => onToast('ঘোষণার অবস্থা পরিবর্তন হয়েছে।')
                    )
                  }
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    a.active ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {a.active ? 'চালু' : 'বন্ধ'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void deleteAnnouncement(a.id, adminUid, adminEmail).then(() =>
                      onToast('ঘোষণা মুছে ফেলা হয়েছে।')
                    )
                  }
                  className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Customer Processing, Success & Thank-You Messages */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2">
          <MessageSquareHeart className="w-5 h-5 text-emerald-700" />
          <h3 className="text-base font-bold text-[#0f1f18]">
            প্রক্রিয়াধীন, সফল ও ঘূর্ণায়মান ধন্যবাদ বার্তা
          </h3>
        </div>

        <form onSubmit={handleAddMsg} className="flex flex-col sm:flex-row gap-2">
          <select
            value={newMsgType}
            onChange={(e) => setNewMsgType(e.target.value as CustomerMessageType)}
            className="h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="THANK_YOU">ধন্যবাদ বার্তা</option>
            <option value="PROCESSING">প্রক্রিয়াধীন বার্তা</option>
            <option value="SUCCESS">সফল শিরোনাম</option>
          </select>
          <input
            type="text"
            placeholder="নতুন বাংলা বার্তা লিখুন..."
            value={newMsgText}
            onChange={(e) => setNewMsgText(e.target.value)}
            className="flex-1 h-11 px-4 rounded-xl border border-slate-200 text-sm"
          />
          <button
            type="submit"
            className="h-11 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap"
          >
            বার্তা যুক্ত করুন
          </button>
        </form>

        {(['PROCESSING', 'SUCCESS', 'THANK_YOU'] as CustomerMessageType[]).map((type) => {
          const list = messages.filter((m) => m.type === type);
          return (
            <div key={type} className="space-y-2 pt-3 border-t border-slate-100">
              <h4 className="text-xs font-bold text-emerald-900">{MSG_TYPE_LABELS[type]}</h4>
              <div className="divide-y divide-slate-100">
                {list.map((m) => (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-sm text-slate-800">{m.textBn}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void upsertCustomerMessage(
                            { ...m, active: !m.active },
                            adminUid,
                            adminEmail
                          ).then(() => onToast('বার্তার অবস্থা পরিবর্তন হয়েছে।'))
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                          m.active
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {m.active ? 'চালু' : 'বন্ধ'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteCustomerMessage(m.id, adminUid, adminEmail).then(() =>
                            onToast('বার্তা মুছে ফেলা হয়েছে।')
                          )
                        }
                        className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
