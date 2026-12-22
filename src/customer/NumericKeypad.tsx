import React from 'react';
import { Delete, Keyboard } from 'lucide-react';
import { toEnDigits } from '../lib/bn';

interface NumericKeypadProps {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  onSwitchToNativeKeyboard: () => void;
  activeLabel: string;
}

const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];

export const NumericKeypad: React.FC<NumericKeypadProps> = ({
  onDigit,
  onBackspace,
  onClear,
  onSwitchToNativeKeyboard,
  activeLabel,
}) => {
  const handlePress = (digit: string) => {
    onDigit(toEnDigits(digit));
  };

  return (
    <div className="rounded-2xl bg-white border border-emerald-900/10 p-2.5 sm:p-3 shadow-xs space-y-1.5 select-none">
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-[11px] font-bold text-emerald-900 truncate">
          কী-প্যাড · {activeLabel}
        </span>
        <button
          type="button"
          onClick={onSwitchToNativeKeyboard}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-emerald-800 whitespace-nowrap shrink-0 py-1 px-2 rounded-lg bg-slate-50 hover:bg-emerald-50 border border-slate-200/70 transition-colors"
        >
          <Keyboard className="w-3.5 h-3.5" />
          ফোনের কিবোর্ড
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {ROWS.flat().map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => handlePress(d)}
            className="h-11 sm:h-12 rounded-xl bg-slate-50 hover:bg-emerald-50 active:bg-emerald-100 active:scale-[0.97] border border-slate-200/80 text-xl font-extrabold text-[#0f1f18] tabular-nums transition-all"
          >
            {d}
          </button>
        ))}

        <button
          type="button"
          onClick={onClear}
          className="h-11 sm:h-12 rounded-xl bg-amber-50 hover:bg-amber-100 active:scale-[0.97] border border-amber-200 text-xs font-bold text-amber-900 transition-all"
        >
          পরিষ্কার
        </button>

        <button
          key="0"
          type="button"
          onClick={() => handlePress('0')}
          className="h-11 sm:h-12 rounded-xl bg-slate-50 hover:bg-emerald-50 active:bg-emerald-100 active:scale-[0.97] border border-slate-200/80 text-xl font-extrabold text-[#0f1f18] tabular-nums transition-all"
        >
          0
        </button>

        <button
          type="button"
          onClick={onBackspace}
          aria-label="একটি সংখ্যা মুছুন"
          className="h-11 sm:h-12 rounded-xl bg-rose-50 hover:bg-rose-100 active:scale-[0.97] border border-rose-200 text-rose-800 flex items-center justify-center transition-all"
        >
          <Delete className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
