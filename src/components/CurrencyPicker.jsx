import React, { useState, useRef, useEffect, useMemo, useDeferredValue, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search, LocateFixed, Check, X, Coins } from 'lucide-react';
import CURRENCY_DATA from '../data/currencies.json';

const ROW_HEIGHT = 56;
const DEFAULT_VIEWPORT_HEIGHT = 324;
const OVERSCAN = 4;

const POPULAR_CODES = new Set(['USD', 'INR', 'EUR', 'GBP', 'CHF', 'CAD', 'SGD', 'JPY', 'TWD', 'AUD', 'AED', 'SAR', 'NGN', 'KES', 'ZAR', 'CNY']);
const AFRICA_CODES = new Set(['NGN','KES','ZAR','EGP','GHS','ETB','MAD','TZS','UGX','RWF','XOF','XAF','DZD','TND','ZMW','BWP','NAD','MUR','AOA','MZN','MWK','SDG','LYD','SOS','CDF','MGA','GMD','SLE','LRD','ZWL']);
const ASIA_CODES = new Set(['INR','SGD','JPY','CNY','HKD','TWD','KRW','AUD','NZD','PKR','BDT','NPR','LKR','BTN','MVR','IDR','VND','PHP','MYR','THB','MMK','KHR','LAK','BND','MNT','MOP','FJD','PGK']);
const EUROPE_CODES = new Set(['EUR','GBP','CHF','SEK','DKK','NOK','RUB','PLN','CZK','HUF','RON','BGN','ISK','UAH','RSD','BAM','ALL','MKD','MDL','BYN']);
const ME_CODES = new Set(['SAR','AED','QAR','KWD','BHD','OMR','JOD','ILS','TRY','IQD','IRR','LBP','KZT','UZS','AZN','GEL','AMD','AFN']);
const AMERICAS_CODES = new Set(['USD','CAD','BRL','MXN','ARS','CLP','COP','PEN','UYU','PYG','BOB','CRC','DOP','GTQ','HNL','JMD','TTD','VES']);

function getCurrencyGroup(code) {
  if (AFRICA_CODES.has(code)) return 'AF';
  if (ASIA_CODES.has(code)) return 'APAC';
  if (EUROPE_CODES.has(code)) return 'EU';
  if (ME_CODES.has(code)) return 'ME';
  if (AMERICAS_CODES.has(code)) return 'AM';
  return 'OTHER';
}

const GROUP_TABS = [
  { id: 'POPULAR', label: 'Popular' },
  { id: 'ALL', label: 'All Currencies' },
  { id: 'APAC', label: 'Asia-Pacific' },
  { id: 'AF', label: 'Africa' },
  { id: 'EU', label: 'Europe' },
  { id: 'ME', label: 'Middle East & CA' },
  { id: 'AM', label: 'Americas' }
];

const INDEXED_CURRENCIES = CURRENCY_DATA.currencies.map(c => ({
  ...c,
  _group: getCurrencyGroup(c.code),
  _popular: POPULAR_CODES.has(c.code),
  _search: `${c.code} ${c.name} ${c.countries} ${c.symbol}`.toLowerCase()
}));

const CURRENCY_BY_CODE = new Map(INDEXED_CURRENCIES.map(c => [c.code, c]));
const GROUP_COUNTS = GROUP_TABS.reduce((acc, t) => {
  acc[t.id] = t.id === 'POPULAR'
    ? INDEXED_CURRENCIES.filter(c => c._popular).length
    : t.id === 'ALL'
      ? INDEXED_CURRENCIES.length
      : INDEXED_CURRENCIES.filter(c => c._group === t.id).length;
  return acc;
}, {});
const DEFAULT_CURRENCY = INDEXED_CURRENCIES[0];

