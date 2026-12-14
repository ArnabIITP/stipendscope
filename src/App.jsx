import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search, Globe, Building2, MapPin, DollarSign, Home, ShieldCheck,
  Plane, Calculator, Sparkles, CheckCircle2, AlertTriangle, Info,
  ArrowRight, Scale, RefreshCw, ChevronDown, Landmark, Calendar, Award, Plus, X
} from 'lucide-react';
import COUNTRIES from './data/countries.json';
import UNIVERSITIES from './data/universities.json';
import VISA_DATA from './data/visas.json';
import { calculateTaxAndNet, getUsdRate } from './utils/calculator';

const PRESET_QUICK_PICKS = [
  { label: 'KAUST VSRP ($1,000 + Housing)', uniId: 'kaust', stipend: 1000, currency: 'USD', housing: true, duration: 6 },
  { label: 'CERN Geneva (Tax-Free)', uniId: 'cern', stipend: 3450, currency: 'CHF', housing: false, duration: 6 },
  { label: 'MIT Visiting Scholar', uniId: 'mit', stipend: 3800, currency: 'USD', housing: false, duration: 6 },
  { label: 'ETH Zurich Fellow', uniId: 'eth-zurich', stipend: 2100, currency: 'CHF', housing: false, duration: 6 },
  { label: 'MBZUAI Abu Dhabi (0% Tax)', uniId: 'mbzuai', stipend: 5500, currency: 'AED', housing: true, duration: 6 },
  { label: 'OIST Okinawa (+ Housing)', uniId: 'oist', stipend: 72000, currency: 'JPY', housing: true, duration: 6 },
];

