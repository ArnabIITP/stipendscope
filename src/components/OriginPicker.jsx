import React, { useState, useRef, useEffect, useMemo, useDeferredValue, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search, Check, X, Globe2 } from 'lucide-react';
import ORIGINS_DATA from '../data/origins.json';

const ROW_HEIGHT = 46;
const DEFAULT_VIEWPORT_HEIGHT = 336;
const OVERSCAN = 4;

const REGION_TABS = [
  { id: 'ALL', label: 'All Countries' },
  { id: 'SA', label: 'South Asia' },
  { id: 'AF', label: 'Africa' },
  { id: 'EU', label: 'Europe' },
  { id: 'EA', label: 'East Asia' },
  { id: 'SEA', label: 'Southeast Asia' },
  { id: 'ME', label: 'Middle East' },
  { id: 'NA', label: 'North America' },
  { id: 'LA', label: 'Latin America' },
  { id: 'OC', label: 'Oceania' },
  { id: 'CA', label: 'Central Asia' }
];

const INDEXED_ORIGINS = ORIGINS_DATA.origins.map(o => ({
  ...o,
  _search: `${o.name} ${o.code} ${o.currency}`.toLowerCase()
}));

const ORIGIN_BY_CODE = new Map(INDEXED_ORIGINS.map(o => [o.code, o]));
const REGION_COUNTS = REGION_TABS.reduce((acc, t) => {
  acc[t.id] = t.id === 'ALL'
    ? INDEXED_ORIGINS.length
    : INDEXED_ORIGINS.filter(o => o.region === t.id).length;
  return acc;
}, {});

const DEFAULT_ORIGIN = ORIGIN_BY_CODE.get('IN') || INDEXED_ORIGINS[0];

