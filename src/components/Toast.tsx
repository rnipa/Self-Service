import React from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error';
}

export const Toast: React.FC<{ toast: ToastMessage | null }> = ({ toast }) => {
  if (!toast) return null;

  return (
    <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 animate-fade-up pointer-events-none">
      <div
        className={`flex items-center gap-2 px-5 py-3 rounded-2xl shadow-lg text-sm font-semibold whitespace-nowrap ${
          toast.tone === 'success'
            ? 'bg-emerald-900 text-white'
            : 'bg-rose-700 text-white'
        }`}
      >
        {toast.tone === 'success' ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
        ) : (
          <AlertCircle className="w-4 h-4 text-rose-200 shrink-0" />
        )}
        <span>{toast.text}</span>
      </div>
    </div>
  );
};
