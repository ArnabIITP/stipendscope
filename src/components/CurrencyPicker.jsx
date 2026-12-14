import React, { useState, useRef, useEffect, useMemo, useDeferredValue, useCallback } from 'react';
import { ChevronDown, Search, LocateFixed, Check } from 'lucide-react';
import CURRENCY_DATA from '../data/currencies.json';

const ROW_HEIGHT = 48;
const VIEWPORT_HEIGHT = 256;
const OVERSCAN = 4;

const INDEXED_CURRENCIES = CURRENCY_DATA.currencies.map(c => ({
  ...c,
  _search: `${c.code} ${c.name} ${c.countries} ${c.symbol}`.toLowerCase()
}));

const CURRENCY_BY_CODE = new Map(INDEXED_CURRENCIES.map(c => [c.code, c]));
const DEFAULT_CURRENCY = INDEXED_CURRENCIES[0];

const CurrencyPicker = React.memo(function CurrencyPicker({
  value,
  onChange,
  onDetectGPS,
  detectingGPS,
  detectedLabel
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [scrollTop, setScrollTop] = useState(0);
  const deferredQuery = useDeferredValue(query);

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler, { passive: true });
    const rafId = requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
    return () => {
      document.removeEventListener('mousedown', handler);
      cancelAnimationFrame(rafId);
    };
  }, [open]);

  const selected = CURRENCY_BY_CODE.get(value) || DEFAULT_CURRENCY;

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return INDEXED_CURRENCIES;
    return INDEXED_CURRENCIES.filter(c => c._search.includes(q));
  }, [deferredQuery]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
    setScrollTop(0);
  }, [deferredQuery]);

  const handleToggle = useCallback(() => {
    setOpen(prev => {
      const next = !prev;
      if (next) {
        setQuery('');
        setScrollTop(0);
      }
      return next;
    });
  }, []);

  const handleScroll = useCallback((e) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  const handleSelect = useCallback((code) => {
    setOpen(false);
    setQuery('');
    onChange(code);
  }, [onChange]);

  const totalHeight = filtered.length * ROW_HEIGHT;
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleCount = Math.ceil(VIEWPORT_HEIGHT / ROW_HEIGHT) + OVERSCAN * 2;
  const endIndex = Math.min(filtered.length, startIndex + visibleCount);
  const visibleItems = open ? filtered.slice(startIndex, endIndex) : [];

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={open}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-stone-200 hover:border-stone-400 text-xs font-medium text-stone-800 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors"
      >
        <span className="text-stone-400 hidden sm:inline">View in</span>
        <span className="font-mono font-semibold text-stone-900">{selected.code}</span>
        <span className="text-stone-500">({selected.symbol.trim()})</span>
        <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
      </button>

      {open && (
        <div
          style={{ contain: 'layout style' }}
          className="absolute right-0 mt-2 w-80 bg-white border border-stone-200 rounded-xl shadow-xl z-50 overflow-hidden"
        >
          <div className="p-2.5 border-b border-stone-100 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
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
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-stone-50 hover:bg-stone-100 border border-stone-200 text-xs text-stone-700 transition-colors"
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

          {filtered.length === 0 ? (
            <div className="p-4 text-xs text-stone-400 text-center">No matching currency found.</div>
          ) : (
            <div
              ref={listRef}
              onScroll={handleScroll}
              style={{ height: Math.min(VIEWPORT_HEIGHT, totalHeight), overflowY: 'auto', willChange: 'scroll-position' }}
              className="relative"
            >
              <div style={{ height: totalHeight, position: 'relative' }}>
                {visibleItems.map((c, idx) => {
                  const rowIndex = startIndex + idx;
                  const isSelected = c.code === value;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => handleSelect(c.code)}
                      style={{
                        position: 'absolute',
                        top: rowIndex * ROW_HEIGHT,
                        left: 0,
                        right: 0,
                        height: ROW_HEIGHT
                      }}
                      className={`w-full text-left px-3 flex items-center justify-between border-b border-stone-100 hover:bg-stone-50 ${
                        isSelected ? 'bg-stone-50' : ''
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
                        {isSelected && <Check className="w-3.5 h-3.5 text-emerald-700" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
});

export default CurrencyPicker;
