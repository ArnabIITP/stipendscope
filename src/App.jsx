import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search, Globe, Building2, MapPin, DollarSign, Home, ShieldCheck,
  Plane, Calculator, Sparkles, Info, Scale, RefreshCw, Landmark,
  Award, Plus, X, Wifi, Utensils, Zap, Bus, TrainFront, Gauge, HeartPulse
} from 'lucide-react';
import COUNTRIES from './data/countries.json';
import UNIVERSITIES from './data/universities.json';
import VISA_DATA from './data/visas.json';
import { calculateStipendModel, getUsdRate } from './utils/calculator';

const PRESET_QUICK_PICKS = [
  { label: 'KAUST VSRP ($1,000 + Housing)', uniId: 'kaust', stipend: 1000, currency: 'USD', housing: true, duration: 6 },
  { label: 'TU Darmstadt (TU9 Germany)', uniId: 'tu-darmstadt', stipend: 1200, currency: 'EUR', housing: false, duration: 6 },
  { label: 'CCU Chiayi (Taiwan TEEP)', uniId: 'ccu-tw', stipend: 15000, currency: 'TWD', housing: true, duration: 6 },
  { label: 'CERN Geneva (0% Tax)', uniId: 'cern', stipend: 3450, currency: 'CHF', housing: false, duration: 6 },
  { label: 'MIT Visiting Scholar (USA)', uniId: 'mit', stipend: 3800, currency: 'USD', housing: false, duration: 6 },
  { label: 'MBZUAI Abu Dhabi (0% Tax)', uniId: 'mbzuai', stipend: 5500, currency: 'AED', housing: true, duration: 6 },
  { label: 'NUS Singapore', uniId: 'nus', stipend: 1500, currency: 'SGD', housing: false, duration: 6 },
];

