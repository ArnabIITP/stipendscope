import React, { useState, useMemo, useDeferredValue, useCallback, useRef, useEffect } from 'react';
import { Search, X, Building2, MapPin, ChevronRight, ChevronLeft, PlusCircle } from 'lucide-react';
import COUNTRIES from '../data/countries.json';
import UNIVERSITIES from '../data/universities.json';

const COUNTRY_BY_CODE = new Map(COUNTRIES.map(c => [c.code, c]));
const CITY_BY_ID = new Map(COUNTRIES.flatMap(c => c.cities.map(ct => [ct.id, ct])));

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

const UNIS_BY_CITY = new Map();
for (const u of INDEXED_UNIVERSITIES) {
  if (!UNIS_BY_CITY.has(u.cityId)) UNIS_BY_CITY.set(u.cityId, []);
  UNIS_BY_CITY.get(u.cityId).push(u);
}

const REGIONS = ['ALL', 'North America', 'Europe', 'Asia-Pacific', 'Middle East', 'Eurasia'];

const DestinationExplorer = React.memo(function DestinationExplorer({
  onSelectUniversity,
  onSelectCityCustom,
  initialMode = 'search',
  autoFocusSearch = false,
  listHeight = 256
}) {
  const [mode, setMode] = useState(initialMode); // 'search' | 'atlas'
  const [regionFilter, setRegionFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);

  // Desktop 3-Column Atlas & Mobile 3-Step Drill-Down state
  const [browseCountryCode, setBrowseCountryCode] = useState('US');
  const [browseCityId, setBrowseCityId] = useState('cambridge-ma');
  const [mobileAtlasStep, setMobileAtlasStep] = useState(1); // 1=Country, 2=City, 3=Institute
  const [customLabInput, setCustomLabInput] = useState('');

  // Virtualized scroll state
  const [scrollTop, setScrollTop] = useState(0);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (autoFocusSearch && mode === 'search' && window.innerWidth >= 640) {
      const id = requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
      return () => cancelAnimationFrame(id);
    }
  }, [autoFocusSearch, mode]);

  const filteredCountries = useMemo(() => {
    if (regionFilter === 'ALL') return COUNTRIES;
    return COUNTRIES.filter(c => c.region === regionFilter);
  }, [regionFilter]);

  useEffect(() => {
    if (!filteredCountries.some(c => c.code === browseCountryCode) && filteredCountries.length > 0) {
      const nextCountry = filteredCountries[0];
      setBrowseCountryCode(nextCountry.code);
      setBrowseCityId(nextCountry.cities[0]?.id || '');
      setMobileAtlasStep(1);
    }
  }, [filteredCountries, browseCountryCode]);

  const activeBrowseCountry = COUNTRY_BY_CODE.get(browseCountryCode) || filteredCountries[0] || COUNTRIES[0];
  const activeBrowseCity = activeBrowseCountry.cities.find(ct => ct.id === browseCityId) || activeBrowseCountry.cities[0];
  const unisInBrowseCity = UNIS_BY_CITY.get(activeBrowseCity?.id) || [];

  const filteredUnis = useMemo(() => {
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

  const handleScroll = useCallback((e) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  const ROW_HEIGHT = 64;
  const VIEWPORT_HEIGHT = listHeight;
  const OVERSCAN = 4;
  const totalHeight = filteredUnis.length * ROW_HEIGHT;
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleCount = Math.ceil(VIEWPORT_HEIGHT / ROW_HEIGHT) + OVERSCAN * 2;
  const endIndex = Math.min(filteredUnis.length, startIndex + visibleCount);
  const visibleUnis = mode === 'search' ? filteredUnis.slice(startIndex, endIndex) : [];

  return (
    <div className="space-y-3.5">
      {/* Mode Switch + Region Filter Row (Adapts cleanly down to 280px flip phones!) */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5">
        <div className="grid grid-cols-2 sm:inline-flex p-1 bg-[#EFECE4] rounded-xl border border-[#E2DCCE] w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setMode('search')}
            className={`flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'search' ? 'bg-white text-[#0F2922] shadow-xs' : 'text-[#5A655F] hover:text-[#14221D]'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Search Unis</span>
            <span className="hidden sm:inline">Quick University Search</span>
          </button>
          <button
            type="button"
            onClick={() => { setMode('atlas'); setMobileAtlasStep(1); }}
            className={`flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'atlas' ? 'bg-white text-[#0F2922] shadow-xs' : 'text-[#5A655F] hover:text-[#14221D]'
            }`}
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Country Atlas</span>
            <span className="hidden sm:inline">3-Column Atlas (Country → City → Uni)</span>
          </button>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto sm:flex-wrap no-scrollbar pb-0.5 sm:pb-0">
          {REGIONS.map(reg => (
            <button
              key={reg}
              type="button"
              onClick={() => setRegionFilter(reg)}
              className={`shrink-0 text-[11px] font-medium px-2.5 py-1.5 sm:py-1 rounded-full border transition-colors ${
                regionFilter === reg
                  ? 'bg-[#0F2922] text-[#F4F1EA] border-[#0F2922]'
                  : 'bg-[#FAF8F4] text-[#55605A] border-[#DED8CA] hover:border-[#0F2922]'
              }`}
            >
              {reg === 'ALL' ? 'All' : reg}
            </button>
          ))}
        </div>
      </div>

      {mode === 'search' ? (
        <div className="space-y-2.5">
          {/* Search Input (16px on mobile prevents iOS Safari zoom!) */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#8A8478] absolute left-3.5 top-3.5 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search MIT, NUS, CERN, KAUST, TU9, CCU, ISI..."
              className="w-full pl-10 pr-10 py-3 bg-[#FAF8F4] border border-[#DED8CA] focus:bg-white focus:border-[#0F2922] rounded-xl text-base sm:text-sm text-[#14221D] placeholder-[#8A8478] focus:outline-none transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-2.5 p-1 text-[#8A8478] hover:text-[#14221D]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Virtualized Results Box */}
          <div className="border border-[#E4DFD3] rounded-xl bg-white overflow-hidden">
            <div className="px-3.5 py-2 bg-[#FAF8F4] border-b border-[#EFECE4] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B726D]">
              <span>
                Showing <strong className="font-mono text-[#14221D]">{filteredUnis.length}</strong> flagship institutions
              </span>
              <button
                type="button"
                onClick={() => { setMode('atlas'); setMobileAtlasStep(1); }}
                className="text-[#14533C] font-semibold hover:underline"
              >
                Can't find your lab? Open Atlas →
              </button>
            </div>

            {filteredUnis.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-xs text-[#6B726D]">
                  No direct match in our {UNIVERSITIES.length} pre-mapped hubs. Use the <strong>Country Atlas</strong> to pick any city and enter a custom institute.
                </p>
                <button
                  type="button"
                  onClick={() => { setMode('atlas'); setMobileAtlasStep(1); }}
                  className="px-3.5 py-2 rounded-lg bg-[#0F2922] text-[#F4F1EA] text-xs font-semibold"
                >
                  Browse Country → City Atlas
                </button>
              </div>
            ) : (
              <div
                ref={listRef}
                onScroll={handleScroll}
                style={{ height: Math.min(VIEWPORT_HEIGHT, totalHeight), overflowY: 'auto', willChange: 'scroll-position' }}
                className="relative touch-scroll"
              >
                <div style={{ height: totalHeight, position: 'relative' }}>
                  {visibleUnis.map((u, idx) => {
                    const rowIndex = startIndex + idx;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => onSelectUniversity(u)}
                        style={{
                          position: 'absolute',
                          top: rowIndex * ROW_HEIGHT,
                          left: 0,
                          right: 0,
                          height: ROW_HEIGHT
                        }}
                        className="w-full text-left px-3.5 sm:px-4 border-b border-[#F3F0E8] hover:bg-[#FAF8F4] active:bg-[#EFECE4] flex items-center justify-between gap-2.5 group"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#14221D] group-hover:text-[#14533C] truncate">
                            {u.name}
                          </div>
                          <div className="text-xs text-[#6B726D] truncate mt-0.5">
                            {u._cityName}, {u._countryName} • <span className="text-[#4B5751]">{u.programNote}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {u.nationalBadge && (
                            <span className="hidden sm:inline-block text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#FAF8F4] text-[#44504A] border border-[#E4DFD3]">
                              {u.nationalBadge}
                            </span>
                          )}
                          <ChevronRight className="w-4 h-4 text-[#A39A8A] group-hover:text-[#0F2922]" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* ================= MOBILE & FLIP-PHONE SINGLE-PANE 3-STEP DRILL-DOWN (<768px) ================= */}
          <div className="md:hidden border border-[#DED8CA] rounded-xl bg-white overflow-hidden">
            {/* Breadcrumb Step Bar */}
            <div className="px-3 py-2.5 bg-[#FAF8F4] border-b border-[#EFECE4] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 text-[11px] font-semibold overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setMobileAtlasStep(1)}
                  className={`px-2 py-1 rounded-md shrink-0 ${mobileAtlasStep === 1 ? 'bg-[#0F2922] text-[#F4F1EA]' : 'text-[#14533C] bg-[#EDF5F0]'}`}
                >
                  1. {mobileAtlasStep > 1 ? activeBrowseCountry.code : 'Country'}
                </button>
                <ChevronRight className="w-3 h-3 text-[#A39A8A] shrink-0" />
                <button
                  type="button"
                  disabled={mobileAtlasStep < 2}
                  onClick={() => setMobileAtlasStep(2)}
                  className={`px-2 py-1 rounded-md shrink-0 truncate max-w-[110px] disabled:opacity-40 ${
                    mobileAtlasStep === 2 ? 'bg-[#0F2922] text-[#F4F1EA]' : mobileAtlasStep > 2 ? 'text-[#14533C] bg-[#EDF5F0]' : 'text-[#7A756A]'
                  }`}
                >
                  2. {mobileAtlasStep > 2 ? activeBrowseCity?.name : 'City'}
                </button>
                <ChevronRight className="w-3 h-3 text-[#A39A8A] shrink-0" />
                <span className={`px-2 py-1 rounded-md shrink-0 ${mobileAtlasStep === 3 ? 'bg-[#0F2922] text-[#F4F1EA]' : 'text-[#7A756A]'}`}>
                  3. Uni
                </span>
              </div>

              {mobileAtlasStep > 1 && (
                <button
                  type="button"
                  onClick={() => setMobileAtlasStep(s => Math.max(1, s - 1))}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#0F2922] px-2 py-1 rounded-md bg-white border border-[#DED8CA] shrink-0"
                >
                  <ChevronLeft className="w-3 h-3" /> Back
                </button>
              )}
            </div>

            {/* Step 1: Country List */}
            {mobileAtlasStep === 1 && (
              <div className="max-h-[46dvh] overflow-y-auto divide-y divide-[#F5F2EB] touch-scroll">
                {filteredCountries.map(c => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      setBrowseCountryCode(c.code);
                      setBrowseCityId(c.cities[0]?.id || '');
                      setCustomLabInput('');
                      setMobileAtlasStep(2);
                    }}
                    className="w-full text-left px-3.5 py-3 flex items-center justify-between text-xs text-[#14221D] hover:bg-[#FAF8F4] active:bg-[#EFECE4]"
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#EFECE4] text-[#44504A] shrink-0">
                        {c.code}
                      </span>
                      <span className="font-semibold truncate">{c.name}</span>
                    </span>
                    <span className="flex items-center gap-1 text-[11px] font-mono text-[#7A756A] shrink-0">
                      {c.cities.length} cities <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Step 2: City List */}
            {mobileAtlasStep === 2 && (
              <div className="max-h-[46dvh] overflow-y-auto divide-y divide-[#F5F2EB] touch-scroll">
                {activeBrowseCountry.cities.map(city => {
                  const count = (UNIS_BY_CITY.get(city.id) || []).length;
                  return (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() => {
                        setBrowseCityId(city.id);
                        setCustomLabInput('');
                        setMobileAtlasStep(3);
                      }}
                      className="w-full text-left px-3.5 py-3 flex items-center justify-between text-xs text-[#14221D] hover:bg-[#FAF8F4] active:bg-[#EFECE4]"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="font-semibold truncate">{city.name}</div>
                        <div className="text-[11px] font-mono text-[#7A756A]">
                          Shared ~${city.rentSharedUSD}/mo
                        </div>
                      </div>
                      <span className="flex items-center gap-1 text-[11px] font-mono text-[#55605A] shrink-0">
                        {count} uni{count === 1 ? '' : 's'} <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Step 3: Institutes + Custom Lab in City */}
            {mobileAtlasStep === 3 && (
              <div className="max-h-[50dvh] overflow-y-auto p-3 space-y-2 touch-scroll bg-[#FDFCFA]">
                {unisInBrowseCity.map(u => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => onSelectUniversity(u)}
                    className="w-full text-left p-3 rounded-xl bg-white border border-[#E4DFD3] active:border-[#0F2922] transition"
                  >
                    <div className="text-xs font-bold text-[#14221D]">{u.name}</div>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <span className="text-[11px] text-[#6B726D] truncate">{u.nationalBadge}</span>
                      <span className="text-[11px] font-mono font-semibold text-[#14533C] shrink-0">
                        {u.defaultCurrency} {u.defaultStipendMonthly.toLocaleString()}/m
                      </span>
                    </div>
                  </button>
                ))}

                <div className="p-3 rounded-xl bg-[#FAF8F4] border border-dashed border-[#CFC7B8] space-y-2">
                  <div className="text-xs font-semibold text-[#44504A] flex items-center gap-1.5">
                    <PlusCircle className="w-3.5 h-3.5 text-[#B4532A]" />
                    Other / Custom Lab in {activeBrowseCity?.name}
                  </div>
                  <input
                    type="text"
                    value={customLabInput}
                    onChange={(e) => setCustomLabInput(e.target.value)}
                    placeholder="Optional lab/college name..."
                    className="w-full px-3 py-2 bg-white border border-[#DED8CA] rounded-lg text-base sm:text-xs text-[#14221D] focus:outline-none focus:border-[#0F2922]"
                  />
                  <button
                    type="button"
                    onClick={() => onSelectCityCustom(activeBrowseCountry.code, activeBrowseCity.id, customLabInput.trim())}
                    className="w-full py-2.5 rounded-lg bg-[#0F2922] text-[#F4F1EA] text-xs font-semibold"
                  >
                    Open {activeBrowseCity?.name} Planner →
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ================= TABLET & DESKTOP 3-COLUMN CASCADING ATLAS (md: >=768px) ================= */}
          <div className="hidden md:grid md:grid-cols-12 border border-[#DED8CA] rounded-xl bg-white overflow-hidden">
            {/* Column 1: Countries */}
            <div className="md:col-span-4 border-r border-[#EFECE4] flex flex-col">
              <div className="px-3.5 py-2 bg-[#FAF8F4] border-b border-[#EFECE4] text-[10px] font-bold uppercase tracking-wider text-[#6B726D]">
                1. Country ({filteredCountries.length})
              </div>
              <div className="max-h-[280px] overflow-y-auto divide-y divide-[#F5F2EB]">
                {filteredCountries.map(c => {
                  const active = c.code === activeBrowseCountry.code;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => {
                        setBrowseCountryCode(c.code);
                        setBrowseCityId(c.cities[0]?.id || '');
                        setCustomLabInput('');
                      }}
                      className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between text-xs transition-colors ${
                        active ? 'bg-[#0F2922] text-[#F4F1EA] font-semibold' : 'text-[#2D3833] hover:bg-[#FAF8F4]'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                          active ? 'bg-white/15 text-[#F4F1EA]' : 'bg-[#EFECE4] text-[#55605A]'
                        }`}>
                          {c.code}
                        </span>
                        <span className="truncate">{c.name}</span>
                      </span>
                      <span className={`text-[10px] font-mono ${active ? 'text-[#C8D8D0]' : 'text-[#8A8478]'}`}>
                        {c.cities.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Column 2: Cities in Selected Country */}
            <div className="md:col-span-4 border-r border-[#EFECE4] flex flex-col">
              <div className="px-3.5 py-2 bg-[#FAF8F4] border-b border-[#EFECE4] text-[10px] font-bold uppercase tracking-wider text-[#6B726D]">
                2. City / Hub ({activeBrowseCountry.cities.length})
              </div>
              <div className="max-h-[280px] overflow-y-auto divide-y divide-[#F5F2EB]">
                {activeBrowseCountry.cities.map(city => {
                  const active = city.id === activeBrowseCity?.id;
                  const count = (UNIS_BY_CITY.get(city.id) || []).length;
                  return (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() => {
                        setBrowseCityId(city.id);
                        setCustomLabInput('');
                      }}
                      className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between text-xs transition-colors ${
                        active ? 'bg-[#EDF5F0] text-[#0F2922] font-semibold' : 'text-[#2D3833] hover:bg-[#FAF8F4]'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate">{city.name}</div>
                        <div className="text-[10px] font-mono text-[#7A756A]">
                          Shared ~${city.rentSharedUSD}/mo
                        </div>
                      </div>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-[#E4DFD3] text-[#55605A] shrink-0">
                        {count} uni{count === 1 ? '' : 's'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Column 3: Universities in Selected City + Custom Lab Option */}
            <div className="md:col-span-4 flex flex-col bg-[#FDFCFA]">
              <div className="px-3.5 py-2 bg-[#FAF8F4] border-b border-[#EFECE4] text-[10px] font-bold uppercase tracking-wider text-[#6B726D]">
                3. Institute in {activeBrowseCity?.name}
              </div>
              <div className="max-h-[280px] overflow-y-auto p-2 space-y-1.5 flex-1">
                {unisInBrowseCity.map(u => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => onSelectUniversity(u)}
                    className="w-full text-left p-2.5 rounded-xl bg-white border border-[#E4DFD3] hover:border-[#0F2922] hover:shadow-xs transition group"
                  >
                    <div className="text-xs font-semibold text-[#14221D] group-hover:text-[#14533C]">
                      {u.name}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <span className="text-[10px] text-[#6B726D] truncate">{u.nationalBadge}</span>
                      <span className="text-[10px] font-mono font-semibold text-[#14533C] shrink-0">
                        {u.defaultCurrency} {u.defaultStipendMonthly.toLocaleString()}/m
                      </span>
                    </div>
                  </button>
                ))}

                <div className="p-2.5 rounded-xl bg-[#FAF8F4] border border-dashed border-[#CFC7B8] space-y-2">
                  <div className="text-[11px] font-semibold text-[#44504A] flex items-center gap-1.5">
                    <PlusCircle className="w-3.5 h-3.5 text-[#B4532A]" />
                    Other / Custom Lab in {activeBrowseCity?.name}
                  </div>
                  <input
                    type="text"
                    value={customLabInput}
                    onChange={(e) => setCustomLabInput(e.target.value)}
                    placeholder="Optional lab/college name..."
                    className="w-full px-2.5 py-1.5 bg-white border border-[#DED8CA] rounded-lg text-xs text-[#14221D] focus:outline-none focus:border-[#0F2922]"
                  />
                  <button
                    type="button"
                    onClick={() => onSelectCityCustom(activeBrowseCountry.code, activeBrowseCity.id, customLabInput.trim())}
                    className="w-full py-1.5 rounded-lg bg-[#0F2922] hover:bg-[#173D33] text-[#F4F1EA] text-xs font-semibold transition-colors"
                  >
                    Open {activeBrowseCity?.name} Planner →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
});

export default DestinationExplorer;