const OriginPicker = React.memo(function OriginPicker({ value, onChange, compact = false }) {
  const [open, setOpen] = useState(false);
  const [regionTab, setRegionTab] = useState('ALL');
  const [query, setQuery] = useState('');
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(DEFAULT_VIEWPORT_HEIGHT);
  const deferredQuery = useDeferredValue(query);

  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    const rafId = requestAnimationFrame(() => {
      if (window.innerWidth >= 640) {
        inputRef.current?.focus({ preventScroll: true });
      }
    });
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
      cancelAnimationFrame(rafId);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current;
    const updateHeight = () => {
      if (el.clientHeight > 0) setViewportH(el.clientHeight);
    };
    updateHeight();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateHeight);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [open]);

  const selected = ORIGIN_BY_CODE.get(value) || DEFAULT_ORIGIN;

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return INDEXED_ORIGINS.filter(o => {
      if (!q && regionTab !== 'ALL' && o.region !== regionTab) return false;
      if (q && !o._search.includes(q)) return false;
      return true;
    });
  }, [deferredQuery, regionTab]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
    setScrollTop(0);
  }, [deferredQuery, regionTab]);

  const handleOpen = useCallback(() => {
    setQuery('');
    setScrollTop(0);
    setRegionTab('ALL');
    setOpen(true);
  }, []);

  const handleSelect = useCallback((code) => {
    setOpen(false);
    setQuery('');
    onChange(code);
  }, [onChange]);

  const handleScroll = useCallback((e) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  const totalHeight = filtered.length * ROW_HEIGHT;
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleCount = Math.ceil(viewportH / ROW_HEIGHT) + OVERSCAN * 2;
  const endIndex = Math.min(filtered.length, startIndex + visibleCount);
  const visibleItems = open ? filtered.slice(startIndex, endIndex) : [];

  const modalNode = open ? (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-6 bg-[#0F1E19]/55 backdrop-blur-[3px] modal-backdrop-anim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Select Passport / Origin Country"
        className="w-full sm:max-w-2xl bg-white border-t sm:border border-[#D8D1C1] rounded-t-2xl sm:rounded-2xl shadow-[0_24px_70px_rgba(15,30,25,0.28)] overflow-hidden flex flex-col h-[84dvh] sm:h-auto sm:max-h-[85dvh] modal-panel-anim safe-pb sm:pb-0"
      >
        {/* Mobile Sheet Handle */}
        <div className="sm:hidden flex justify-center pt-2 pb-0.5 bg-[#FAF8F4] shrink-0">
          <div className="w-10 h-1 rounded-full bg-[#CFC7B8]" />
        </div>

        {/* Header */}
        <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-[#FAF8F4] border-b border-[#E7E2D6] flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#EDF5F0] border border-[#C6E0D1] flex items-center justify-center shrink-0">
              <Globe2 className="w-4 h-4 text-[#14533C]" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#0F2922] truncate">Select Passport / Origin Country</div>
              <div className="text-[11px] text-[#6B726D] truncate">Browse by region or search all 198 passports</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#EFECE4] text-[#6B726D]">ESC</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close modal"
              className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-xl text-[#6B726D] hover:text-[#14221D] hover:bg-[#EAE5DA] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search Bar (16px on mobile prevents iOS Safari zoom!) */}
        <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-[#EFECE4] bg-white shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-[#8A8478] absolute left-3.5 top-3 sm:top-2.5 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filtered.length > 0) {
                  e.preventDefault();
                  handleSelect(filtered[0].code);
                }
              }}
              placeholder="Search country, ISO code, or currency..."
              className="w-full pl-10 pr-9 py-2 text-base sm:text-xs bg-[#FAF8F4] border border-[#DED8CA] focus:bg-white focus:border-[#0F2922] rounded-xl text-[#14221D] placeholder-[#8A8478] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-2 sm:top-1.5 p-1 text-[#8A8478] hover:text-[#14221D]"
              >
                <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Two-Pane Body */}
        <div className="flex flex-col sm:grid sm:grid-cols-12 overflow-hidden min-h-0 flex-1">
          <div className="sm:col-span-4 border-b sm:border-b-0 sm:border-r border-[#EFECE4] bg-[#FAF8F4]/80 p-2 flex sm:flex-col gap-1 overflow-x-auto sm:overflow-y-auto sm:max-h-[336px] no-scrollbar shrink-0">
            {REGION_TABS.map(tab => {
              const active = !query.trim() && regionTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setRegionTab(tab.id);
                    setQuery('');
                  }}
                  className={`shrink-0 flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium text-left transition-colors ${
                    active
                      ? 'bg-[#0F2922] text-[#F4F1EA]'
                      : 'text-[#44504A] hover:bg-[#EAE5DA]/75'
                  }`}
                >
                  <span className="truncate">{tab.label}</span>
                  <span className={`text-[10px] font-mono ${active ? 'text-[#C8D8D0]' : 'text-[#8A8478]'}`}>
                    {REGION_COUNTS[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="sm:col-span-8 bg-white overflow-hidden flex-1 min-h-0 flex flex-col">
            {filtered.length === 0 ? (
              <div className="flex-1 sm:h-[336px] flex items-center justify-center p-8 text-xs text-[#7A756A]">
                No matching country found.
              </div>
            ) : (
              <div
                ref={listRef}
                onScroll={handleScroll}
                style={{ contain: 'layout style', willChange: 'scroll-position' }}
                className="relative flex-1 sm:h-[336px] sm:flex-none overflow-y-auto touch-scroll"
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
                        className={`w-full text-left px-4 flex items-center justify-between border-b border-[#F3F0E8] hover:bg-[#FAF8F4] active:bg-[#EFECE4] transition-colors ${
                          isSelected ? 'bg-[#EDF5F0]' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 pr-2">
                          <span className={`inline-flex items-center justify-center w-7 h-5 rounded font-mono text-[10px] font-bold shrink-0 ${
                            isSelected ? 'bg-[#14533C] text-white' : 'bg-[#EFECE4] text-[#44504A]'
                          }`}>
                            {o.code}
                          </span>
                          <span className="text-xs font-semibold text-[#14221D] truncate">{o.name}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] font-mono text-[#7A756A]">{o.currency}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-[#14533C]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`w-full min-h-[42px] flex items-center justify-between gap-2.5 bg-[#FAF8F4] hover:bg-white border border-[#DED8CA] hover:border-[#0F2922] rounded-xl text-[#14221D] transition-colors ${
          compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-sm'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center justify-center w-7 h-5 rounded bg-[#0F2922] text-[#F4F1EA] font-mono text-[10px] font-bold tracking-wider shrink-0">
            {selected.code}
          </span>
          <span className="font-semibold truncate">{selected.name}</span>
          <span className="text-[11px] font-mono text-[#6B726D] hidden sm:inline shrink-0">
            {selected.currency}
          </span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-[#7A756A] shrink-0" />
      </button>

      {modalNode && createPortal(modalNode, document.body)}
    </>
  );
});

export default OriginPicker;
