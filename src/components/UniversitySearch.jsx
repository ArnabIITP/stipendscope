import React, { useState, useRef, useEffect, useMemo, useDeferredValue, useCallback } from 'react';
import { Search, X } from 'lucide-react';
import COUNTRIES from '../data/countries.json';
import UNIVERSITIES from '../data/universities.json';

const COUNTRY_BY_CODE = new Map(COUNTRIES.map(c => [c.code, c]));
const CITY_BY_ID = new Map(
  COUNTRIES.flatMap(c => c.cities.map(ct => [ct.id, ct]))
);

// Pre-index & pre-sort all 286 universities once at module load
const INDEXED_UNIVERSITIES = UNIVERSITIES.map(u => {
  const country = COUNTRY_BY_CODE.get(u.countryCode);
  const city = CITY_BY_ID.get(u.cityId);
  return {
    ...u,
    _countryName: country?.name || '',
    _region: country?.region || '',
    _cityName: city?.name || '',
    _search: `${u.name} ${u.shortName} ${u.nationalBadge || ''} ${u.aliases || ''} ${u.programNote} ${country?.name || ''} ${city?.name || ''}`.toLowerCase()
  };
}).sort((a, b) => (a.qsRank || 9999) - (b.qsRank || 9999));

const UniversitySearch = React.memo(function UniversitySearch({
  value,
  onSelectUniversity,
  onSwitchToLocation,
  regionFilter = 'ALL',
  compact = false,
  placeholder = 'Search MIT, NUS, CERN, KAUST, TU Darmstadt, CCU Chiayi, Minnesota, ISI Kolkata, CMI...'
}) {
  const [query, setQuery] = useState(value || '');
  const [open, setOpen] = useState(false);
  const [scrollTop, setScrollTop] = useState(0);
  const deferredQuery = useDeferredValue(query);

  const containerRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    setQuery(value || '');
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler, { passive: true });
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/) : null;
    return INDEXED_UNIVERSITIES.filter(u => {
      if (regionFilter !== 'ALL' && u._region !== regionFilter) return false;
      if (!tokens) return true;
      for (let i = 0; i < tokens.length; i++) {
        if (!u._search.includes(tokens[i])) return false;
      }
      return true;
    });
  }, [deferredQuery, regionFilter]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
    setScrollTop(0);
  }, [deferredQuery, regionFilter]);

  const handleSelect = useCallback((u) => {
    setQuery(u.name);
    setOpen(false);
    onSelectUniversity(u);
  }, [onSelectUniversity]);

  const handleScroll = useCallback((e) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  const rowHeight = compact ? 52 : 60;
  const viewportHeight = compact ? 280 : 320;
  const overscan = 4;

  const totalHeight = filtered.length * rowHeight;
  const startIndex = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const visibleCount = Math.ceil(viewportHeight / rowHeight) + overscan * 2;
  const endIndex = Math.min(filtered.length, startIndex + visibleCount);
  const visibleItems = open ? filtered.slice(startIndex, endIndex) : [];

  return (
    <div className="relative" ref={containerRef}>
      <Search className={`${compact ? 'w-3.5 h-3.5 left-3 top-3' : 'w-4 h-4 left-4 top-3.5'} text-stone-400 absolute pointer-events-none`} />
      <input
        type="text"
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          if (!open) setOpen(true);
        }}
        placeholder={placeholder}
        className={
          compact
            ? 'w-full pl-9 pr-8 py-2 bg-stone-50 border border-stone-200 focus:bg-white focus:border-stone-900 rounded-xl text-xs font-medium text-stone-900 focus:outline-none'
            : 'w-full pl-11 pr-10 py-3 bg-stone-50 border border-stone-200 focus:bg-white focus:border-stone-900 rounded-xl text-sm text-stone-900 placeholder-stone-400 focus:outline-none transition-colors'
        }
      />
      {query && (
        <button
          type="button"
          onClick={() => {
            setQuery('');
            setOpen(true);
          }}
          className={`${compact ? 'right-2.5 top-2.5' : 'right-3.5 top-3.5'} absolute text-stone-400 hover:text-stone-700`}
        >
          <X className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        </button>
      )}

      {open && (
        <div
          style={{ contain: 'layout style' }}
          className="absolute z-40 mt-1.5 w-full bg-white border border-stone-200 rounded-xl shadow-xl overflow-hidden"
        >
          {filtered.length === 0 ? (
            <div className="p-5 text-center space-y-2">
              <p className="text-xs text-stone-500">
                Not in our {UNIVERSITIES.length} pre-mapped hubs? Switch to <strong>Country → City</strong> to model any city or custom lab.
              </p>
              {onSwitchToLocation && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onSwitchToLocation();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-semibold"
                >
                  Switch to Country → City
                </button>
              )}
            </div>
          ) : (
            <div
              ref={listRef}
              onScroll={handleScroll}
              style={{ height: Math.min(viewportHeight, totalHeight), overflowY: 'auto', willChange: 'scroll-position' }}
              className="relative"
            >
              <div style={{ height: totalHeight, position: 'relative' }}>
                {visibleItems.map((u, idx) => {
                  const rowIndex = startIndex + idx;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleSelect(u)}
                      style={{
                        position: 'absolute',
                        top: rowIndex * rowHeight,
                        left: 0,
                        right: 0,
                        height: rowHeight
                      }}
                      className={`w-full text-left border-b border-stone-100 hover:bg-stone-50 flex items-center justify-between gap-2 ${
                        compact ? 'px-3.5' : 'px-4'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className={`${compact ? 'text-xs' : 'text-sm'} font-semibold text-stone-900 truncate`}>
                          {u.name}
                        </div>
                        <div className={`${compact ? 'text-[11px]' : 'text-xs'} text-stone-500 truncate`}>
                          {u._cityName}, {u._countryName} {!compact && `• ${u.programNote}`}
                        </div>
                      </div>
                      {!compact && u.nationalBadge && (
                        <span className="shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200">
                          {u.nationalBadge}
                        </span>
                      )}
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

export default UniversitySearch;
