import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Search, Check } from 'lucide-react';
import ORIGINS_DATA from '../data/origins.json';

export default function OriginPicker({ value, onChange, compact = false }) {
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
    () => ORIGINS_DATA.origins.find(o => o.code === value) || ORIGINS_DATA.origins.find(o => o.code === 'IN'),
    [value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ORIGINS_DATA.origins;
    return ORIGINS_DATA.origins.filter(o =>
      o.name.toLowerCase().includes(q) ||
      o.code.toLowerCase() === q ||
      o.currency.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className={`w-full flex items-center justify-between gap-2 bg-stone-50 hover:bg-white border border-stone-200 hover:border-stone-400 rounded-xl text-stone-900 transition ${
          compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-sm'
        }`}
      >
        <span className="flex items-center gap-2 truncate">
          <span>{selected.flag}</span>
          <span className="font-medium truncate">{selected.name}</span>
          <span className="text-[10px] font-mono text-stone-400">{selected.code}</span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-stone-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 mt-1.5 w-72 sm:w-80 bg-white border border-stone-200 rounded-xl shadow-xl z-50 overflow-hidden">
          <div className="p-2 border-b border-stone-100">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any of 198 countries (India, Nigeria, Bhutan...)"
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500"
              />
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-stone-100">
            {filtered.length === 0 ? (
              <div className="p-4 text-xs text-stone-400 text-center">No matching country found.</div>
            ) : (
              filtered.map(o => (
                <button
                  key={o.code}
                  type="button"
                  onClick={() => {
                    onChange(o.code);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-stone-50 transition ${
                    o.code === value ? 'bg-stone-50' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 pr-2">
                    <span className="text-sm">{o.flag}</span>
                    <span className="text-xs font-medium text-stone-900 truncate">{o.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-mono text-stone-400">{o.currency}</span>
                    {o.code === value && <Check className="w-3.5 h-3.5 text-emerald-700" />}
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