export default function App() {
  // Search Mode: 'university' or 'location'
  const [searchMode, setSearchMode] = useState('university');

  // Core Selection State
  const [selectedCountryCode, setSelectedCountryCode] = useState('SA');
  const [selectedCityId, setSelectedCityId] = useState('thuwal-sa');
  const [selectedUniId, setSelectedUniId] = useState('kaust');

  // Autocomplete Search Input State
  const [uniQuery, setUniQuery] = useState('King Abdullah University of Science and Technology (KAUST)');
  const [showUniDropdown, setShowUniDropdown] = useState(false);
  const [regionFilter, setRegionFilter] = useState('ALL');
  const uniDropdownRef = useRef(null);

  // Financial & Personal Parameters
  const [citizenshipCode, setCitizenshipCode] = useState('IN');
  const [stipendAmount, setStipendAmount] = useState(1000);
  const [inputCurrency, setInputCurrency] = useState('USD');
  const [stipendType, setStipendType] = useState('auto'); // 'auto' | 'scholarship' | 'employment' | 'international_org'
  const [durationMonths, setDurationMonths] = useState(6);

  // Housing & Living Cost State
  const [housingProvided, setHousingProvided] = useState(true);
  const [housingType, setHousingType] = useState('shared'); // 'shared' | 'studio'
  const [customRentUSD, setCustomRentUSD] = useState('');
  const [includeLivingCosts, setIncludeLivingCosts] = useState(true);

  // Display Currency & Comparison Pinning
  const [displayCurrency, setDisplayCurrency] = useState('USD');
  const [pinnedOffers, setPinnedOffers] = useState([]);

  // Live FX Rates State
  const [liveRates, setLiveRates] = useState(null);
  const [rateMeta, setRateMeta] = useState({ source: '2026 Verified Reference', updatedAt: 'Dec 2026' });
  const [loadingRates, setLoadingRates] = useState(false);

  const fetchLiveRates = async () => {
    setLoadingRates(true);
    try {
      const res = await fetch('/api/live-rates');
      if (res.ok) {
        const json = await res.json();
        if (json.usdPerUnit) {
          setLiveRates(json.usdPerUnit);
          setRateMeta({
            source: json.source === 'live-open-er-api' ? 'Live FX Feed + 2026 Tax Rules' : '2026 Verified Reference',
            updatedAt: new Date(json.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
          });
        }
      }
    } catch {
      // Fallback to built-in 2026 rates seamlessly
    } finally {
      setLoadingRates(false);
    }
  };

  useEffect(() => {
    fetchLiveRates();
  }, []);

  // Close university dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (uniDropdownRef.current && !uniDropdownRef.current.contains(e.target)) {
        setShowUniDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Derived active objects
  const selectedCountry = useMemo(
    () => COUNTRIES.find(c => c.code === selectedCountryCode) || COUNTRIES[0],
    [selectedCountryCode]
  );

  const selectedCity = useMemo(
    () => selectedCountry.cities.find(city => city.id === selectedCityId) || selectedCountry.cities[0],
    [selectedCountry, selectedCityId]
  );

  const selectedUniversity = useMemo(
    () => UNIVERSITIES.find(u => u.id === selectedUniId) || null,
    [selectedUniId]
  );

  // Filtered Universities for Autocomplete
  const filteredUniversities = useMemo(() => {
    const q = uniQuery.trim().toLowerCase();
    return UNIVERSITIES.filter(u => {
      const country = COUNTRIES.find(c => c.code === u.countryCode);
      if (regionFilter !== 'ALL' && country?.region !== regionFilter) return false;
      if (!q) return true;
      const city = country?.cities.find(ct => ct.id === u.cityId);
      return (
        u.name.toLowerCase().includes(q) ||
        u.shortName.toLowerCase().includes(q) ||
        (country?.name.toLowerCase().includes(q)) ||
        (city?.name.toLowerCase().includes(q))
      );
    }).sort((a, b) => (a.qsRank || 999) - (b.qsRank || 999));
  }, [uniQuery, regionFilter]);

  // Cities in selected country & universities in selected city
  const availableCountries = useMemo(() => {
    if (regionFilter === 'ALL') return COUNTRIES;
    return COUNTRIES.filter(c => c.region === regionFilter);
  }, [regionFilter]);

  const universitiesInCity = useMemo(
    () => UNIVERSITIES.filter(u => u.cityId === selectedCity.id),
    [selectedCity]
  );

  // Handlers
  const handleSelectUniversity = (uni) => {
    const country = COUNTRIES.find(c => c.code === uni.countryCode);
    setSelectedUniId(uni.id);
    setSelectedCountryCode(uni.countryCode);
    setSelectedCityId(uni.cityId);
    setUniQuery(uni.name);
    setShowUniDropdown(false);
    setStipendAmount(uni.defaultStipendMonthly);
    setInputCurrency(uni.defaultCurrency || country?.currency || 'USD');
    setHousingProvided(Boolean(uni.housingIncludedDefault));
    setCustomRentUSD('');
    setStipendType('auto');
  };

  const handleCountryChange = (newCode) => {
    const country = COUNTRIES.find(c => c.code === newCode);
    if (!country) return;
    setSelectedCountryCode(newCode);
    const firstCity = country.cities[0];
    setSelectedCityId(firstCity.id);
    const cityUnis = UNIVERSITIES.filter(u => u.cityId === firstCity.id);
    if (cityUnis.length > 0) {
      setSelectedUniId(cityUnis[0].id);
      setUniQuery(cityUnis[0].name);
      setHousingProvided(Boolean(cityUnis[0].housingIncludedDefault));
    } else {
      setSelectedUniId('');
      setUniQuery('');
    }
    setInputCurrency(country.currency);
    setCustomRentUSD('');
  };

  const handleCityChange = (newCityId) => {
    setSelectedCityId(newCityId);
    const cityUnis = UNIVERSITIES.filter(u => u.cityId === newCityId);
    if (cityUnis.length > 0) {
      setSelectedUniId(cityUnis[0].id);
      setUniQuery(cityUnis[0].name);
      setHousingProvided(Boolean(cityUnis[0].housingIncludedDefault));
    } else {
      setSelectedUniId('');
      setUniQuery('');
    }
    setCustomRentUSD('');
  };

  const applyQuickPick = (pick) => {
    const uni = UNIVERSITIES.find(u => u.id === pick.uniId);
    if (!uni) return;
    handleSelectUniversity(uni);
    setStipendAmount(pick.stipend);
    setInputCurrency(pick.currency);
    setHousingProvided(pick.housing);
    setDurationMonths(pick.duration);
  };

  // Run Core Calculation
  const result = useMemo(() => {
    return calculateTaxAndNet({
      country: selectedCountry,
      city: selectedCity,
      university: selectedUniversity,
      citizenshipCode,
      stipendMonthlyInput: Number(stipendAmount) || 0,
      inputCurrency,
      stipendType,
      durationMonths: Number(durationMonths) || 1,
      housingProvided,
      housingType,
      customRentMonthlyUSD: customRentUSD,
      includeLivingCosts,
      liveRates
    });
  }, [
    selectedCountry, selectedCity, selectedUniversity, citizenshipCode,
    stipendAmount, inputCurrency, stipendType, durationMonths,
    housingProvided, housingType, customRentUSD, includeLivingCosts, liveRates
  ]);

  // Currency Formatter
  const formatMoney = (amountUSD, targetCurr = displayCurrency) => {
    const rate = getUsdRate(targetCurr, selectedCountry, liveRates);
    const val = amountUSD / rate;
    const symbols = {
      USD: '$', INR: '₹', EUR: '€', GBP: '£', CHF: 'CHF ', CAD: 'CA$',
      AUD: 'A$', SGD: 'S$', JPY: '¥', KRW: '₩', CNY: '¥', SAR: 'SAR ', AED: 'AED ', QAR: 'QAR '
    };
    const sym = symbols[targetCurr] || `${targetCurr} `;
    const decimals = ['JPY', 'KRW', 'INR'].includes(targetCurr) ? 0 : 0;
    const sign = val < 0 ? '-' : '';
    return `${sign}${sym}${Math.abs(Math.round(val)).toLocaleString('en-US', { maximumFractionDigits: decimals })}`;
  };

  const handlePinOffer = () => {
    const entry = {
      id: `${Date.now()}`,
      title: selectedUniversity ? selectedUniversity.shortName : `${selectedCity.name}`,
      countryName: selectedCountry.name,
      cityName: selectedCity.name,
      durationMonths,
      housingProvided,
      grossMonthlyUSD: result.grossMonthlyUSD,
      monthlyTaxUSD: result.monthlyTaxUSD,
      monthlyRentUSD: result.monthlyRentUSD,
      monthlyNetSavingsUSD: result.monthlyNetSavingsUSD,
      visaName: result.visaInfo.visaName,
      visaFeeUSD: result.visaInfo.totalFeeUSD,
      totalNetAfterEverythingUSD: result.totals.totalNetAfterEverythingUSD
    };
    setPinnedOffers(prev => [entry, ...prev.slice(0, 3)]);
  };

  const removePinned = (id) => {
    setPinnedOffers(prev => prev.filter(p => p.id !== id));
  };

  // All supported input currencies
  const currencyOptions = useMemo(() => {
    const set = new Set(['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'AUD', 'SGD', 'JPY', 'KRW', 'CNY', 'TWD', 'NZD', 'SAR', 'AED', 'QAR', 'INR', 'RUB', 'SEK', 'DKK', 'NOK']);
    return Array.from(set);
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Globe className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg tracking-tight text-white">StipendScope</span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                  2026 Live Engine
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">
                Global Research Stipend, Tax, Housing &amp; Visa Intelligence
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Display Currency Switcher */}
            <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5">
              <span className="text-xs text-slate-400 hidden md:inline">Display in:</span>
              <select
                value={displayCurrency}
                onChange={(e) => setDisplayCurrency(e.target.value)}
                className="bg-transparent text-xs font-semibold text-cyan-300 focus:outline-none cursor-pointer"
              >
                <option value="USD" className="bg-slate-900">USD ($)</option>
                <option value="INR" className="bg-slate-900">INR (₹)</option>
                <option value="EUR" className="bg-slate-900">EUR (€)</option>
                <option value="GBP" className="bg-slate-900">GBP (£)</option>
                <option value="CHF" className="bg-slate-900">CHF</option>
                <option value="CAD" className="bg-slate-900">CAD</option>
                <option value="SGD" className="bg-slate-900">SGD</option>
                <option value="AED" className="bg-slate-900">AED</option>
                <option value="SAR" className="bg-slate-900">SAR</option>
              </select>
            </div>

            <button
              onClick={fetchLiveRates}
              title="Refresh live exchange rates"
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${loadingRates ? 'animate-spin' : ''}`} />
              <span className="hidden lg:inline">{rateMeta.source}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Quick Scenario Strip */}
      <div className="border-b border-slate-800/60 bg-slate-900/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <span className="text-xs font-medium text-slate-400 shrink-0 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Quick Presets:
          </span>
          {PRESET_QUICK_PICKS.map((pick, idx) => (
            <button
              key={idx}
              onClick={() => applyQuickPick(pick)}
              className="text-xs shrink-0 px-2.5 py-1 rounded-md bg-slate-800/80 hover:bg-indigo-600/30 hover:text-indigo-200 border border-slate-700/70 text-slate-300 transition"
            >
              {pick.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: Interactive Filter & Input Workbench (5 cols) */}
        <section className="lg:col-span-5 space-y-5">
          {/* Card 1: Destination Discovery Mode */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <Landmark className="w-4 h-4 text-indigo-400" />
                1. Choose Destination
              </h2>
              <span className="text-[11px] text-slate-400">
                {COUNTRIES.length} Major Economies • {UNIVERSITIES.length} QS Hubs
              </span>
            </div>

            {/* Region Pill Filter */}
            <div className="flex flex-wrap gap-1.5 mb-4">
              {['ALL', 'North America', 'Europe', 'Asia-Pacific', 'Middle East', 'Eurasia'].map(reg => (
                <button
                  key={reg}
                  onClick={() => setRegionFilter(reg)}
                  className={`text-xs px-2.5 py-1 rounded-lg font-medium transition ${
                    regionFilter === reg
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-800/70 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {reg === 'ALL' ? 'All Regions' : reg}
                </button>
              ))}
            </div>

            {/* Dual Search Mode Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-950 rounded-xl border border-slate-800 mb-4">
              <button
                onClick={() => setSearchMode('university')}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition ${
                  searchMode === 'university'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                Search by University
              </button>
              <button
                onClick={() => setSearchMode('location')}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition ${
                  searchMode === 'location'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                Country → City
              </button>
            </div>

            {searchMode === 'university' ? (
              <div className="space-y-3" ref={uniDropdownRef}>
                <label className="block text-xs font-medium text-slate-400">
                  University / Research Institute (QS Ranked &amp; Premier Labs)
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={uniQuery}
                    onFocus={() => setShowUniDropdown(true)}
                    onChange={(e) => {
                      setUniQuery(e.target.value);
                      setShowUniDropdown(true);
                    }}
                    placeholder="Type MIT, KAUST, CERN, ETH, NUS, TU Darmstadt..."
                    className="w-full pl-10 pr-9 py-2.5 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none"
                  />
                  {uniQuery && (
                    <button
                      onClick={() => {
                        setUniQuery('');
                        setShowUniDropdown(true);
                      }}
                      className="absolute right-3 top-3 text-slate-500 hover:text-slate-300"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}

                  {showUniDropdown && (
                    <div className="absolute z-40 mt-1.5 w-full max-h-72 overflow-y-auto bg-slate-900 border border-slate-700 rounded-xl shadow-2xl divide-y divide-slate-800/80">
                      {filteredUniversities.length === 0 ? (
                        <div className="p-4 text-xs text-slate-400 text-center">
                          No matching institution in the selected region/country list.
                        </div>
                      ) : (
                        filteredUniversities.map(u => {
                          const c = COUNTRIES.find(ct => ct.code === u.countryCode);
                          const city = c?.cities.find(ct => ct.id === u.cityId);
                          return (
                            <button
                              key={u.id}
                              onClick={() => handleSelectUniversity(u)}
                              className="w-full text-left px-3.5 py-2.5 hover:bg-indigo-600/20 transition flex items-start justify-between gap-2"
                            >
                              <div>
                                <div className="text-sm font-medium text-white">{u.name}</div>
                                <div className="text-xs text-slate-400">
                                  {city?.name}, {c?.name} • <span className="text-indigo-300">{u.programNote}</span>
                                </div>
                              </div>
                              {u.qsRank > 0 && (
                                <span className="shrink-0 text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700">
                                  QS #{u.qsRank}
                                </span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {/* Active Resolved Location Pill */}
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-300">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-800/90 border border-slate-700/70 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-cyan-400" /> {selectedCountry.name}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-800/90 border border-slate-700/70 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-400" /> {selectedCity.name}
                  </span>
                  {selectedUniversity?.qsRank > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 font-mono">
                      QS Rank #{selectedUniversity.qsRank}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Country</label>
                    <select
                      value={selectedCountryCode}
                      onChange={(e) => handleCountryChange(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl text-sm text-white focus:outline-none"
                    >
                      {availableCountries.map(c => (
                        <option key={c.code} value={c.code}>{c.name} ({c.currency})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">City / Research Hub</label>
                    <select
                      value={selectedCity.id}
                      onChange={(e) => handleCityChange(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl text-sm text-white focus:outline-none"
                    >
                      {selectedCountry.cities.map(city => (
                        <option key={city.id} value={city.id}>{city.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    Host Institution in {selectedCity.name} (Optional)
                  </label>
                  <select
                    value={selectedUniId}
                    onChange={(e) => {
                      const u = UNIVERSITIES.find(item => item.id === e.target.value);
                      if (u) handleSelectUniversity(u);
                      else setSelectedUniId('');
                    }}
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl text-sm text-white focus:outline-none"
                  >
                    <option value="">General City / Custom Lab Estimate</option>
                    {universitiesInCity.map(u => (
                      <option key={u.id} value={u.id}>
                        {u.name} {u.qsRank > 0 ? `(QS #${u.qsRank})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Card 2: Stipend, Housing & Citizenship Controls */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Calculator className="w-4 h-4 text-cyan-400" />
              2. Stipend, Accommodation &amp; Visa Inputs
            </h2>

            {/* Monthly Stipend Input */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-400">Monthly Gross Stipend</label>
                {selectedUniversity && (
                  <button
                    onClick={() => {
                      setStipendAmount(selectedUniversity.defaultStipendMonthly);
                      setInputCurrency(selectedUniversity.defaultCurrency);
                      setHousingProvided(Boolean(selectedUniversity.housingIncludedDefault));
                    }}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300 underline"
                  >
                    Auto-fill typical {selectedUniversity.shortName} offer
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <select
                  value={inputCurrency}
                  onChange={(e) => setInputCurrency(e.target.value)}
                  className="w-28 px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm font-mono font-semibold text-cyan-300 focus:outline-none"
                >
                  {currencyOptions.map(curr => (
                    <option key={curr} value={curr}>{curr}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={stipendAmount}
                  onChange={(e) => setStipendAmount(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl text-base font-mono font-semibold text-white focus:outline-none"
                />
              </div>
            </div>

            {/* Stipend Tax Classification */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Stipend Legal Classification (Affects Tax Rules)
              </label>
              <select
                value={stipendType}
                onChange={(e) => setStipendType(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-slate-200 focus:outline-none"
              >
                <option value="auto">
                  Auto-Detect ({selectedUniversity?.stipendType === 'international_org' ? 'International Org (CERN)' : selectedUniversity?.stipendType === 'employment' ? 'Salaried Research Contract' : 'Academic Scholarship / Fellowship'})
                </option>
                <option value="scholarship">Academic Scholarship / Fellowship / Grant</option>
                <option value="employment">Paid Employment / Salaried Research Assistant</option>
                <option value="international_org">International Organization (CERN / UN Treaty)</option>
              </select>
            </div>

            {/* Accommodation Provided Checkbox & Rent Mode */}
            <div className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800 space-y-3">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={housingProvided}
                  onChange={(e) => setHousingProvided(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-600 text-indigo-600 focus:ring-indigo-500 bg-slate-900"
                />
                <div>
                  <span className="text-sm font-medium text-white block">
                    Accommodation Provided by University / Institute
                  </span>
                  <span className="text-xs text-slate-400">
                    {housingProvided
                      ? 'Checked: $0 out-of-pocket rent deducted from your stipend.'
                      : `Unchecked: Deducting ${selectedCity.name} market rent from your net stipend.`}
                  </span>
                </div>
              </label>

              {!housingProvided && (
                <div className="pt-2 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Housing Type</label>
                    <select
                      value={housingType}
                      onChange={(e) => {
                        setHousingType(e.target.value);
                        setCustomRentUSD('');
                      }}
                      className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
                    >
                      <option value="shared">Shared / Dorm (~${selectedCity.rentSharedMonthlyUSD}/mo)</option>
                      <option value="studio">Private Studio (~${selectedCity.rentStudioMonthlyUSD}/mo)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Custom Rent (USD/mo)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder={`Auto: $${result.defaultRentUSD}`}
                      value={customRentUSD}
                      onChange={(e) => setCustomRentUSD(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono text-white placeholder-slate-500"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Citizenship & Duration */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Your Passport / Citizenship
                </label>
                <select
                  value={citizenshipCode}
                  onChange={(e) => setCitizenshipCode(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none"
                >
                  {VISA_DATA.citizenships.map(cit => (
                    <option key={cit.code} value={cit.code}>
                      {cit.flag} {cit.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Duration: <span className="text-cyan-300 font-mono font-bold">{durationMonths} {durationMonths === 1 ? 'Month' : 'Months'}</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min="1"
                    max="24"
                    value={durationMonths}
                    onChange={(e) => setDurationMonths(Number(e.target.value))}
                    className="w-full accent-indigo-500 cursor-pointer"
                  />
                  <input
                    type="number"
                    min="1"
                    max="36"
                    value={durationMonths}
                    onChange={(e) => setDurationMonths(Math.max(1, Number(e.target.value)))}
                    className="w-16 px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs font-mono text-center text-white"
                  />
                </div>
              </div>
            </div>

            {/* Living Expenses Toggle */}
            <label className="flex items-center justify-between pt-1 cursor-pointer select-none">
              <span className="text-xs text-slate-400">
                Include Food, Transit &amp; Health Insurance (~${selectedCity.livingMonthlyUSD + selectedCity.transitMonthlyUSD + selectedCity.healthInsMonthlyUSD}/mo)
              </span>
              <input
                type="checkbox"
                checked={includeLivingCosts}
                onChange={(e) => setIncludeLivingCosts(e.target.checked)}
                className="w-4 h-4 rounded border-slate-600 text-indigo-600 bg-slate-900"
              />
            </label>
          </div>
        </section>

        {/* RIGHT COLUMN: Live Financial, Tax & Visa Analytics (7 cols) */}
        <section className="lg:col-span-7 space-y-5">
          {/* Top KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
              <div className="text-xs text-slate-400 flex items-center justify-between">
                <span>Monthly After-Tax</span>
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="mt-2 text-2xl font-bold font-mono text-white">
                {formatMoney(result.netAfterTaxMonthlyUSD)}
                <span className="text-xs font-normal text-slate-400">/mo</span>
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Tax deducted: <span className="text-rose-400 font-mono">-{formatMoney(result.monthlyTaxUSD)}</span> ({result.effectiveTaxRate.toFixed(1)}%)
              </div>
            </div>

            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
              <div className="text-xs text-slate-400 flex items-center justify-between">
                <span>Monthly Net Savings</span>
                <DollarSign className="w-4 h-4 text-cyan-400" />
              </div>
              <div className={`mt-2 text-2xl font-bold font-mono ${result.monthlyNetSavingsUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {formatMoney(result.monthlyNetSavingsUSD)}
                <span className="text-xs font-normal text-slate-400">/mo</span>
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {housingProvided ? 'Housing covered by institute' : `Rent: -${formatMoney(result.monthlyRentUSD)}/mo`}
              </div>
            </div>

            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
              <div className="text-xs text-slate-400 flex items-center justify-between">
                <span>{durationMonths}-Mo Total Take-Home</span>
                <Award className="w-4 h-4 text-amber-400" />
              </div>
              <div className={`mt-2 text-2xl font-bold font-mono ${result.totals.totalNetAfterEverythingUSD >= 0 ? 'text-cyan-300' : 'text-rose-400'}`}>
                {formatMoney(result.totals.totalNetAfterEverythingUSD)}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                After {durationMonths} mo expenses &amp; {formatMoney(result.visaInfo.totalFeeUSD)} visa
              </div>
            </div>
          </div>

          {/* Visual Monthly Cashflow Waterfall Breakdown */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  {selectedUniversity ? selectedUniversity.name : `${selectedCity.name}, ${selectedCountry.name}`}
                </h3>
                <p className="text-xs text-slate-400">
                  {selectedUniversity?.programNote || `${selectedCity.name} (${selectedCountry.name})`} • Local Currency: {selectedCountry.currency}
                </p>
              </div>
              <button
                onClick={handlePinOffer}
                className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/40 transition"
              >
                <Plus className="w-3.5 h-3.5" /> Pin to Compare
              </button>
            </div>

            {/* Tax Badge & Statutory Note */}
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                  result.monthlyTaxUSD === 0
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                }`}>
                  {result.taxStatusBadge}
                </span>
                <span className="text-xs font-mono text-slate-400">
                  Gross: {formatMoney(result.grossMonthlyUSD)}/mo ({selectedCountry.symbol}{Math.round(result.grossMonthlyLocal).toLocaleString()}/mo)
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {result.taxExplanation}
              </p>
            </div>

            {/* Stacked Allocation Bar */}
            {result.grossMonthlyUSD > 0 && (
              <div className="space-y-2">
                <div className="flex justify-between text-xs text-slate-400">
                  <span>Monthly Stipend Allocation</span>
                  <span>100% of {formatMoney(result.grossMonthlyUSD)}</span>
                </div>
                <div className="h-4 w-full rounded-full bg-slate-800 overflow-hidden flex">
                  {result.monthlyTaxUSD > 0 && (
                    <div
                      style={{ width: `${Math.min(100, (result.monthlyTaxUSD / result.grossMonthlyUSD) * 100)}%` }}
                      className="bg-rose-500 h-full"
                      title="Income Tax"
                    />
                  )}
                  {result.monthlyRentUSD > 0 && (
                    <div
                      style={{ width: `${Math.min(100, (result.monthlyRentUSD / result.grossMonthlyUSD) * 100)}%` }}
                      className="bg-amber-500 h-full"
                      title="Accommodation Rent"
                    />
                  )}
                  {result.monthlyLivingUSD > 0 && (
                    <div
                      style={{ width: `${Math.min(100, (result.monthlyLivingUSD / result.grossMonthlyUSD) * 100)}%` }}
                      className="bg-indigo-500 h-full"
                      title="Food, Transit & Health Insurance"
                    />
                  )}
                  {result.monthlyNetSavingsUSD > 0 && (
                    <div
                      style={{ width: `${Math.min(100, (result.monthlyNetSavingsUSD / result.grossMonthlyUSD) * 100)}%` }}
                      className="bg-emerald-500 h-full"
                      title="Net Monthly Savings"
                    />
                  )}
                </div>
                <div className="flex flex-wrap gap-4 text-[11px] text-slate-400 pt-1">
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Tax ({formatMoney(result.monthlyTaxUSD)})</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Rent ({formatMoney(result.monthlyRentUSD)})</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-indigo-500" /> Living &amp; Insurance ({formatMoney(result.monthlyLivingUSD)})</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Net Savings ({formatMoney(Math.max(0, result.monthlyNetSavingsUSD))})</span>
                </div>
              </div>
            )}

            {/* Detailed Line-Item Ledger Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 font-medium">Ledger Component</th>
                    <th className="py-2 font-medium text-right">Monthly ({displayCurrency})</th>
                    <th className="py-2 font-medium text-right">{durationMonths}-Month Total ({displayCurrency})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  <tr>
                    <td className="py-2.5 font-sans text-slate-200">Gross Stipend Income</td>
                    <td className="py-2.5 text-right text-white">{formatMoney(result.grossMonthlyUSD)}</td>
                    <td className="py-2.5 text-right text-white">{formatMoney(result.totals.totalGrossUSD)}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 font-sans text-slate-300">Estimated Income / Withholding Tax</td>
                    <td className="py-2.5 text-right text-rose-400">-{formatMoney(result.monthlyTaxUSD)}</td>
                    <td className="py-2.5 text-right text-rose-400">-{formatMoney(result.totals.totalTaxUSD)}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 font-sans text-slate-300">
                      Accommodation ({housingProvided ? 'Institute Provided' : `${housingType === 'studio' ? 'Studio' : 'Shared'} in ${selectedCity.name}`})
                    </td>
                    <td className="py-2.5 text-right text-amber-400">
                      {housingProvided ? '$0' : `-${formatMoney(result.monthlyRentUSD)}`}
                    </td>
                    <td className="py-2.5 text-right text-amber-400">
                      {housingProvided ? '$0' : `-${formatMoney(result.totals.totalRentUSD)}`}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 font-sans text-slate-300">
                      Food (${selectedCity.livingMonthlyUSD}), Transit (${selectedCity.transitMonthlyUSD}) &amp; Health Ins (${selectedCity.healthInsMonthlyUSD})
                    </td>
                    <td className="py-2.5 text-right text-indigo-300">-{formatMoney(result.monthlyLivingUSD)}</td>
                    <td className="py-2.5 text-right text-indigo-300">-{formatMoney(result.totals.totalLivingUSD)}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 font-sans text-slate-300">One-Time Visa &amp; Permit Fees</td>
                    <td className="py-2.5 text-right text-slate-500">—</td>
                    <td className="py-2.5 text-right text-rose-300">-{formatMoney(result.visaInfo.totalFeeUSD)}</td>
                  </tr>
                  <tr className="bg-slate-950/70 font-bold">
                    <td className="py-3 px-2 font-sans text-white rounded-l-lg">Net Surplus / Deficit</td>
                    <td className={`py-3 text-right ${result.monthlyNetSavingsUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatMoney(result.monthlyNetSavingsUSD)}/mo
                    </td>
                    <td className={`py-3 px-2 text-right rounded-r-lg ${result.totals.totalNetAfterEverythingUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatMoney(result.totals.totalNetAfterEverythingUSD)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Visa & Immigration Intelligence Card */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <Plane className="w-4 h-4 text-cyan-400" />
                3. Visa &amp; Immigration Requirement ({VISA_DATA.citizenships.find(c => c.code === citizenshipCode)?.name} → {selectedCountry.name})
              </h3>
              {result.visaInfo.tierLabel && (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  {result.visaInfo.tierLabel}
                </span>
              )}
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-base font-bold text-white">{result.visaInfo.visaName}</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Typical Processing: <span className="text-slate-200 font-medium">{result.visaInfo.processingDays}</span>
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <div className="text-xs text-slate-400">Total Visa &amp; Permit Cost</div>
                  <div className="text-xl font-bold font-mono text-cyan-300">
                    {formatMoney(result.visaInfo.totalFeeUSD)}
                    {displayCurrency !== 'USD' && (
                      <span className="text-xs text-slate-400 ml-1">(${result.visaInfo.totalFeeUSD} USD)</span>
                    )}
                  </div>
                </div>
              </div>

              {!result.visaInfo.isExempt && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-800/80 text-xs">
                  <div className="bg-slate-900/70 p-2.5 rounded-lg">
                    <span className="text-slate-400 block">Consular / Government Fee</span>
                    <span className="font-mono font-semibold text-white">{formatMoney(result.visaInfo.govFeeUSD)}</span>
                  </div>
                  <div className="bg-slate-900/70 p-2.5 rounded-lg">
                    <span className="text-slate-400 block">SEVIS / Biometrics / Residence Card</span>
                    <span className="font-mono font-semibold text-white">{formatMoney(result.visaInfo.extraFeeUSD)}</span>
                    <span className="text-[11px] text-slate-400 block mt-0.5">{result.visaInfo.extraFeeLabel}</span>
                  </div>
                </div>
              )}

              <p className="text-xs text-slate-300 leading-relaxed flex items-start gap-2">
                <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                <span>{result.visaInfo.notes}</span>
              </p>
            </div>
          </div>

          {/* Pinned Offer Comparison Table */}
          {pinnedOffers.length > 0 && (
            <div className="bg-slate-900/90 border border-indigo-500/40 rounded-2xl p-5 shadow-xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-indigo-300 flex items-center gap-2">
                  <Scale className="w-4 h-4" /> Side-by-Side Offer Comparison ({pinnedOffers.length}/4)
                </h3>
                <button
                  onClick={() => setPinnedOffers([])}
                  className="text-xs text-slate-400 hover:text-slate-200"
                >
                  Clear All
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2">Destination</th>
                      <th className="py-2 text-right">Gross/mo</th>
                      <th className="py-2 text-right">Tax/mo</th>
                      <th className="py-2 text-right">Rent/mo</th>
                      <th className="py-2 text-right">Net/mo</th>
                      <th className="py-2 text-right">Visa</th>
                      <th className="py-2 text-right">Total Net</th>
                      <th className="py-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono">
                    {pinnedOffers.map(p => (
                      <tr key={p.id}>
                        <td className="py-2 font-sans">
                          <div className="font-semibold text-white">{p.title}</div>
                          <div className="text-[11px] text-slate-400">{p.cityName} • {p.durationMonths}m</div>
                        </td>
                        <td className="py-2 text-right text-slate-200">{formatMoney(p.grossMonthlyUSD)}</td>
                        <td className="py-2 text-right text-rose-400">-{formatMoney(p.monthlyTaxUSD)}</td>
                        <td className="py-2 text-right text-amber-400">
                          {p.housingProvided ? '$0' : `-${formatMoney(p.monthlyRentUSD)}`}
                        </td>
                        <td className={`py-2 text-right font-semibold ${p.monthlyNetSavingsUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {formatMoney(p.monthlyNetSavingsUSD)}
                        </td>
                        <td className="py-2 text-right text-cyan-300">-{formatMoney(p.visaFeeUSD)}</td>
                        <td className={`py-2 text-right font-bold ${p.totalNetAfterEverythingUSD >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                          {formatMoney(p.totalNetAfterEverythingUSD)}
                        </td>
                        <td className="py-2 text-right">
                          <button onClick={() => removePinned(p.id)} className="text-slate-500 hover:text-rose-400">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-950 py-4 px-4 sm:px-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>
            StipendScope • Covering US, Canada, UK, Switzerland, Western/Northern Europe, Singapore, Japan, South Korea, China, Taiwan, Australia, NZ, Saudi Arabia, UAE, Qatar, India &amp; Russia.
          </div>
          <div>
            2026 Statutory Tax &amp; Consular Fee Estimates • FX Source: {rateMeta.source} ({rateMeta.updatedAt})
          </div>
        </div>
      </footer>
    </div>
  );
}
