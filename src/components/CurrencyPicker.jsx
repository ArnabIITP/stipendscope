import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Search, LocateFixed, Check } from 'lucide-react';
import CURRENCY_DATA from '../data/currencies.json';

export default function CurrencyPicker({
  value,
  onChange,
  onDetectGPS,
  detectingGPS,
  detectedLabel
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const selected = useMemo(
    () => CURRENCY_DATA.currencies.find(c => c.code === value) || CURRENCY_DATA.currencies[0],
    [value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CURRENCY_DATA.currencies;
    return CURRENCY_DATA.currencies.filter(c =>
      c.code.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.countries.toLowerCase().includes(q) ||
      c.symbol.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-stone-200 hover:border-stone-400 text-xs font-medium text-stone-800 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition"
      >
        <span className="text-stone-400 hidden sm:inline">View in</span>
        <span className="font-mono font-semibold text-stone-900">{selected.code}</span>
        <span className="text-stone-500">({selected.symbol.trim()})</span>
        <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-white border border-stone-200 rounded-xl shadow-xl z-50 overflow-hidden">
          <div className="p-2.5 border-b border-stone-100 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-2.5" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search INR, Indian Rupee, NGN, Naira, Euro..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                onDetectGPS();
                setOpen(false);
              }}
              disabled={detectingGPS}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-stone-50 hover:bg-stone-100 border border-stone-200 text-xs text-stone-700 transition"
            >
              <span className="flex items-center gap-1.5 font-medium">
                <LocateFixed className={`w-3.5 h-3.5 text-emerald-700 ${detectingGPS ? 'animate-spin' : ''}`} />
                {detectingGPS ? 'Detecting GPS location...' : 'Auto-detect via Browser GPS'}
              </span>
              {detectedLabel && (
                <span className="text-[10px] text-stone-500 truncate max-w-[110px]">{detectedLabel}</span>
              )}
            </button>
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-stone-100">
            {filtered.length === 0 ? (
              <div className="p-4 text-xs text-stone-400 text-center">No matching currency found.</div>
            ) : (
              filtered.map(c => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => {
                    onChange(c.code);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-stone-50 transition ${
                    c.code === value ? 'bg-stone-50' : ''
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-stone-900">{c.code}</span>
                      <span className="text-xs text-stone-700 truncate">{c.name}</span>
                    </div>
                    <div className="text-[11px] text-stone-400 truncate">{c.countries}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-mono text-stone-500">{c.symbol.trim()}</span>
                    {c.code === value && <Check className="w-3.5 h-3.5 text-emerald-700" />}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
