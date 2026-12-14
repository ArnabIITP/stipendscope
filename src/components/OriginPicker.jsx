import React, { useState, useRef, useEffect, useMemo, useDeferredValue, useCallback } from 'react';
import { ChevronDown, Search, Check } from 'lucide-react';
import ORIGINS_DATA from '../data/origins.json';

const ROW_HEIGHT = 36;
const VIEWPORT_HEIGHT = 256;
const OVERSCAN = 4;

// Pre-index once at module load to avoid repeated .toLowerCase() work during interactions
const INDEXED_ORIGINS = ORIGINS_DATA.origins.map(o => ({
  ...o,
  _search: `${o.name} ${o.code} ${o.currency}`.toLowerCase()
}));

const ORIGIN_BY_CODE = new Map(INDEXED_ORIGINS.map(o => [o.code, o]));
const DEFAULT_ORIGIN = ORIGIN_BY_CODE.get('IN') || INDEXED_ORIGINS[0];

const OriginPicker = React.memo(function OriginPicker({ value, onChange, compact = false }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [scrollTop, setScrollTop] = useState(0);
  const deferredQuery = useDeferredValue(query);

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside, { passive: true });
    // Defer focus to next frame so opening click paints immediately without forced sync layout
    const rafId = requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      cancelAnimationFrame(rafId);
    };
  }, [open]);

  const selected = ORIGIN_BY_CODE.get(value) || DEFAULT_ORIGIN;

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return INDEXED_ORIGINS;
    return INDEXED_ORIGINS.filter(o => o._search.includes(q));
  }, [deferredQuery]);

  // Reset scroll when query changes
  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = 0;
    }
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

  // Virtual window slice (mounts only ~12 rows instead of 198!)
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
        className={`w-full flex items-center justify-between gap-2 bg-stone-50 hover:bg-white border border-stone-200 hover:border-stone-400 rounded-xl text-stone-900 transition-colors ${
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
        <div
          style={{ contain: 'layout style' }}
          className="absolute left-0 mt-1.5 w-72 sm:w-80 bg-white border border-stone-200 rounded-xl shadow-xl z-50 overflow-hidden"
        >
          <div className="p-2 border-b border-stone-100">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any of 198 countries (India, Nigeria, Bhutan...)"
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500"
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="p-4 text-xs text-stone-400 text-center">No matching country found.</div>
          ) : (
            <div
              ref={listRef}
              onScroll={handleScroll}
              style={{ height: Math.min(VIEWPORT_HEIGHT, totalHeight), overflowY: 'auto', willChange: 'scroll-position' }}
              className="relative"
            >
              <div style={{ height: totalHeight, position: 'relative' }}>
                {visibleItems.map((o, idx) => {
                  const rowIndex = startIndex + idx;
                  const isSelected = o.code === value;
                  return (
                    <button
                      key={o.code}
                      type="button"
                      onClick={() => handleSelect(o.code)}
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
                      <div className="flex items-center gap-2 min-w-0 pr-2">
                        <span className="text-sm leading-none">{o.flag}</span>
                        <span className="text-xs font-medium text-stone-900 truncate">{o.name}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-mono text-stone-400">{o.currency}</span>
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

export default OriginPicker;