const CurrencyPicker = React.memo(function CurrencyPicker({
  value,
  onChange,
  onDetectGPS,
  detectingGPS,
  detectedLabel,
  compactTrigger = false,
  title = 'Display Currency (114 World Currencies)'
}) {
  const [open, setOpen] = useState(false);
  const [groupTab, setGroupTab] = useState('POPULAR');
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
      // Only auto-focus on non-touch/desktop viewports so mobile doesn't pop keyboard immediately over the browse list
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

  // Dynamically measure scroll container height (adapts cleanly to flip phones, landscape & mobile keyboards!)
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

  const selected = CURRENCY_BY_CODE.get(value) || DEFAULT_CURRENCY;

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (q) return INDEXED_CURRENCIES.filter(c => c._search.includes(q));
    if (groupTab === 'POPULAR') return INDEXED_CURRENCIES.filter(c => c._popular);
    if (groupTab === 'ALL') return INDEXED_CURRENCIES;
    return INDEXED_CURRENCIES.filter(c => c._group === groupTab);
  }, [deferredQuery, groupTab]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
    setScrollTop(0);
  }, [deferredQuery, groupTab]);

  const handleOpen = useCallback(() => {
    setQuery('');
    setScrollTop(0);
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
        aria-label={title}
        className="w-full sm:max-w-2xl bg-white border-t sm:border border-[#D8D1C1] rounded-t-2xl sm:rounded-2xl shadow-[0_24px_70px_rgba(15,30,25,0.28)] overflow-hidden flex flex-col h-[84dvh] sm:h-auto sm:max-h-[85dvh] modal-panel-anim safe-pb sm:pb-0"
      >
        {/* Mobile Sheet Handle */}
        <div className="sm:hidden flex justify-center pt-2 pb-0.5 bg-[#FAF8F4] shrink-0">
          <div className="w-10 h-1 rounded-full bg-[#CFC7B8]" />
        </div>

        {/* Header */}
        <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-[#FAF8F4] border-b border-[#E7E2D6] flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#FDF2EC] border border-[#F0D5C6] flex items-center justify-center shrink-0">
              <Coins className="w-4 h-4 text-[#B4532A]" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#0F2922] truncate">{title}</div>
              <div className="text-[11px] text-[#6B726D] truncate">Search code, currency name, or country</div>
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

        {/* Search + GPS Row (16px text on mobile prevents iOS Safari zoom!) */}
        <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-[#EFECE4] bg-white flex flex-col sm:flex-row gap-2 shrink-0">
          <div className="relative flex-1">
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
              placeholder="Search INR, Rupee, NGN, Euro, Yen..."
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
          <button
            type="button"
            onClick={() => {
              onDetectGPS();
              setOpen(false);
            }}
            disabled={detectingGPS}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#EDF5F0] hover:bg-[#DFEDE5] border border-[#B8D8C6] text-xs font-semibold text-[#14533C] transition-colors shrink-0"
          >
            <LocateFixed className={`w-3.5 h-3.5 ${detectingGPS ? 'animate-spin' : ''}`} />
            {detectingGPS ? 'Locating...' : detectedLabel ? `GPS (${detectedLabel})` : 'Use Browser GPS'}
          </button>
        </div>

        {/* Two-Pane Body — Flex-column on mobile so scroll area automatically fills exact remaining dvh! */}
        <div className="flex flex-col sm:grid sm:grid-cols-12 overflow-hidden min-h-0 flex-1">
          <div className="sm:col-span-4 border-b sm:border-b-0 sm:border-r border-[#EFECE4] bg-[#FAF8F4]/80 p-2 flex sm:flex-col gap-1 overflow-x-auto sm:overflow-y-auto no-scrollbar shrink-0">
            {GROUP_TABS.map(tab => {
              const active = !query.trim() && groupTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setGroupTab(tab.id);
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
                    {GROUP_COUNTS[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="sm:col-span-8 bg-white overflow-hidden flex-1 min-h-0 flex flex-col">
            {filtered.length === 0 ? (
              <div className="flex-1 sm:h-[324px] flex items-center justify-center p-8 text-xs text-[#7A756A]">
                No matching currency found.
              </div>
            ) : (
              <div
                ref={listRef}
                onScroll={handleScroll}
                style={{ contain: 'layout style', willChange: 'scroll-position' }}
                className="relative flex-1 sm:h-[324px] sm:flex-none overflow-y-auto touch-scroll"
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
                        className={`w-full text-left px-4 flex items-center justify-between border-b border-[#F3F0E8] hover:bg-[#FAF8F4] active:bg-[#EFECE4] transition-colors ${
                          isSelected ? 'bg-[#EDF5F0]' : ''
                        }`}
                      >
                        <div className="min-w-0 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#0F2922]">{c.code}</span>
                            <span className="text-xs font-medium text-[#14221D] truncate">{c.name}</span>
                          </div>
                          <div className="text-[11px] text-[#7A756A] truncate mt-0.5">{c.countries}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-mono text-[#5D6660] bg-[#FAF8F4] border border-[#E7E2D6] px-2 py-0.5 rounded">
                            {c.symbol.trim()}
                          </span>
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
        className={compactTrigger
          ? "h-full min-h-[42px] flex items-center justify-between gap-1.5 px-3 py-2 rounded-xl bg-[#FAF8F4] hover:bg-white border border-[#DED8CA] hover:border-[#0F2922] text-xs font-mono font-bold text-[#0F2922] transition-colors shrink-0"
          : "min-h-[36px] flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white border border-[#DED8CA] hover:border-[#0F2922] text-xs font-medium text-[#14221D] shadow-[0_1px_2px_rgba(20,34,29,0.04)] transition-colors"
        }
      >
        {!compactTrigger && <span className="text-[#7A756A] hidden md:inline">Currency</span>}
        <span className="font-mono font-bold text-[#0F2922]">{selected.code}</span>
        {!compactTrigger && <span className="text-[#6B726D] hidden min-[350px]:inline">({selected.symbol.trim()})</span>}
        <ChevronDown className="w-3.5 h-3.5 text-[#7A756A] shrink-0" />
      </button>

      {modalNode && createPortal(modalNode, document.body)}
    </>
  );
});

export default CurrencyPicker;