export default function App() {
  // Search Mode: 'university' or 'location'
  const [searchMode, setSearchMode] = useState('university');

  // Core Selection State (default: TU Darmstadt or KAUST)
  const [selectedCountryCode, setSelectedCountryCode] = useState('DE');
  const [selectedCityId, setSelectedCityId] = useState('darmstadt-de');
  const [selectedUniId, setSelectedUniId] = useState('tu-darmstadt');
  const [customInstituteName, setCustomInstituteName] = useState('');

  // Autocomplete Search State
  const [uniQuery, setUniQuery] = useState('Technical University of Darmstadt (TU Darmstadt) [TU9]');
  const [showUniDropdown, setShowUniDropdown] = useState(false);
  const [regionFilter, setRegionFilter] = useState('ALL');
  const uniDropdownRef = useRef(null);

  // Financial & Personal Parameters
  const [citizenshipCode, setCitizenshipCode] = useState('IN');
  const [stipendAmount, setStipendAmount] = useState(1200);
  const [inputCurrency, setInputCurrency] = useState('EUR');
  const [stipendType, setStipendType] = useState('auto');
  const [durationMonths, setDurationMonths] = useState(6);

  // Granular Living Cost Controls
  const [housingProvided, setHousingProvided] = useState(false);
  const [housingType, setHousingType] = useState('shared'); // 'shared' | 'studio'
  const [customRentUSD, setCustomRentUSD] = useState('');
  const [utilitiesIncluded, setUtilitiesIncluded] = useState(false);
  const [foodStyle, setFoodStyle] = useState('balanced'); // 'frugal' | 'balanced' | 'dining'
  const [transitMode, setTransitMode] = useState('student_pass'); // 'student_pass' | 'standard' | 'campus_only'
  const [includeHealthInsurance, setIncludeHealthInsurance] = useState(true);
  const [customTelecomUSD, setCustomTelecomUSD] = useState('');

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
            source: json.source === 'live-open-er-api' ? 'Live FX Feed + Dec 2026 Statutory Data' : 'Dec 2026 Verified Reference',
            updatedAt: new Date(json.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
          });
        }
      }
    } catch {
      // Seamless fallback to verified Dec 2026 rates
    } finally {
      setLoadingRates(false);
    }
  };

  useEffect(() => {
    fetchLiveRates();
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (uniDropdownRef.current && !uniDropdownRef.current.contains(e.target)) {
        setShowUniDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Resolved Entities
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

  // Smart Search across Name, ShortName, Aliases (e.g. TU9, CCU, Chiayi, CERN, KAUST), City & Country
  const filteredUniversities = useMemo(() => {
    const q = uniQuery.trim().toLowerCase();
    return UNIVERSITIES.filter(u => {
      const country = COUNTRIES.find(c => c.code === u.countryCode);
      if (regionFilter !== 'ALL' && country?.region !== regionFilter) return false;
      if (!q) return true;
      const city = country?.cities.find(ct => ct.id === u.cityId);
      const haystack = `${u.name} ${u.shortName} ${u.aliases || ''} ${u.programNote} ${country?.name || ''} ${city?.name || ''}`.toLowerCase();
      return q.split(/\s+/).every(token => haystack.includes(token));
    }).sort((a, b) => (a.qsRank || 9999) - (b.qsRank || 9999));
  }, [uniQuery, regionFilter]);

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
    setCustomInstituteName('');
    setShowUniDropdown(false);
    setStipendAmount(uni.defaultStipendMonthly);
    setInputCurrency(uni.defaultCurrency || country?.currency || 'USD');
    setHousingProvided(Boolean(uni.housingIncludedDefault));
    setUtilitiesIncluded(Boolean(uni.housingIncludedDefault));
    setCustomRentUSD('');
    setCustomTelecomUSD('');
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
      setUtilitiesIncluded(Boolean(cityUnis[0].housingIncludedDefault));
      setStipendAmount(cityUnis[0].defaultStipendMonthly);
      setInputCurrency(cityUnis[0].defaultCurrency || country.currency);
    } else {
      setSelectedUniId('');
      setUniQuery('');
      setInputCurrency(country.currency);
    }
    setCustomRentUSD('');
    setCustomTelecomUSD('');
  };

  const handleCityChange = (newCityId) => {
    setSelectedCityId(newCityId);
    const cityUnis = UNIVERSITIES.filter(u => u.cityId === newCityId);
    if (cityUnis.length > 0) {
      setSelectedUniId(cityUnis[0].id);
      setUniQuery(cityUnis[0].name);
      setHousingProvided(Boolean(cityUnis[0].housingIncludedDefault));
      setUtilitiesIncluded(Boolean(cityUnis[0].housingIncludedDefault));
      setStipendAmount(cityUnis[0].defaultStipendMonthly);
      setInputCurrency(cityUnis[0].defaultCurrency || selectedCountry.currency);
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
    setUtilitiesIncluded(pick.housing);
    setDurationMonths(pick.duration);
  };

  // Run Full Calculation Model
  const result = useMemo(() => {
    return calculateStipendModel({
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
      utilitiesIncluded,
      foodStyle,
      transitMode,
      includeHealthInsurance,
      customTelecomUSD,
      liveRates
    });
  }, [
    selectedCountry, selectedCity, selectedUniversity, citizenshipCode,
    stipendAmount, inputCurrency, stipendType, durationMonths,
    housingProvided, housingType, customRentUSD, utilitiesIncluded,
    foodStyle, transitMode, includeHealthInsurance, customTelecomUSD, liveRates
  ]);

  const formatMoney = (amountUSD, targetCurr = displayCurrency) => {
    const rate = getUsdRate(targetCurr, selectedCountry, liveRates);
    const val = rate > 0 ? amountUSD / rate : amountUSD;
    const symbols = {
      USD: '$', INR: '₹', EUR: '€', GBP: '£', CHF: 'CHF ', CAD: 'CA$',
      AUD: 'A$', SGD: 'S$', JPY: '¥', KRW: '₩', CNY: '¥', TWD: 'NT$',
      SAR: 'SAR ', AED: 'AED ', QAR: 'QAR ', RUB: '₽'
    };
    const sym = symbols[targetCurr] || `${targetCurr} `;
    const sign = val < 0 ? '-' : '';
    return `${sign}${sym}${Math.abs(Math.round(val)).toLocaleString('en-US')}`;
  };

  const activeTitle = selectedUniversity
    ? selectedUniversity.name
    : (customInstituteName.trim() ? `${customInstituteName.trim()} (${selectedCity.name})` : `${selectedCity.name}, ${selectedCountry.name}`);

  const handlePinOffer = () => {
    const entry = {
      id: `${Date.now()}`,
      title: selectedUniversity ? selectedUniversity.shortName : (customInstituteName.trim() || selectedCity.name),
      countryName: selectedCountry.name,
      cityName: selectedCity.name,
      durationMonths,
      housingProvided,
      grossMonthlyUSD: result.grossMonthlyUSD,
      monthlyTaxUSD: result.monthlyTaxUSD,
      totalMonthlyExpensesUSD: result.breakdown.totalMonthlyLivingExpensesUSD,
      monthlyNetSavingsUSD: result.monthlyNetSavingsUSD,
      visaFeeUSD: result.visaInfo.totalFeeUSD,
      totalNetAfterEverythingUSD: result.totals.totalNetAfterEverythingUSD,
      adequacy: result.ppp.stipendAdequacyRatio
    };
    setPinnedOffers(prev => [entry, ...prev.slice(0, 3)]);
  };

  const currencyOptions = ['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'AUD', 'SGD', 'JPY', 'TWD', 'KRW', 'CNY', 'NZD', 'SAR', 'AED', 'QAR', 'INR', 'RUB', 'SEK', 'DKK', 'NOK'];
  const activeCitizen = VISA_DATA.citizenships.find(c => c.code === citizenshipCode) || VISA_DATA.citizenships[0];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-blue-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-indigo-500/25">
              <Globe className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg tracking-tight text-white">StipendScope</span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  v2 • PPP + 2026 Tax &amp; Visa
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">
                Real Cost-of-Living, Tax, Telecom, Campus Transit &amp; Visa Engine for Researchers
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5">
              <span className="text-xs text-slate-400 hidden md:inline">View in:</span>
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
                <option value="TWD" className="bg-slate-900">TWD (NT$)</option>
                <option value="CAD" className="bg-slate-900">CAD (CA$)</option>
                <option value="SGD" className="bg-slate-900">SGD (S$)</option>
                <option value="JPY" className="bg-slate-900">JPY (¥)</option>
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
      <div className="border-b border-slate-800/60 bg-slate-900/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-2 overflow-x-auto">
          <span className="text-xs font-medium text-slate-400 shrink-0 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Quick Scenarios:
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

      {/* Main Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT PANEL: Inputs & Granular Filters (5 cols) */}
        <section className="lg:col-span-5 space-y-5">
          {/* Step 1: Destination Picker */}
          <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                <Landmark className="w-4 h-4 text-indigo-400" />
                1. Destination &amp; Institute
              </h2>
              <span className="text-[11px] text-slate-400">
                {COUNTRIES.length} Countries • {UNIVERSITIES.length} Hubs
              </span>
            </div>

            {/* Region Filter Pills */}
            <div className="flex flex-wrap gap-1.5">
              {['ALL', 'North America', 'Europe', 'Asia-Pacific', 'Middle East', 'Eurasia'].map(reg => (
                <button
                  key={reg}
                  onClick={() => setRegionFilter(reg)}
                  className={`text-xs px-2.5 py-1 rounded-lg font-medium transition ${
                    regionFilter === reg
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {reg === 'ALL' ? 'All Regions' : reg}
                </button>
              ))}
            </div>

            {/* Dual Search Mode Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-950 rounded-xl border border-slate-800">
              <button
                onClick={() => setSearchMode('university')}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition ${
                  searchMode === 'university' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                Search University / Lab
              </button>
              <button
                onClick={() => setSearchMode('location')}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition ${
                  searchMode === 'location' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                Country → City Drilldown
              </button>
            </div>

            {searchMode === 'university' ? (
              <div className="space-y-2.5" ref={uniDropdownRef}>
                <label className="block text-xs text-slate-400">
                  Search by name, acronym (<span className="text-slate-300 font-mono">TU9, CCU, KIT, KAUST, CERN, NYCU</span>), or city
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
                    placeholder="Type university, TU9, Chiayi, Munich, MIT..."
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
                        <div className="p-4 text-xs text-slate-400 space-y-2 text-center">
                          <p>Not in pre-listed hubs? Switch to <strong>Country → City Drilldown</strong> to evaluate any city or enter a custom university name.</p>
                          <button
                            onClick={() => {
                              setShowUniDropdown(false);
                              setSearchMode('location');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold"
                          >
                            Switch to Country → City Mode
                          </button>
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
                              {u.qsRank > 0 && u.qsRank <= 1000 && (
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

                {/* Resolved Pills */}
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-300">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700/70 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-cyan-400" /> {selectedCountry.name}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700/70 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-400" /> {selectedCity.name}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 font-mono">
                    PPP Index: {selectedCountry.pppIndex} (US=100)
                  </span>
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
                    University / Lab in {selectedCity.name}
                  </label>
                  <select
                    value={selectedUniId}
                    onChange={(e) => {
                      const u = UNIVERSITIES.find(item => item.id === e.target.value);
                      if (u) handleSelectUniversity(u);
                      else {
                        setSelectedUniId('');
                        setUniQuery('');
                      }
                    }}
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl text-sm text-white focus:outline-none"
                  >
                    <option value="">Other / Custom University in {selectedCity.name}</option>
                    {universitiesInCity.map(u => (
                      <option key={u.id} value={u.id}>
                        {u.name} {u.qsRank > 0 && u.qsRank <= 1000 ? `(QS #${u.qsRank})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {!selectedUniId && (
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Optional: Enter Your University / Lab Name
                    </label>
                    <input
                      type="text"
                      value={customInstituteName}
                      onChange={(e) => setCustomInstituteName(e.target.value)}
                      placeholder={`e.g. Custom Lab in ${selectedCity.name}`}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Step 2: Stipend, Citizenship & Duration */}
          <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200 flex items-center gap-2">
              <Calculator className="w-4 h-4 text-cyan-400" />
              2. Stipend, Citizenship &amp; Stay
            </h2>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-400">Monthly Gross Stipend</label>
                {selectedUniversity && (
                  <button
                    onClick={() => {
                      setStipendAmount(selectedUniversity.defaultStipendMonthly);
                      setInputCurrency(selectedUniversity.defaultCurrency);
                      setHousingProvided(Boolean(selectedUniversity.housingIncludedDefault));
                      setUtilitiesIncluded(Boolean(selectedUniversity.housingIncludedDefault));
                    }}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300 underline"
                  >
                    Auto-fill typical {selectedUniversity.shortName} stipend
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

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Legal Stipend Classification (Determines Tax Law)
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
                <option value="employment">Salaried Employment / Paid Research Assistant</option>
                <option value="international_org">International Organization Treaty (CERN / UN)</option>
              </select>
            </div>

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
                  Stay Duration: <span className="text-cyan-300 font-mono font-bold">{durationMonths} {durationMonths === 1 ? 'Month' : 'Months'}</span>
                </label>
                <div className="flex items-center gap-2 pt-1">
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
          </div>

          {/* Step 3: Granular Living Costs (Housing, Utilities, Fooding, Telecom, Transit) */}
          <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200 flex items-center gap-2">
              <Home className="w-4 h-4 text-amber-400" />
              3. Accommodation, Utilities, Food &amp; SIM
            </h2>

            {/* Accommodation + Utilities */}
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={housingProvided}
                  onChange={(e) => {
                    setHousingProvided(e.target.checked);
                    if (e.target.checked) setUtilitiesIncluded(true);
                  }}
                  className="mt-0.5 w-4 h-4 rounded border-slate-600 text-indigo-600 bg-slate-900"
                />
                <div>
                  <span className="text-sm font-medium text-white block">
                    Accommodation Provided by University / Institute
                  </span>
                  <span className="text-xs text-slate-400">
                    {housingProvided
                      ? 'Checked: $0 rent & $0 utilities deducted from stipend.'
                      : `Unchecked: Deducting ${selectedCity.name} student market rent.`}
                  </span>
                </div>
              </label>

              {!housingProvided && (
                <div className="pt-2 border-t border-slate-800 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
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
                        <option value="shared">Shared / Dorm (~${selectedCity.rentSharedUSD}/mo)</option>
                        <option value="studio">Private Studio (~${selectedCity.rentStudioUSD}/mo)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Custom Rent (USD/mo)</label>
                      <input
                        type="number"
                        min="0"
                        placeholder={`Auto: $${result.breakdown.defaultRentUSD}`}
                        value={customRentUSD}
                        onChange={(e) => setCustomRentUSD(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono text-white placeholder-slate-500"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={utilitiesIncluded}
                      onChange={(e) => setUtilitiesIncluded(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-slate-600 text-indigo-600 bg-slate-900"
                    />
                    <span>Utilities (Elec, Water, Heating, Wi-Fi ~${selectedCity.utilitiesUSD}/mo) included in rent</span>
                  </label>
                </div>
              )}
            </div>

            {/* Fooding Lifestyle Selector */}
            <div>
              <label className="text-xs font-medium text-slate-400 mb-1.5 flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-emerald-400" />
                Fooding Style (Base {selectedCity.name}: ${selectedCity.foodUSD}/mo)
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'frugal', label: 'Self-Cook', sub: '0.8×' },
                  { id: 'balanced', label: 'Canteen + Cook', sub: '1.0×' },
                  { id: 'dining', label: 'Dining Out', sub: '1.45×' }
                ].map(opt => (
                  <button
                    key={opt.id}
                    onClick={() => setFoodStyle(opt.id)}
                    className={`py-2 px-2 rounded-xl border text-center transition ${
                      foodStyle === opt.id
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[10px] opacity-75">{opt.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Country-Specific Budget Telecom Operator */}
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                  <Wifi className="w-3.5 h-3.5" />
                  Best-Value Mobile SIM ({selectedCountry.name})
                </div>
                <span className="text-xs font-mono text-white">
                  {selectedCountry.symbol}{selectedCountry.telecom?.localMonthly}/mo (~${selectedCountry.telecom?.usdMonthly})
                </span>
              </div>
              <div className="text-xs text-slate-200 font-medium">{selectedCountry.telecom?.operator}</div>
              <div className="text-[11px] text-slate-400">
                Plan: {selectedCountry.telecom?.plan} • Alt: {selectedCountry.telecom?.alt}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <span className="text-[11px] text-slate-400">Custom SIM budget (USD/mo):</span>
                <input
                  type="number"
                  min="0"
                  placeholder={`Auto: $${selectedCountry.telecom?.usdMonthly}`}
                  value={customTelecomUSD}
                  onChange={(e) => setCustomTelecomUSD(e.target.value)}
                  className="w-24 px-2 py-1 bg-slate-900 border border-slate-700 rounded-md text-xs font-mono text-white placeholder-slate-500"
                />
              </div>
            </div>

            {/* Public Transport Mode (Institute-Aware) */}
            <div>
              <label className="text-xs font-medium text-slate-400 mb-1.5 flex items-center gap-1.5">
                <TrainFront className="w-3.5 h-3.5 text-indigo-400" />
                External Public Transport Mode
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'student_pass', label: 'Student Pass', cost: `$${result.breakdown.studentTransitUSD}/mo` },
                  { id: 'standard', label: 'Standard Pass', cost: `$${result.breakdown.standardTransitUSD}/mo` },
                  { id: 'campus_only', label: 'Campus / Bike', cost: '$0/mo' }
                ].map(opt => (
                  <button
                    key={opt.id}
                    onClick={() => setTransitMode(opt.id)}
                    className={`py-2 px-2 rounded-xl border text-center transition ${
                      transitMode === opt.id
                        ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[10px] font-mono opacity-80">{opt.cost}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Health Insurance Toggle */}
            <label className="flex items-center justify-between pt-1 cursor-pointer select-none">
              <span className="text-xs text-slate-400 flex items-center gap-1.5">
                <HeartPulse className="w-3.5 h-3.5 text-rose-400" />
                Mandatory Local Health Insurance (~${selectedCity.healthInsUSD}/mo)
              </span>
              <input
                type="checkbox"
                checked={includeHealthInsurance}
                onChange={(e) => setIncludeHealthInsurance(e.target.checked)}
                className="w-4 h-4 rounded border-slate-600 text-indigo-600 bg-slate-900"
              />
            </label>
          </div>
        </section>

        {/* RIGHT PANEL: Financial, PPP, Transit & Visa Analytics (7 cols) */}
        <section className="lg:col-span-7 space-y-5">
          {/* Top 3 KPI Cards */}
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
                Tax: <span className="text-rose-400 font-mono">-{formatMoney(result.monthlyTaxUSD)}</span> ({result.effectiveTaxRate.toFixed(1)}%)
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
                All expenses: <span className="font-mono text-amber-300">-{formatMoney(result.breakdown.totalMonthlyLivingExpensesUSD)}</span>/mo
              </div>
            </div>

            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
              <div className="text-xs text-slate-400 flex items-center justify-between">
                <span>{durationMonths}-Mo Net Take-Home</span>
                <Award className="w-4 h-4 text-amber-400" />
              </div>
              <div className={`mt-2 text-2xl font-bold font-mono ${result.totals.totalNetAfterEverythingUSD >= 0 ? 'text-cyan-300' : 'text-rose-400'}`}>
                {formatMoney(result.totals.totalNetAfterEverythingUSD)}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                After {durationMonths}m living &amp; {formatMoney(result.visaInfo.totalFeeUSD)} visa
              </div>
            </div>
          </div>

          {/* PPP (Purchasing Power Parity) Intelligence Bar */}
          <div className="bg-gradient-to-r from-indigo-950/70 via-slate-900 to-cyan-950/60 border border-indigo-500/30 rounded-2xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-cyan-400" />
                Purchasing Power Parity (PPP) Reality Check
              </div>
              <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                result.ppp.stipendAdequacyRatio >= 1.25
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : result.ppp.stipendAdequacyRatio >= 0.95
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
              }`}>
                {result.ppp.stipendAdequacyRatio >= 1.25
                  ? `Comfortable (${result.ppp.stipendAdequacyRatio.toFixed(2)}× costs)`
                  : result.ppp.stipendAdequacyRatio >= 0.95
                    ? `Break-Even / Tight (${result.ppp.stipendAdequacyRatio.toFixed(2)}× costs)`
                    : `Underfunded — Out-of-Pocket Needed (${result.ppp.stipendAdequacyRatio.toFixed(2)}×)`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-slate-950/70 rounded-xl p-3 border border-slate-800/80">
                <div className="text-slate-400">Local Price Level vs {activeCitizen.name}</div>
                <div className="text-base font-bold font-mono text-white mt-0.5">
                  {result.ppp.costMultiplierVsHome.toFixed(2)}×
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {selectedCountry.name} ({result.ppp.destPpp}) vs {activeCitizen.name} ({result.ppp.homePpp})
                </div>
              </div>

              <div className="bg-slate-950/70 rounded-xl p-3 border border-slate-800/80">
                <div className="text-slate-400">Real Local Purchasing Power</div>
                <div className="text-base font-bold font-mono text-cyan-300 mt-0.5">
                  ${Math.round(result.ppp.stipendInPppIntlUSD).toLocaleString()} PPP-$
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  What your gross stipend buys locally (US=100)
                </div>
              </div>

              <div className="bg-slate-950/70 rounded-xl p-3 border border-slate-800/80">
                <div className="text-slate-400">Savings Value Back in {activeCitizen.name}</div>
                <div className={`text-base font-bold font-mono mt-0.5 ${result.monthlyNetSavingsUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {formatMoney(result.monthlyNetSavingsUSD, activeCitizen.currency)}/mo
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {result.monthlyNetSavingsUSD >= 0
                    ? `Feels like ~$${Math.round(result.ppp.savingsHomeEquivalentUSD).toLocaleString()}/mo PPP at home`
                    : 'Deficit to fund from home savings'}
                </div>
              </div>
            </div>
          </div>

          {/* Complete Itemized Ledger & Tax Law Card */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">{activeTitle}</h3>
                <p className="text-xs text-slate-400">
                  {selectedUniversity?.programNote || `${selectedCity.name}, ${selectedCountry.name}`} • Local Currency: {selectedCountry.currency}
                </p>
              </div>
              <button
                onClick={handlePinOffer}
                className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/40 transition"
              >
                <Plus className="w-3.5 h-3.5" /> Pin to Compare
              </button>
            </div>

            {/* Tax & Treaty Box */}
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
              <p className="text-xs text-slate-300 leading-relaxed">{result.taxExplanation}</p>
              {result.treatyNote && (
                <p className="text-xs text-cyan-300 bg-cyan-950/40 border border-cyan-500/20 rounded-lg p-2">
                  <strong>Tax Treaty ({activeCitizen.name} → {selectedCountry.name}):</strong> {result.treatyNote}
                </p>
              )}
            </div>

            {/* Granular Line-Item Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 font-medium">Monthly &amp; Total Cashflow Ledger</th>
                    <th className="py-2 font-medium text-right">Monthly ({displayCurrency})</th>
                    <th className="py-2 font-medium text-right">{durationMonths}-Mo Total ({displayCurrency})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  <tr>
                    <td className="py-2.5 font-sans font-medium text-slate-100">Gross Monthly Stipend</td>
                    <td className="py-2.5 text-right text-white">{formatMoney(result.grossMonthlyUSD)}</td>
                    <td className="py-2.5 text-right text-white">{formatMoney(result.totals.totalGrossUSD)}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 font-sans text-slate-300">Income / Withholding Tax ({result.effectiveTaxRate.toFixed(1)}%)</td>
                    <td className="py-2.5 text-right text-rose-400">-{formatMoney(result.monthlyTaxUSD)}</td>
                    <td className="py-2.5 text-right text-rose-400">-{formatMoney(result.totals.totalTaxUSD)}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 font-sans text-slate-300">
                      Accommodation ({housingProvided ? 'Institute Provided' : `${housingType === 'studio' ? 'Private Studio' : 'Shared / Dorm'}`})
                    </td>
                    <td className="py-2.5 text-right text-amber-400">
                      {housingProvided ? '$0' : `-${formatMoney(result.breakdown.rentUSD)}`}
                    </td>
                    <td className="py-2.5 text-right text-amber-400">
                      {housingProvided ? '$0' : `-${formatMoney(result.totals.totalRentUSD)}`}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 font-sans text-slate-300">
                      Utilities (Electricity, Water, Heating/AC, Home Wi-Fi)
                    </td>
                    <td className="py-2.5 text-right text-amber-300">
                      {result.breakdown.utilitiesUSD === 0 ? '$0 (Included)' : `-${formatMoney(result.breakdown.utilitiesUSD)}`}
                    </td>
                    <td className="py-2.5 text-right text-amber-300">
                      {result.totals.totalUtilitiesUSD === 0 ? '$0' : `-${formatMoney(result.totals.totalUtilitiesUSD)}`}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 font-sans text-slate-300">
                      Fooding ({foodStyle === 'frugal' ? 'Self-Cooking' : foodStyle === 'dining' ? 'Dining Out' : 'Campus Canteen + Cooking'})
                    </td>
                    <td className="py-2.5 text-right text-indigo-300">-{formatMoney(result.breakdown.foodUSD)}</td>
                    <td className="py-2.5 text-right text-indigo-300">-{formatMoney(result.totals.totalFoodUSD)}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 font-sans text-slate-300">
                      Mobile SIM Recharge ({selectedCountry.telecom?.operator})
                    </td>
                    <td className="py-2.5 text-right text-cyan-300">-{formatMoney(result.breakdown.telecomUSD)}</td>
                    <td className="py-2.5 text-right text-cyan-300">-{formatMoney(result.totals.totalTelecomUSD)}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 font-sans text-slate-300">
                      External Public Transport ({transitMode === 'campus_only' ? 'Campus Shuttle / Bike Only' : transitMode === 'student_pass' ? 'Student / Semester Pass' : 'Standard City Pass'})
                    </td>
                    <td className="py-2.5 text-right text-indigo-300">
                      {result.breakdown.transitUSD === 0 ? '$0' : `-${formatMoney(result.breakdown.transitUSD)}`}
                    </td>
                    <td className="py-2.5 text-right text-indigo-300">
                      {result.totals.totalTransitUSD === 0 ? '$0' : `-${formatMoney(result.totals.totalTransitUSD)}`}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 font-sans text-slate-300">Local Health Insurance</td>
                    <td className="py-2.5 text-right text-rose-300">
                      {result.breakdown.healthUSD === 0 ? '$0' : `-${formatMoney(result.breakdown.healthUSD)}`}
                    </td>
                    <td className="py-2.5 text-right text-rose-300">
                      {result.totals.totalHealthUSD === 0 ? '$0' : `-${formatMoney(result.totals.totalHealthUSD)}`}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 font-sans text-slate-300">One-Time Visa &amp; Residence Permit Fees</td>
                    <td className="py-2.5 text-right text-slate-500">—</td>
                    <td className="py-2.5 text-right text-rose-300">-{formatMoney(result.visaInfo.totalFeeUSD)}</td>
                  </tr>
                  <tr className="bg-slate-950 font-bold">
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

          {/* Institute-Specific Transport Intelligence (Internal vs External) */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-200 flex items-center gap-2">
              <Bus className="w-4 h-4 text-emerald-400" />
              Institute Transport Intelligence — Internal vs. External
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                <div className="font-semibold text-emerald-300">Internal Campus Shuttle / Mobility</div>
                <p className="text-slate-300 leading-relaxed">
                  {selectedUniversity?.transit?.internalShuttle || `City-level estimate for ${selectedCity.name}. Check host department for internal campus loop buses or bike shares.`}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                <div className="font-semibold text-indigo-300">External City &amp; Regional Transit</div>
                <p className="text-slate-300 leading-relaxed">
                  {selectedUniversity?.transit?.externalTransit || `Standard external city transit in ${selectedCity.name} averages ~$${selectedCity.transitUSD}/mo.`}
                </p>
              </div>
            </div>
          </div>

          {/* Citizenship-Aware Visa & Immigration Card */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                <Plane className="w-4 h-4 text-cyan-400" />
                Visa &amp; Passport Impact ({activeCitizen.flag} {activeCitizen.name} → {selectedCountry.name})
              </h3>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                {result.visaInfo.citizenshipImpact}
              </span>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-base font-bold text-white">{result.visaInfo.visaName}</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {result.visaInfo.tierLabel && <span className="text-cyan-300 mr-2">{result.visaInfo.tierLabel} •</span>}
                    Processing: <span className="text-slate-200 font-medium">{result.visaInfo.processingDays}</span>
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
                    <span className="text-slate-400 block">SEVIS / IHS / Biometrics / Residence Card</span>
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

          {/* Pinned Side-by-Side Comparison */}
          {pinnedOffers.length > 0 && (
            <div className="bg-slate-900/90 border border-indigo-500/40 rounded-2xl p-5 shadow-xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-indigo-300 flex items-center gap-2">
                  <Scale className="w-4 h-4" /> Side-by-Side Offer Comparison ({pinnedOffers.length}/4)
                </h3>
                <button onClick={() => setPinnedOffers([])} className="text-xs text-slate-400 hover:text-slate-200">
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
                      <th className="py-2 text-right">All Costs/mo</th>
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
                        <td className="py-2 text-right text-amber-400">-{formatMoney(p.totalMonthlyExpensesUSD)}</td>
                        <td className={`py-2 text-right font-semibold ${p.monthlyNetSavingsUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {formatMoney(p.monthlyNetSavingsUSD)}
                        </td>
                        <td className="py-2 text-right text-cyan-300">-{formatMoney(p.visaFeeUSD)}</td>
                        <td className={`py-2 text-right font-bold ${p.totalNetAfterEverythingUSD >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
                          {formatMoney(p.totalNetAfterEverythingUSD)}
                        </td>
                        <td className="py-2 text-right">
                          <button onClick={() => setPinnedOffers(prev => prev.filter(x => x.id !== p.id))} className="text-slate-500 hover:text-rose-400">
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

      <footer className="border-t border-slate-800/80 bg-slate-950 py-4 px-4 sm:px-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>
            StipendScope v2 • 29 Major Research Economies • Includes TU9 Germany, Taiwan TEEP (CCU/NCKU/NYCU/NTHU/NTU), KAUST, CERN, MBZUAI &amp; Global Hubs.
          </div>
          <div>
            Dec 2026 Verified Tax, Visa, Telecom &amp; PPP Benchmarks • FX: {rateMeta.source}
          </div>
        </div>
      </footer>
    </div>
  );
}
