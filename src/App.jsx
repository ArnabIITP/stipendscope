import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search, Building2, MapPin, ShieldCheck, Plane, Scale, RefreshCw, Plus, X,
  Wifi, Utensils, Bus, Gauge, HeartPulse, Check, RotateCcw, ArrowRight, Info,
  LocateFixed, ExternalLink, AlertCircle, Wallet, Coffee, FileText, Calendar
} from 'lucide-react';
import COUNTRIES from './data/countries.json';
import UNIVERSITIES from './data/universities.json';
import CURRENCY_DATA from './data/currencies.json';
import ORIGINS_DATA from './data/origins.json';
import POLICIES_DATA from './data/policies.json';
import CurrencyPicker from './components/CurrencyPicker';
import OriginPicker from './components/OriginPicker';
import CompareView from './components/CompareView';
import { calculateStipendModel, getUsdRate, getCurrencyMeta, getOriginByCode } from './utils/calculator';

const STORAGE_KEY = 'stipendscope_pinned_v4';

export default function App() {
  const [viewMode, setViewMode] = useState('planner'); // 'planner' | 'compare'
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'living' | 'visa' | 'sources'

  // Destination Discovery
  const [searchMode, setSearchMode] = useState('university');
  const [regionFilter, setRegionFilter] = useState('ALL');

  // Zero default destination on load / refresh
  const [selectedCountryCode, setSelectedCountryCode] = useState('');
  const [selectedCityId, setSelectedCityId] = useState('');
  const [selectedUniId, setSelectedUniId] = useState('');
  const [customInstituteName, setCustomInstituteName] = useState('');

  // Autocomplete Search Input
  const [uniQuery, setUniQuery] = useState('');
  const [showUniDropdown, setShowUniDropdown] = useState(false);
  const uniDropdownRef = useRef(null);

  // FROM (Any of 198 World Countries) + Stipend + Duration
  const [citizenshipCode, setCitizenshipCode] = useState('IN');
  const [stipendAmount, setStipendAmount] = useState(1000);
  const [inputCurrency, setInputCurrency] = useState('USD');
  const [stipendType, setStipendType] = useState('auto');
  const [durationMonths, setDurationMonths] = useState(6);

  // Granular Living Controls
  const [housingProvided, setHousingProvided] = useState(false);
  const [housingType, setHousingType] = useState('shared');
  const [customRentUSD, setCustomRentUSD] = useState('');
  const [utilitiesIncluded, setUtilitiesIncluded] = useState(false);
  const [foodStyle, setFoodStyle] = useState('balanced');
  const [transitMode, setTransitMode] = useState('student_pass');
  const [includeHealthInsurance, setIncludeHealthInsurance] = useState(true);
  const [customTelecomUSD, setCustomTelecomUSD] = useState('');

  // Display Currency (114+ World Currencies) & Geo Detection
  const [displayCurrency, setDisplayCurrency] = useState('USD');
  const [detectedLabel, setDetectedLabel] = useState('');
  const [detectingGPS, setDetectingGPS] = useState(false);

  // Live FX State
  const [liveRates, setLiveRates] = useState(null);
  const [rateMeta, setRateMeta] = useState({ source: 'Dec 2026 Reference', updatedAt: 'Dec 2026' });
  const [loadingRates, setLoadingRates] = useState(false);

  // Persistent Pinned Offers
  const [pinnedOffers, setPinnedOffers] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [toast, setToast] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pinnedOffers));
    } catch {
      // ignore storage errors
    }
  }, [pinnedOffers]);

  const showToast = (message, showCompareAction = false) => {
    setToast({ message, showCompareAction });
    setTimeout(() => setToast(null), 4000);
  };

  const applyDetectedCountry = (countryCode, cityLabel) => {
    if (!countryCode) return;
    const cc = String(countryCode).trim().toUpperCase();
    const matchedOrigin = ORIGINS_DATA.origins.find(o => o.code === cc);
    if (matchedOrigin) {
      setCitizenshipCode(matchedOrigin.code);
      if (matchedOrigin.currency) {
        setDisplayCurrency(matchedOrigin.currency);
      }
    } else if (CURRENCY_DATA.countryToCurrency[cc]) {
      setDisplayCurrency(CURRENCY_DATA.countryToCurrency[cc]);
    }
    setDetectedLabel(cityLabel ? `${cityLabel}, ${cc}` : cc);
  };

  const fetchLiveRates = async () => {
    setLoadingRates(true);
    try {
      const res = await fetch('/api/live-rates');
      if (res.ok) {
        const json = await res.json();
        if (json.usdPerUnit) {
          setLiveRates(json.usdPerUnit);
          setRateMeta({
            source: json.source === 'live-open-er-api' ? 'Live FX Feed' : 'Dec 2026 Reference',
            updatedAt: new Date(json.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
          });
        }
      }
    } catch {
      // fallback seamlessly
    } finally {
      setLoadingRates(false);
    }
  };

  useEffect(() => {
    fetchLiveRates();
    (async () => {
      try {
        const res = await fetch('/api/geo');
        if (res.ok) {
          const data = await res.json();
          if (data?.country) {
            applyDetectedCountry(data.country, data.city);
            return;
          }
        }
      } catch {
        // fallback to browser timezone
      }
      try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
        if (tz.includes('Kolkata') || tz.includes('Calcutta')) applyDetectedCountry('IN', 'India');
        else if (tz.includes('Lagos')) applyDetectedCountry('NG', 'Nigeria');
        else if (tz.includes('Nairobi')) applyDetectedCountry('KE', 'Kenya');
        else if (tz.includes('London')) applyDetectedCountry('GB', 'UK');
      } catch {
        // ignore
      }
    })();
  }, []);

  const handleDetectGPS = () => {
    if (!navigator.geolocation) {
      showToast('Browser GPS is unavailable on this device.');
      return;
    }
    setDetectingGPS(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(`/api/reverse-geo?lat=${latitude}&lon=${longitude}`);
          if (res.ok) {
            const data = await res.json();
            if (data?.country) {
              applyDetectedCountry(data.country, data.city);
              const origin = getOriginByCode(data.country);
              showToast(`GPS detected ${data.city || origin.name} — passport & currency updated to ${origin.currency}`);
            } else {
              showToast('Could not resolve country from GPS coordinates.');
            }
          }
        } catch {
          showToast('Location lookup failed. Choose your country or currency manually.');
        } finally {
          setDetectingGPS(false);
        }
      },
      () => {
        setDetectingGPS(false);
        showToast('GPS permission denied. Search any of 198 countries or 114+ currencies manually.');
      },
      { timeout: 8000 }
    );
  };

  useEffect(() => {
    const handler = (e) => {
      if (uniDropdownRef.current && !uniDropdownRef.current.contains(e.target)) {
        setShowUniDropdown(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Resolved Destination Entities
  const selectedCountry = useMemo(
    () => COUNTRIES.find(c => c.code === selectedCountryCode) || null,
    [selectedCountryCode]
  );

  const selectedCity = useMemo(
    () => selectedCountry?.cities.find(ct => ct.id === selectedCityId) || null,
    [selectedCountry, selectedCityId]
  );

  const selectedUniversity = useMemo(
    () => UNIVERSITIES.find(u => u.id === selectedUniId) || null,
    [selectedUniId]
  );

  const hasSelection = Boolean(selectedCountry && selectedCity);
  const activeOrigin = useMemo(() => getOriginByCode(citizenshipCode), [citizenshipCode]);

  const filteredUniversities = useMemo(() => {
    const q = uniQuery.trim().toLowerCase();
    return UNIVERSITIES.filter(u => {
      const country = COUNTRIES.find(c => c.code === u.countryCode);
      if (regionFilter !== 'ALL' && country?.region !== regionFilter) return false;
      if (!q) return true;
      const city = country?.cities.find(ct => ct.id === u.cityId);
      const hay = `${u.name} ${u.shortName} ${u.nationalBadge || ''} ${u.aliases || ''} ${u.programNote} ${country?.name || ''} ${city?.name || ''}`.toLowerCase();
      return q.split(/\s+/).every(tok => hay.includes(tok));
    }).sort((a, b) => (a.qsRank || 9999) - (b.qsRank || 9999));
  }, [uniQuery, regionFilter]);

  const availableCountries = useMemo(() => {
    if (regionFilter === 'ALL') return COUNTRIES;
    return COUNTRIES.filter(c => c.region === regionFilter);
  }, [regionFilter]);

  const universitiesInCity = useMemo(
    () => (selectedCity ? UNIVERSITIES.filter(u => u.cityId === selectedCity.id) : []),
    [selectedCity]
  );

  const universitiesInCountry = useMemo(
    () => (selectedCountry ? UNIVERSITIES.filter(u => u.countryCode === selectedCountry.code) : []),
    [selectedCountry]
  );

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
    setViewMode('planner');
  };

  const handleCountryChange = (newCode) => {
    if (!newCode) {
      handleResetSelection();
      return;
    }
    const country = COUNTRIES.find(c => c.code === newCode);
    if (!country) return;
    setSelectedCountryCode(newCode);
    const firstCity = country.cities[0];
    setSelectedCityId(firstCity.id);
    setSelectedUniId('');
    setUniQuery('');
    setCustomInstituteName('');
    setInputCurrency(country.currency);
    setStipendAmount(country.code === 'IN' ? 15000 : country.code === 'JP' ? 130000 : country.code === 'TW' ? 15000 : country.code === 'KR' ? 1100000 : 1200);
    setHousingProvided(false);
    setUtilitiesIncluded(false);
    setCustomRentUSD('');
    setCustomTelecomUSD('');
  };

  const handleCityChange = (newCityId) => {
    setSelectedCityId(newCityId);
    setSelectedUniId('');
    setUniQuery('');
    setCustomInstituteName('');
    setCustomRentUSD('');
  };

  const handleResetSelection = () => {
    setSelectedCountryCode('');
    setSelectedCityId('');
    setSelectedUniId('');
    setUniQuery('');
    setCustomInstituteName('');
    setActiveTab('overview');
  };

  const result = useMemo(() => {
    if (!hasSelection) return null;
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
    hasSelection, selectedCountry, selectedCity, selectedUniversity, citizenshipCode,
    stipendAmount, inputCurrency, stipendType, durationMonths,
    housingProvided, housingType, customRentUSD, utilitiesIncluded,
    foodStyle, transitMode, includeHealthInsurance, customTelecomUSD, liveRates
  ]);

  const formatMoney = (amountUSD, targetCurr = displayCurrency, decimals = 0) => {
    const rate = getUsdRate(targetCurr, selectedCountry, liveRates);
    const val = rate > 0 ? amountUSD / rate : amountUSD;
    const meta = getCurrencyMeta(targetCurr);
    const sign = val < 0 ? '-' : '';
    const rounded = decimals > 0
      ? Math.abs(val).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
      : Math.abs(Math.round(val)).toLocaleString('en-US');
    return `${sign}${meta.symbol}${rounded}`;
  };

  const activeTitle = selectedUniversity
    ? selectedUniversity.name
    : (customInstituteName.trim()
        ? `${customInstituteName.trim()} (${selectedCity?.name})`
        : `${selectedCity?.name}, ${selectedCountry?.name}`);

  const currentOfferKey = hasSelection
    ? `${selectedUniId || selectedCityId}|${stipendAmount}|${inputCurrency}|${durationMonths}|${housingProvided}|${citizenshipCode}`
    : '';

  const isAlreadyPinned = useMemo(
    () => pinnedOffers.some(p => p.offerKey === currentOfferKey),
    [pinnedOffers, currentOfferKey]
  );

  const handleTogglePin = () => {
    if (!hasSelection || !result) return;
    if (isAlreadyPinned) {
      setPinnedOffers(prev => prev.filter(p => p.offerKey !== currentOfferKey));
      showToast('Removed from comparison list.');
      return;
    }
    const shortTitle = selectedUniversity
      ? selectedUniversity.shortName
      : (customInstituteName.trim() || selectedCity.name);

    const entry = {
      id: `${Date.now()}`,
      offerKey: currentOfferKey,
      uniId: selectedUniId,
      countryCode: selectedCountry.code,
      cityId: selectedCity.id,
      stipendAmount: Number(stipendAmount) || 0,
      inputCurrency,
      title: shortTitle,
      countryName: selectedCountry.name,
      cityName: selectedCity.name,
      durationMonths,
      housingProvided,
      grossMonthlyUSD: result.grossMonthlyUSD,
      monthlyTaxUSD: result.monthlyTaxUSD,
      effectiveTaxRate: result.effectiveTaxRate,
      rentAndUtilUSD: result.breakdown.rentUSD + result.breakdown.utilitiesUSD,
      otherLivingUSD: result.breakdown.foodUSD + result.breakdown.telecomUSD + result.breakdown.transitUSD + result.breakdown.healthUSD + result.breakdown.monthlyMiscAndFeesUSD,
      monthlyNetSavingsUSD: result.monthlyNetSavingsUSD,
      visaName: result.visaInfo.visaName,
      visaFeeUSD: result.upfront.visaUSD,
      totalNetAfterEverythingUSD: result.totals.totalNetAfterEverythingUSD,
      adequacy: result.ppp.stipendAdequacyRatio
    };
    setPinnedOffers(prev => [entry, ...prev.slice(0, 4)]);
    showToast(`Pinned "${shortTitle}" to Compare`, true);
  };

  const handleLoadPinnedOffer = (offer) => {
    if (offer.uniId) {
      const uni = UNIVERSITIES.find(u => u.id === offer.uniId);
      if (uni) handleSelectUniversity(uni);
    } else {
      setSelectedCountryCode(offer.countryCode);
      setSelectedCityId(offer.cityId);
      setSelectedUniId('');
    }
    setStipendAmount(offer.stipendAmount);
    setInputCurrency(offer.inputCurrency);
    setDurationMonths(offer.durationMonths);
    setHousingProvided(offer.housingProvided);
    setViewMode('planner');
  };

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-stone-900 flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 bg-[#F8F7F4]/92 backdrop-blur-md border-b border-stone-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button onClick={() => setViewMode('planner')} className="flex items-center gap-2.5 text-left">
            <div className="w-8 h-8 rounded-lg bg-stone-900 text-white flex items-center justify-center font-serif-display text-lg">
              S
            </div>
            <div>
              <div className="font-semibold text-sm tracking-tight text-stone-900 flex items-center gap-2">
                StipendScope
                <span className="hidden md:inline text-[10px] font-medium px-2 py-0.5 rounded-full bg-stone-200/80 text-stone-600">
                  Policy v{POLICIES_DATA.version}
                </span>
              </div>
              <div className="text-[11px] text-stone-500 hidden sm:block">
                198 Origins → 29 Research Economies
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <button
              onClick={() => setViewMode(v => (v === 'compare' ? 'planner' : 'compare'))}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                viewMode === 'compare'
                  ? 'bg-stone-900 text-white border-stone-900'
                  : pinnedOffers.length > 0
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100'
                    : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Compare</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                viewMode === 'compare'
                  ? 'bg-white/20 text-white'
                  : pinnedOffers.length > 0
                    ? 'bg-emerald-700 text-white'
                    : 'bg-stone-200 text-stone-600'
              }`}>
                {pinnedOffers.length}
              </span>
            </button>

            <CurrencyPicker
              value={displayCurrency}
              onChange={setDisplayCurrency}
              onDetectGPS={handleDetectGPS}
              detectingGPS={detectingGPS}
              detectedLabel={detectedLabel}
            />

            <button
              onClick={fetchLiveRates}
              title={`FX: ${rateMeta.source} (${rateMeta.updatedAt})`}
              className="p-2 rounded-lg bg-white border border-stone-200 hover:border-stone-400 text-stone-500 hover:text-stone-900 transition hidden sm:flex"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRates ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      {viewMode === 'compare' ? (
        <main className="flex-1">
          <CompareView
            pinnedOffers={pinnedOffers}
            formatMoney={formatMoney}
            displayCurrency={displayCurrency}
            onRemove={(id) => setPinnedOffers(prev => prev.filter(p => p.id !== id))}
            onClearAll={() => setPinnedOffers([])}
            onLoadOffer={handleLoadPinnedOffer}
            onClose={() => setViewMode('planner')}
          />
        </main>
      ) : !hasSelection ? (
        /* ================= JOURNEY-FIRST LANDING SCREEN (FROM 198 -> TO 29) ================= */
        <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-10 sm:py-16">
          <div className="max-w-3xl w-full space-y-8">
            <div className="text-center space-y-3">
              <div className="inline-flex flex-wrap items-center justify-center gap-2 text-xs font-medium text-stone-600 bg-white border border-stone-200 px-3.5 py-1 rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <span>From any of {ORIGINS_DATA.origins.length} Countries</span>
                <span className="text-stone-300">→</span>
                <span>To {UNIVERSITIES.length} Flagship Universities in {COUNTRIES.length} Major Economies</span>
              </div>
              <h1 className="text-4xl sm:text-5xl font-serif-display text-stone-900 tracking-tight leading-[1.08]">
                Plan every rupee, dollar, visa &amp; day-1 cost before you fly.
              </h1>
              <p className="text-sm sm:text-base text-stone-500 max-w-xl mx-auto leading-relaxed">
                Verified 2026 official tax rules, duration-aware visa tracks, daily living budgets, security deposits, country-best SIM plans, and clickable government source documents.
              </p>
            </div>

            {/* FROM -> TO Journey Card */}
            <div className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
              {/* Row 1: FROM Passport (198 countries) + Duration */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pb-4 border-b border-stone-100">
                <div className="sm:col-span-7">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-400 mb-1.5">
                    From — Your Passport / Origin Country (198 Countries)
                  </label>
                  <OriginPicker value={citizenshipCode} onChange={setCitizenshipCode} />
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-400 mb-1.5">
                    Planned Stay Duration
                  </label>
                  <div className="flex items-center gap-2.5 h-[42px] px-3 bg-stone-50 border border-stone-200 rounded-xl">
                    <Calendar className="w-4 h-4 text-stone-400 shrink-0" />
                    <input
                      type="range"
                      min="1"
                      max="24"
                      value={durationMonths}
                      onChange={(e) => setDurationMonths(Number(e.target.value))}
                      className="w-full accent-stone-900 cursor-pointer"
                    />
                    <span className="font-mono text-xs font-bold text-stone-900 whitespace-nowrap">
                      {durationMonths} mo
                    </span>
                  </div>
                </div>
              </div>

              {/* Row 2: TO Destination (286 Universities OR Country -> City) */}
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                    To — Target Research University or City ({COUNTRIES.length} Major Economies)
                  </label>

                  <div className="inline-flex p-0.5 bg-stone-100 rounded-lg border border-stone-200/70">
                    <button
                      onClick={() => setSearchMode('university')}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition ${
                        searchMode === 'university' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500 hover:text-stone-800'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5" /> University / Lab
                    </button>
                    <button
                      onClick={() => setSearchMode('location')}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition ${
                        searchMode === 'location' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500 hover:text-stone-800'
                      }`}
                    >
                      <MapPin className="w-3.5 h-3.5" /> Country → City
                    </button>
                  </div>
                </div>

                {/* Region Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {['ALL', 'North America', 'Europe', 'Asia-Pacific', 'Middle East', 'Eurasia'].map(reg => (
                    <button
                      key={reg}
                      onClick={() => setRegionFilter(reg)}
                      className={`text-xs px-2.5 py-1 rounded-full border transition ${
                        regionFilter === reg
                          ? 'bg-stone-900 text-white border-stone-900'
                          : 'bg-white text-stone-600 border-stone-200 hover:border-stone-400'
                      }`}
                    >
                      {reg === 'ALL' ? 'All Regions' : reg}
                    </button>
                  ))}
                </div>

                {searchMode === 'university' ? (
                  <div className="relative" ref={uniDropdownRef}>
                    <Search className="w-4 h-4 text-stone-400 absolute left-4 top-3.5" />
                    <input
                      type="text"
                      value={uniQuery}
                      onFocus={() => setShowUniDropdown(true)}
                      onChange={(e) => {
                        setUniQuery(e.target.value);
                        setShowUniDropdown(true);
                      }}
                      placeholder="Search MIT, NUS, CERN, KAUST, TU Darmstadt, CCU Chiayi, Minnesota, ISI Kolkata, CMI..."
                      className="w-full pl-11 pr-10 py-3 bg-stone-50 border border-stone-200 focus:bg-white focus:border-stone-900 rounded-xl text-sm text-stone-900 placeholder-stone-400 focus:outline-none transition"
                    />
                    {uniQuery && (
                      <button
                        onClick={() => setUniQuery('')}
                        className="absolute right-3.5 top-3.5 text-stone-400 hover:text-stone-700"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}

                    {showUniDropdown && (
                      <div className="absolute z-40 mt-2 w-full max-h-80 overflow-y-auto bg-white border border-stone-200 rounded-xl shadow-xl divide-y divide-stone-100">
                        {filteredUniversities.length === 0 ? (
                          <div className="p-5 text-center space-y-2">
                            <p className="text-xs text-stone-500">
                              Not in our {UNIVERSITIES.length} pre-mapped hubs? Switch to <strong>Country → City</strong> to model any city or custom lab.
                            </p>
                            <button
                              onClick={() => {
                                setShowUniDropdown(false);
                                setSearchMode('location');
                              }}
                              className="px-3 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-semibold"
                            >
                              Switch to Country → City
                            </button>
                          </div>
                        ) : (
                          filteredUniversities.slice(0, 60).map(u => {
                            const c = COUNTRIES.find(ct => ct.code === u.countryCode);
                            const city = c?.cities.find(ct => ct.id === u.cityId);
                            return (
                              <button
                                key={u.id}
                                onClick={() => handleSelectUniversity(u)}
                                className="w-full text-left px-4 py-3 hover:bg-stone-50 transition flex items-start justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="text-sm font-semibold text-stone-900 truncate">{u.name}</div>
                                  <div className="text-xs text-stone-500 mt-0.5">
                                    {city?.name}, {c?.name} • <span className="text-stone-600">{u.programNote}</span>
                                  </div>
                                </div>
                                {u.nationalBadge && (
                                  <span className="shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200">
                                    {u.nationalBadge}
                                  </span>
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-500 mb-1">1. Destination Country</label>
                      <select
                        value={selectedCountryCode}
                        onChange={(e) => handleCountryChange(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 focus:bg-white focus:border-stone-900 rounded-xl text-sm text-stone-900 focus:outline-none"
                      >
                        <option value="">Select destination ({availableCountries.length})...</option>
                        {availableCountries.map(c => (
                          <option key={c.code} value={c.code}>{c.name} ({c.currency})</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-500 mb-1">2. City / Hub</label>
                      <select
                        disabled={!selectedCountry}
                        value={selectedCityId}
                        onChange={(e) => handleCityChange(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm text-stone-900 disabled:opacity-50 focus:outline-none"
                      >
                        <option value="">Choose country first...</option>
                      </select>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100 text-xs text-stone-500">
                  <span className="flex items-center gap-1.5">
                    <LocateFixed className="w-3.5 h-3.5 text-stone-400" />
                    {detectedLabel
                      ? `Auto-detected: ${detectedLabel} • Viewing in ${displayCurrency}`
                      : `Viewing in ${displayCurrency}`}
                  </span>
                  <button
                    type="button"
                    onClick={handleDetectGPS}
                    className="text-stone-700 font-medium underline underline-offset-2 hover:text-stone-950"
                  >
                    {detectingGPS ? 'Detecting GPS...' : 'Use Browser GPS'}
                  </button>
                </div>
              </div>
            </div>

            {/* Clean Benchmark Starters */}
            <div className="text-center space-y-2.5">
              <p className="text-xs text-stone-400">Popular research destinations with deep policy packs:</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {[
                  { id: 'mit', label: 'MIT (J-1 + Boston Costs)' },
                  { id: 'nus', label: 'NUS Singapore (TEP vs STP)' },
                  { id: 'cern', label: 'CERN Geneva (CHF 3,486 Net)' },
                  { id: 'kaust', label: 'KAUST VSRP ($1k + All Covered)' },
                  { id: 'tu-darmstadt', label: 'TU Darmstadt (TU9)' },
                  { id: 'ccu-tw', label: 'CCU Chiayi (Taiwan TEEP)' },
                  { id: 'isi-kolkata', label: 'ISI Kolkata (NIRF)' }
                ].map(item => (
                  <button
                    key={item.id}
                    onClick={() => {
                      const u = UNIVERSITIES.find(x => x.id === item.id);
                      if (u) handleSelectUniversity(u);
                    }}
                    className="text-xs px-3 py-1.5 rounded-full bg-white border border-stone-200 hover:border-stone-900 text-stone-700 transition shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </main>
      ) : (
        /* ================= ACTIVE WORKSPACE ================= */
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT SIDEBAR: Structured Controls (4 cols) */}
          <aside className="lg:col-span-4 space-y-4">
            {/* Journey: FROM -> TO */}
            <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                  From → To Journey
                </span>
                <button
                  onClick={handleResetSelection}
                  className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 hover:text-stone-900 transition"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              </div>

              <div>
                <label className="block text-[11px] text-stone-500 mb-1">From (Any of 198 Passports)</label>
                <OriginPicker value={citizenshipCode} onChange={setCitizenshipCode} compact />
              </div>

              <div className="pt-2 border-t border-stone-100 space-y-2.5">
                <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-lg">
                  <button
                    onClick={() => setSearchMode('university')}
                    className={`py-1.5 text-xs font-semibold rounded-md transition ${
                      searchMode === 'university' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                    }`}
                  >
                    University Search
                  </button>
                  <button
                    onClick={() => setSearchMode('location')}
                    className={`py-1.5 text-xs font-semibold rounded-md transition ${
                      searchMode === 'location' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                    }`}
                  >
                    Country → City
                  </button>
                </div>

                {searchMode === 'university' ? (
                  <div className="relative" ref={uniDropdownRef}>
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      value={uniQuery}
                      onFocus={() => setShowUniDropdown(true)}
                      onChange={(e) => {
                        setUniQuery(e.target.value);
                        setShowUniDropdown(true);
                      }}
                      placeholder="Switch university or lab..."
                      className="w-full pl-9 pr-8 py-2 bg-stone-50 border border-stone-200 focus:bg-white focus:border-stone-900 rounded-xl text-xs font-medium text-stone-900 focus:outline-none"
                    />
                    {uniQuery && (
                      <button
                        onClick={() => { setUniQuery(''); setShowUniDropdown(true); }}
                        className="absolute right-2.5 top-2.5 text-stone-400 hover:text-stone-700"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {showUniDropdown && (
                      <div className="absolute z-40 mt-1.5 w-full max-h-72 overflow-y-auto bg-white border border-stone-200 rounded-xl shadow-xl divide-y divide-stone-100">
                        {filteredUniversities.slice(0, 50).map(u => {
                          const c = COUNTRIES.find(ct => ct.code === u.countryCode);
                          const ctObj = c?.cities.find(x => x.id === u.cityId);
                          return (
                            <button
                              key={u.id}
                              onClick={() => handleSelectUniversity(u)}
                              className="w-full text-left px-3.5 py-2.5 hover:bg-stone-50 transition"
                            >
                              <div className="text-xs font-semibold text-stone-900">{u.name}</div>
                              <div className="text-[11px] text-stone-500">{ctObj?.name}, {c?.name} • {u.nationalBadge}</div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <select
                      value={selectedCountryCode}
                      onChange={(e) => handleCountryChange(e.target.value)}
                      className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium text-stone-900"
                    >
                      {COUNTRIES.map(c => (
                        <option key={c.code} value={c.code}>{c.name} ({c.currency})</option>
                      ))}
                    </select>
                    <select
                      value={selectedCityId}
                      onChange={(e) => handleCityChange(e.target.value)}
                      className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium text-stone-900"
                    >
                      {selectedCountry.cities.map(city => (
                        <option key={city.id} value={city.id}>{city.name}</option>
                      ))}
                    </select>
                    <select
                      value={selectedUniId}
                      onChange={(e) => {
                        const u = UNIVERSITIES.find(x => x.id === e.target.value);
                        if (u) handleSelectUniversity(u);
                        else setSelectedUniId('');
                      }}
                      className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium text-stone-900"
                    >
                      <option value="">General City / Custom Institute ({selectedCity.name})</option>
                      {universitiesInCity.map(u => (
                        <option key={u.id} value={u.id}>{u.name}</option>
                      ))}
                    </select>
                    {!selectedUniId && (
                      <input
                        type="text"
                        value={customInstituteName}
                        onChange={(e) => setCustomInstituteName(e.target.value)}
                        placeholder="Optional custom university/lab name..."
                        className="w-full px-3 py-1.5 bg-stone-50 border border-stone-200 rounded-lg text-xs text-stone-900"
                      />
                    )}
                    <select
                      value={selectedUniId}
                      onChange={(e) => {
                        const u = UNIVERSITIES.find(x => x.id === e.target.value);
                        if (u) handleSelectUniversity(u);
                      }}
                      className="w-full px-3 py-1.5 bg-white border border-stone-200 rounded-lg text-xs text-stone-600"
                    >
                      <option value="">Browse all {universitiesInCountry.length} hubs in {selectedCountry.name}...</option>
                      {universitiesInCountry.map(u => (
                        <option key={u.id} value={u.id}>{u.name}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Stipend, Housing & Duration Card */}
            <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 block">
                Stipend, Housing &amp; Duration
              </span>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-stone-600">Monthly Gross Stipend</label>
                  {selectedUniversity && (
                    <button
                      onClick={() => {
                        setStipendAmount(selectedUniversity.defaultStipendMonthly);
                        setInputCurrency(selectedUniversity.defaultCurrency);
                        setHousingProvided(Boolean(selectedUniversity.housingIncludedDefault));
                        setUtilitiesIncluded(Boolean(selectedUniversity.housingIncludedDefault));
                      }}
                      className="text-[11px] text-stone-500 hover:text-stone-900 underline underline-offset-2"
                    >
                      Auto-fill typical
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <select
                    value={inputCurrency}
                    onChange={(e) => setInputCurrency(e.target.value)}
                    className="w-24 px-2.5 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono font-semibold text-stone-900"
                  >
                    {CURRENCY_DATA.currencies.map(c => (
                      <option key={c.code} value={c.code}>{c.code}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={stipendAmount}
                    onChange={(e) => setStipendAmount(e.target.value)}
                    className="flex-1 px-3 py-2 bg-stone-50 border border-stone-200 focus:bg-white focus:border-stone-900 rounded-xl text-sm font-mono font-semibold text-stone-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Stay Duration: <span className="font-mono font-bold text-stone-900">{durationMonths} {durationMonths === 1 ? 'month' : 'months'}</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min="1"
                    max="24"
                    value={durationMonths}
                    onChange={(e) => setDurationMonths(Number(e.target.value))}
                    className="w-full accent-stone-900 cursor-pointer"
                  />
                  <input
                    type="number"
                    min="1"
                    max="36"
                    value={durationMonths}
                    onChange={(e) => setDurationMonths(Math.max(1, Number(e.target.value)))}
                    className="w-14 px-2 py-1 bg-stone-50 border border-stone-200 rounded-lg text-xs font-mono text-center"
                  />
                </div>
                <div className="flex gap-1.5 mt-2">
                  {[2, 3, 6, 9, 12].map(m => (
                    <button
                      key={m}
                      onClick={() => setDurationMonths(m)}
                      className={`flex-1 py-1 text-[11px] font-mono rounded-lg border transition ${
                        durationMonths === m
                          ? 'bg-stone-900 text-white border-stone-900'
                          : 'bg-stone-50 text-stone-600 border-stone-200 hover:border-stone-400'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Stipend Tax Classification</label>
                <select
                  value={stipendType}
                  onChange={(e) => setStipendType(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-800"
                >
                  <option value="auto">
                    Auto-Detect ({selectedUniversity?.stipendType === 'international_org' ? 'International Org (CERN)' : selectedUniversity?.stipendType === 'employment' ? 'Salaried Research Contract' : 'Academic Scholarship'})
                  </option>
                  <option value="scholarship">Academic Scholarship / Fellowship / Grant</option>
                  <option value="employment">Salaried Employment / Paid Research Assistant</option>
                  <option value="international_org">International Organization Treaty (CERN / UN)</option>
                </select>
              </div>

              {/* Accommodation Toggle */}
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={housingProvided}
                    onChange={(e) => {
                      setHousingProvided(e.target.checked);
                      if (e.target.checked) setUtilitiesIncluded(true);
                    }}
                    className="mt-0.5 w-4 h-4 rounded accent-stone-900"
                  />
                  <div>
                    <span className="text-xs font-semibold text-stone-900 block">
                      Accommodation Provided by Institute
                    </span>
                    <span className="text-[11px] text-stone-500">
                      {housingProvided
                        ? 'Zero rent, utilities & security deposit deducted.'
                        : `Deducting ${selectedCity.name} student market rent.`}
                    </span>
                  </div>
                </label>

                {!housingProvided && (
                  <div className="pt-2 border-t border-stone-200/80 grid grid-cols-2 gap-2">
                    <select
                      value={housingType}
                      onChange={(e) => { setHousingType(e.target.value); setCustomRentUSD(''); }}
                      className="px-2 py-1.5 bg-white border border-stone-200 rounded-lg text-[11px] text-stone-800"
                    >
                      <option value="shared">Shared (~${selectedCity.rentSharedUSD})</option>
                      <option value="studio">Studio (~${selectedCity.rentStudioUSD})</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      placeholder={`Rent USD ($${result.breakdown.defaultRentUSD})`}
                      value={customRentUSD}
                      onChange={(e) => setCustomRentUSD(e.target.value)}
                      className="px-2 py-1.5 bg-white border border-stone-200 rounded-lg text-[11px] font-mono text-stone-900"
                    />
                  </div>
                )}
              </div>
            </div>
          </aside>

          {/* RIGHT WORKSPACE (8 cols) */}
          <section className="lg:col-span-8 space-y-5">
            {/* Top Summary Header Card */}
            <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                    <span className="font-medium text-stone-700">
                      {activeOrigin.flag} {activeOrigin.name} → {selectedCity.name}, {selectedCountry.name}
                    </span>
                    {selectedUniversity?.nationalBadge && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200">
                        {selectedUniversity.nationalBadge}
                      </span>
                    )}
                    {selectedUniversity?.qsRank > 0 && selectedUniversity.qsRank <= 1000 && (
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                        QS #{selectedUniversity.qsRank}
                      </span>
                    )}
                  </div>
                  <h1 className="text-xl sm:text-2xl font-serif-display text-stone-900 tracking-tight">
                    {activeTitle}
                  </h1>
                  {selectedUniversity?.programNote && (
                    <p className="text-xs text-stone-500">{selectedUniversity.programNote}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleTogglePin}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition shrink-0 ${
                    isAlreadyPinned
                      ? 'bg-emerald-700 text-white border-emerald-700 hover:bg-emerald-800'
                      : 'bg-stone-900 text-white border-stone-900 hover:bg-stone-800'
                  }`}
                >
                  {isAlreadyPinned ? (
                    <><Check className="w-3.5 h-3.5" /> Pinned to Compare</>
                  ) : (
                    <><Plus className="w-3.5 h-3.5" /> Pin to Compare</>
                  )}
                </button>
              </div>

              {/* 4 Clean KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-stone-100">
                <div className="p-3 rounded-xl bg-[#F8F7F4] border border-stone-200/70">
                  <div className="text-[11px] text-stone-500">After-Tax / Month</div>
                  <div className="text-lg font-bold font-mono text-stone-900 mt-1">
                    {formatMoney(result.netAfterTaxMonthlyUSD)}
                  </div>
                  <div className="text-[11px] text-stone-500 mt-0.5">
                    Tax: <span className="text-rose-700 font-mono">{result.effectiveTaxRate.toFixed(1)}%</span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#F8F7F4] border border-stone-200/70">
                  <div className="text-[11px] text-stone-500">Monthly Surplus</div>
                  <div className={`text-lg font-bold font-mono mt-1 ${result.monthlyNetSavingsUSD >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {formatMoney(result.monthlyNetSavingsUSD)}
                  </div>
                  <div className="text-[11px] text-stone-500 mt-0.5">
                    Costs: {formatMoney(result.breakdown.totalMonthlyLivingExpensesUSD)}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#F8F7F4] border border-stone-200/70">
                  <div className="text-[11px] text-stone-500">Day-1 Cash Needed</div>
                  <div className="text-lg font-bold font-mono text-stone-900 mt-1">
                    {formatMoney(result.upfront.totalDay1CashUSD)}
                  </div>
                  <div className="text-[11px] text-stone-500 mt-0.5">
                    Flight + Visa + Deposit
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#F8F7F4] border border-stone-200/70">
                  <div className="text-[11px] text-stone-500">PPP Affordability</div>
                  <div className={`text-lg font-bold font-mono mt-1 ${
                    result.ppp.stipendAdequacyRatio >= 1.25
                      ? 'text-emerald-700'
                      : result.ppp.stipendAdequacyRatio >= 0.95
                        ? 'text-amber-700'
                        : 'text-rose-700'
                  }`}>
                    {result.ppp.stipendAdequacyRatio.toFixed(2)}×
                  </div>
                  <div className="text-[11px] text-stone-500 mt-0.5">
                    {result.ppp.stipendAdequacyRatio >= 1.25 ? 'Comfortable' : result.ppp.stipendAdequacyRatio >= 0.95 ? 'Tight / Break-even' : 'Underfunded'}
                  </div>
                </div>
              </div>
            </div>

            {/* 4 Focused Workspace Tabs */}
            <div className="flex items-center gap-1 border-b border-stone-200 overflow-x-auto">
              {[
                { id: 'overview', label: 'Overview & Daily Budget' },
                { id: 'living', label: 'Living, SIM & Transit' },
                { id: 'visa', label: `Visa, Duration & Tax (${formatMoney(result.upfront.visaUSD)})` },
                { id: 'sources', label: `Official Sources (${result.sources.length})` }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition whitespace-nowrap -mb-[1px] ${
                    activeTab === tab.id
                      ? 'border-stone-900 text-stone-900'
                      : 'border-transparent text-stone-500 hover:text-stone-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* ==================== TAB 1: OVERVIEW, DAY-1 CASH & DAILY BUDGET ==================== */}
            {activeTab === 'overview' && (
              <div className="space-y-4">
                {/* Upfront Day-1 Cash + Daily Pocket Budget Side-by-Side */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Day-1 Upfront Cash Required Before First Paycheck */}
                  <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                        <Wallet className="w-4 h-4 text-stone-700" />
                        Upfront Cash Before Payday
                      </h2>
                      <span className="text-xs font-mono font-bold text-stone-900">
                        {formatMoney(result.upfront.totalDay1CashUSD)}
                      </span>
                    </div>
                    <div className="space-y-2 text-xs font-mono">
                      <div className="flex justify-between py-1 border-b border-stone-100">
                        <span className="font-sans text-stone-600">
                          Round-Trip Flight ({activeOrigin.code} ↔ {selectedCountry.code})
                        </span>
                        <span className={result.upfront.flightsCoveredByUni ? 'text-emerald-700 font-semibold' : 'text-stone-900'}>
                          {result.upfront.flightsCoveredByUni ? 'Covered (0)' : formatMoney(result.upfront.flightUSD)}
                        </span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-stone-100">
                        <span className="font-sans text-stone-600">Visa, SEVIS/IHS &amp; Medical</span>
                        <span className={result.upfront.visaCoveredByUni ? 'text-emerald-700 font-semibold' : 'text-stone-900'}>
                          {result.upfront.visaCoveredByUni ? 'Covered (0)' : formatMoney(result.upfront.visaUSD)}
                        </span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-stone-100">
                        <span className="font-sans text-stone-600">
                          Housing Deposit ({result.upfront.depositMonths}× rent, refundable)
                        </span>
                        <span className="text-stone-900">
                          {result.upfront.depositUSD === 0 ? '0' : formatMoney(result.upfront.depositUSD)}
                        </span>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="font-sans text-stone-600">
                          Month-1 Buffer (~{result.upfront.firstPaydayLagDays}d payday lag)
                        </span>
                        <span className="text-stone-900">{formatMoney(result.upfront.firstMonthBufferUSD)}</span>
                      </div>
                    </div>
                    <p className="text-[11px] text-stone-500 leading-relaxed pt-1 border-t border-stone-100">
                      {result.upfront.depositNote}
                    </p>
                  </div>

                  {/* Daily Pocket Expenses (Real Day-to-Day Spend) */}
                  <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                        <Coffee className="w-4 h-4 text-stone-700" />
                        Daily Out-of-Pocket Budget
                      </h2>
                      <span className="text-xs font-mono font-bold text-stone-900">
                        {formatMoney(result.daily.totalDailyPocketUSD)}/day
                      </span>
                    </div>
                    <div className="space-y-2 text-xs font-mono">
                      <div className="flex justify-between py-1 border-b border-stone-100">
                        <span className="font-sans text-stone-600">Breakfast &amp; Coffee</span>
                        <span className="text-stone-900">{formatMoney(result.daily.breakfastUSD)}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-stone-100">
                        <span className="font-sans text-stone-600">Campus Canteen / Lunch</span>
                        <span className="text-stone-900">{formatMoney(result.daily.lunchUSD)}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-stone-100">
                        <span className="font-sans text-stone-600">Dinner &amp; Groceries Share</span>
                        <span className="text-stone-900">{formatMoney(result.daily.dinnerUSD)}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-stone-100">
                        <span className="font-sans text-stone-600">Local Commute / Day</span>
                        <span className="text-stone-900">{formatMoney(result.daily.commuteUSD)}</span>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="font-sans text-stone-600">SIM, Laundry &amp; Essentials / Day</span>
                        <span className="text-stone-900">{formatMoney(result.daily.miscUSD)}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-stone-500 pt-1 border-t border-stone-100">
                      <span>Weekly Grocery Basket: <strong className="font-mono text-stone-800">{formatMoney(result.daily.weeklyGroceriesUSD)}/wk</strong></span>
                      <span>Local: <strong className="font-mono text-stone-800">{formatMoney(result.daily.totalDailyPocketUSD, selectedCountry.currency)}/day</strong></span>
                    </div>
                  </div>
                </div>

                {/* Itemized Monthly & Full-Stay Ledger */}
                <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-stone-900">Itemized Monthly &amp; {durationMonths}-Month Cashflow Ledger</h2>
                    <span className="text-xs font-mono text-stone-500">
                      Local gross: {selectedCountry.symbol}{Math.round(result.grossMonthlyLocal).toLocaleString()}/mo
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="border-b border-stone-200 text-stone-400">
                          <th className="py-2 font-medium">Component</th>
                          <th className="py-2 font-medium text-right">Monthly ({displayCurrency})</th>
                          <th className="py-2 font-medium text-right">{durationMonths}-Mo Total ({displayCurrency})</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 font-mono">
                        <tr>
                          <td className="py-2.5 font-sans font-medium text-stone-900">Gross Stipend</td>
                          <td className="py-2.5 text-right text-stone-900">{formatMoney(result.grossMonthlyUSD)}</td>
                          <td className="py-2.5 text-right text-stone-900">{formatMoney(result.totals.totalGrossUSD)}</td>
                        </tr>
                        <tr>
                          <td className="py-2.5 font-sans text-stone-600">Income / Withholding Tax ({result.effectiveTaxRate.toFixed(1)}%)</td>
                          <td className="py-2.5 text-right text-rose-700">{result.monthlyTaxUSD === 0 ? '0' : `-${formatMoney(result.monthlyTaxUSD)}`}</td>
                          <td className="py-2.5 text-right text-rose-700">{result.totals.totalTaxUSD === 0 ? '0' : `-${formatMoney(result.totals.totalTaxUSD)}`}</td>
                        </tr>
                        <tr>
                          <td className="py-2.5 font-sans text-stone-600">
                            Accommodation ({housingProvided ? 'Institute Provided' : housingType === 'studio' ? 'Private Studio' : 'Shared / Dorm'})
                          </td>
                          <td className="py-2.5 text-right text-stone-700">{housingProvided ? '0' : `-${formatMoney(result.breakdown.rentUSD)}`}</td>
                          <td className="py-2.5 text-right text-stone-700">{housingProvided ? '0' : `-${formatMoney(result.totals.totalRentUSD)}`}</td>
                        </tr>
                        <tr>
                          <td className="py-2.5 font-sans text-stone-600">Utilities (Electricity, Water, Heat, Wi-Fi)</td>
                          <td className="py-2.5 text-right text-stone-700">{result.breakdown.utilitiesUSD === 0 ? '0' : `-${formatMoney(result.breakdown.utilitiesUSD)}`}</td>
                          <td className="py-2.5 text-right text-stone-700">{result.totals.totalUtilitiesUSD === 0 ? '0' : `-${formatMoney(result.totals.totalUtilitiesUSD)}`}</td>
                        </tr>
                        <tr>
                          <td className="py-2.5 font-sans text-stone-600">Fooding ({foodStyle === 'frugal' ? 'Self-Cook' : foodStyle === 'dining' ? 'Dining Out' : 'Canteen + Cook'})</td>
                          <td className="py-2.5 text-right text-stone-700">-{formatMoney(result.breakdown.foodUSD)}</td>
                          <td className="py-2.5 text-right text-stone-700">-{formatMoney(result.totals.totalFoodUSD)}</td>
                        </tr>
                        <tr>
                          <td className="py-2.5 font-sans text-stone-600">Mobile SIM ({selectedCountry.telecom?.operator})</td>
                          <td className="py-2.5 text-right text-stone-700">-{formatMoney(result.breakdown.telecomUSD)}</td>
                          <td className="py-2.5 text-right text-stone-700">-{formatMoney(result.totals.totalTelecomUSD)}</td>
                        </tr>
                        <tr>
                          <td className="py-2.5 font-sans text-stone-600">External Public Transport</td>
                          <td className="py-2.5 text-right text-stone-700">{result.breakdown.transitUSD === 0 ? '0' : `-${formatMoney(result.breakdown.transitUSD)}`}</td>
                          <td className="py-2.5 text-right text-stone-700">{result.totals.totalTransitUSD === 0 ? '0' : `-${formatMoney(result.totals.totalTransitUSD)}`}</td>
                        </tr>
                        <tr>
                          <td className="py-2.5 font-sans text-stone-600">Local Health Insurance</td>
                          <td className="py-2.5 text-right text-stone-700">{result.breakdown.healthUSD === 0 ? '0' : `-${formatMoney(result.breakdown.healthUSD)}`}</td>
                          <td className="py-2.5 text-right text-stone-700">{result.totals.totalHealthUSD === 0 ? '0' : `-${formatMoney(result.totals.totalHealthUSD)}`}</td>
                        </tr>
                        {result.breakdown.monthlyMiscAndFeesUSD > 0 && (
                          <tr>
                            <td className="py-2.5 font-sans text-stone-600">Mandatory Local / University Fees (e.g. GEZ / SERAFE / MSF)</td>
                            <td className="py-2.5 text-right text-stone-700">-{formatMoney(result.breakdown.monthlyMiscAndFeesUSD)}</td>
                            <td className="py-2.5 text-right text-stone-700">-{formatMoney(result.totals.totalMiscFeesUSD)}</td>
                          </tr>
                        )}
                        <tr>
                          <td className="py-2.5 font-sans text-stone-600">One-Time Visa &amp; Permit Fees</td>
                          <td className="py-2.5 text-right text-stone-400">—</td>
                          <td className="py-2.5 text-right text-rose-700">
                            {result.upfront.visaUSD === 0 ? '0 (Exempt / Covered)' : `-${formatMoney(result.upfront.visaUSD)}`}
                          </td>
                        </tr>
                        <tr className="bg-stone-50 font-bold">
                          <td className="py-3 px-2 font-sans text-stone-900 rounded-l-lg">Net Surplus / Deficit</td>
                          <td className={`py-3 text-right ${result.monthlyNetSavingsUSD >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {formatMoney(result.monthlyNetSavingsUSD)}/mo
                          </td>
                          <td className={`py-3 px-2 text-right rounded-r-lg ${result.totals.totalNetAfterEverythingUSD >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {formatMoney(result.totals.totalNetAfterEverythingUSD)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* PPP Reality Check Strip */}
                <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                      <Gauge className="w-4 h-4 text-stone-700" />
                      Purchasing Power Parity (World Bank ICP, US = 100)
                    </h3>
                    <span className="text-xs font-mono text-stone-500">
                      {selectedCountry.name} ({result.ppp.destPpp}) vs {activeOrigin.name} ({result.ppp.homePpp})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-[#F8F7F4] border border-stone-200/70">
                      <div className="text-stone-500">Price Level vs {activeOrigin.name}</div>
                      <div className="text-base font-bold font-mono text-stone-900 mt-0.5">
                        {result.ppp.costMultiplierVsHome.toFixed(2)}×
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F8F7F4] border border-stone-200/70">
                      <div className="text-stone-500">Local Purchasing Power</div>
                      <div className="text-base font-bold font-mono text-stone-900 mt-0.5">
                        ${Math.round(result.ppp.stipendInPppIntlUSD).toLocaleString()} PPP-$
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F8F7F4] border border-stone-200/70">
                      <div className="text-stone-500">Monthly Savings in {activeOrigin.currency}</div>
                      <div className={`text-base font-bold font-mono mt-0.5 ${result.monthlyNetSavingsUSD >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {formatMoney(result.monthlyNetSavingsUSD, activeOrigin.currency)}/mo
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB 2: LIVING, SIM, TRANSIT & INSIDER ALERTS ==================== */}
            {activeTab === 'living' && (
              <div className="space-y-4">
                {/* University Insider Policy Alerts & Hidden Fees */}
                <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
                  <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-700" />
                    Hidden Costs &amp; {selectedUniversity ? selectedUniversity.shortName : selectedCountry.name} Insider Notes
                  </h2>
                  <p className="text-xs text-stone-600 leading-relaxed bg-[#F8F7F4] p-3 rounded-xl border border-stone-200/70">
                    <strong>Country Note ({selectedCountry.name}):</strong> {result.policyMeta.hiddenFeeSummary}
                  </p>
                  {result.policyMeta.insiderAlerts.length > 0 && (
                    <ul className="space-y-2 text-xs text-stone-700">
                      {result.policyMeta.insiderAlerts.map((alert, i) => (
                        <li key={i} className="flex items-start gap-2 leading-relaxed">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-stone-900 shrink-0" />
                          <span>{alert}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Campus Mobility & External Transit */}
                <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                      <Bus className="w-4 h-4 text-stone-700" />
                      Institute Transport — Internal vs. External
                    </h2>
                    <div className="inline-flex p-0.5 bg-stone-100 rounded-lg border border-stone-200/70">
                      {[
                        { id: 'student_pass', label: `Student ($${result.breakdown.studentTransitUSD})` },
                        { id: 'standard', label: `Standard ($${result.breakdown.standardTransitUSD})` },
                        { id: 'campus_only', label: 'Campus/Bike ($0)' }
                      ].map(opt => (
                        <button
                          key={opt.id}
                          onClick={() => setTransitMode(opt.id)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                            transitMode === opt.id ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-[#F8F7F4] border border-stone-200/70 space-y-1">
                      <div className="font-semibold text-stone-900">Internal University Shuttle / Campus</div>
                      <p className="text-stone-600 leading-relaxed">
                        {selectedUniversity?.transit?.internalShuttle || `City-level model for ${selectedCity.name}. Check host department for internal campus shuttles.`}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#F8F7F4] border border-stone-200/70 space-y-1">
                      <div className="font-semibold text-stone-900">External City &amp; Regional Transit</div>
                      <p className="text-stone-600 leading-relaxed">
                        {selectedUniversity?.transit?.externalTransit || `Standard public transit pass in ${selectedCity.name} averages ~$${selectedCity.transitUSD}/mo.`}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Fooding, Utilities, SIM & Health */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                    <div>
                      <label className="text-xs font-bold text-stone-900 flex items-center gap-1.5 mb-2">
                        <Utensils className="w-3.5 h-3.5 text-stone-600" />
                        Fooding Style (Base: ${selectedCity.foodUSD}/mo)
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
                                ? 'bg-stone-900 text-white border-stone-900'
                                : 'bg-[#F8F7F4] border-stone-200 text-stone-600 hover:border-stone-400'
                            }`}
                          >
                            <div className="text-xs font-semibold">{opt.label}</div>
                            <div className="text-[10px] opacity-75">{opt.sub}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-stone-100 space-y-2.5 text-xs">
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="text-stone-700">Utilities included in rent (~${selectedCity.utilitiesUSD}/mo)</span>
                        <input
                          type="checkbox"
                          disabled={housingProvided}
                          checked={housingProvided || utilitiesIncluded}
                          onChange={(e) => setUtilitiesIncluded(e.target.checked)}
                          className="w-4 h-4 accent-stone-900"
                        />
                      </label>
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="text-stone-700 flex items-center gap-1.5">
                          <HeartPulse className="w-3.5 h-3.5 text-stone-500" />
                          Local Health Insurance (~${selectedCity.healthInsUSD}/mo)
                        </span>
                        <input
                          type="checkbox"
                          checked={includeHealthInsurance}
                          onChange={(e) => setIncludeHealthInsurance(e.target.checked)}
                          className="w-4 h-4 accent-stone-900"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                        <Wifi className="w-3.5 h-3.5 text-stone-600" />
                        Best-Value SIM ({selectedCountry.name})
                      </h3>
                      <span className="text-xs font-mono font-bold text-stone-900">
                        {selectedCountry.symbol}{selectedCountry.telecom?.localMonthly}/mo
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-[#F8F7F4] border border-stone-200/70 space-y-1">
                      <div className="text-xs font-semibold text-stone-900">{selectedCountry.telecom?.operator}</div>
                      <div className="text-[11px] text-stone-600">{selectedCountry.telecom?.plan}</div>
                      <div className="text-[11px] text-stone-500">Alt: {selectedCountry.telecom?.alt}</div>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs pt-1">
                      <span className="text-stone-500">Override monthly SIM (USD):</span>
                      <input
                        type="number"
                        min="0"
                        placeholder={`$${selectedCountry.telecom?.usdMonthly}`}
                        value={customTelecomUSD}
                        onChange={(e) => setCustomTelecomUSD(e.target.value)}
                        className="w-24 px-2.5 py-1 bg-stone-50 border border-stone-200 rounded-lg text-xs font-mono text-stone-900"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB 3: VISA, DURATION SPLIT & TAX LAW ==================== */}
            {activeTab === 'visa' && (
              <div className="space-y-4">
                {/* Active Visa Track */}
                <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs text-stone-500">
                        {activeOrigin.flag} {activeOrigin.name} Passport → {selectedCountry.name} ({durationMonths} months)
                      </div>
                      <h2 className="text-base font-bold text-stone-900 mt-0.5">{result.visaInfo.visaName}</h2>
                    </div>
                    <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-stone-100 text-stone-700 border border-stone-200">
                      {result.visaInfo.citizenshipImpact}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-[#F8F7F4] border border-stone-200/70">
                      <div className="text-stone-500">Total Visa &amp; Permit Cost</div>
                      <div className="text-lg font-bold font-mono text-stone-900 mt-1">
                        {result.upfront.visaCoveredByUni ? 'Covered (0)' : formatMoney(result.visaInfo.totalFeeUSD)}
                      </div>
                      {displayCurrency !== 'USD' && !result.upfront.visaCoveredByUni && (
                        <div className="text-[11px] font-mono text-stone-500">${result.visaInfo.totalFeeUSD} USD</div>
                      )}
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#F8F7F4] border border-stone-200/70">
                      <div className="text-stone-500">Consular / Gov Fee</div>
                      <div className="text-lg font-bold font-mono text-stone-900 mt-1">
                        {formatMoney(result.visaInfo.govFeeUSD)}
                      </div>
                      <div className="text-[11px] text-stone-500">Processing: {result.visaInfo.processingDays}</div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#F8F7F4] border border-stone-200/70">
                      <div className="text-stone-500">SEVIS / IHS / Biometrics / TB</div>
                      <div className="text-lg font-bold font-mono text-stone-900 mt-1">
                        {formatMoney(result.visaInfo.extraFeeUSD)}
                      </div>
                      <div className="text-[11px] text-stone-500">{result.visaInfo.extraFeeLabel}</div>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-700 leading-relaxed flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-stone-900 mb-0.5">{result.visaInfo.tierLabel || 'Visa Guidance'}</div>
                      <p>{result.visaInfo.notes}</p>
                    </div>
                  </div>

                  {/* Opposite Duration Threshold Comparison (e.g., NUS <=3 mo MOM TEP vs >3 mo ICA Student Pass!) */}
                  {result.visaInfo.altTrack && (
                    <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <div className="font-semibold text-amber-950">
                          Duration Threshold Notice — {result.visaInfo.altTrack.label}:
                        </div>
                        <div className="text-amber-900">
                          Switches to <strong>{result.visaInfo.altTrack.name}</strong> (~{formatMoney(result.visaInfo.altTrack.estFeeUSD)})
                        </div>
                      </div>
                      <button
                        onClick={() => setDurationMonths(
                          durationMonths <= result.visaInfo.shortTermMonths
                            ? result.visaInfo.shortTermMonths + 3
                            : Math.max(1, result.visaInfo.shortTermMonths)
                        )}
                        className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-950 font-semibold hover:bg-amber-100 transition"
                      >
                        Preview {durationMonths <= result.visaInfo.shortTermMonths ? `${result.visaInfo.shortTermMonths + 3} mo` : `${result.visaInfo.shortTermMonths} mo`}
                      </button>
                    </div>
                  )}
                </div>

                {/* Statutory Tax & Treaty Card */}
                <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-700" /> Statutory Tax Rule ({selectedCountry.name})
                    </h3>
                    <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                      result.monthlyTaxUSD === 0
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}>
                      {result.taxStatusBadge}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">{result.taxExplanation}</p>
                  {result.treatyNote && (
                    <p className="text-xs text-stone-800 bg-stone-50 border border-stone-200 rounded-lg p-2.5">
                      <strong>Tax Treaty ({activeOrigin.name} → {selectedCountry.name}):</strong> {result.treatyNote}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* ==================== TAB 4: OFFICIAL SOURCES & POLICY CITATIONS ==================== */}
            {activeTab === 'sources' && (
              <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
                  <div>
                    <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-stone-700" />
                      Verified Official Sources &amp; Policy Documents
                    </h2>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Every tax rule, visa fee, duration threshold, and benefit for {selectedCountry.name} is backed by official government or university portals.
                    </p>
                  </div>
                  <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-stone-100 text-stone-600 border border-stone-200">
                    Verified: {result.policyMeta.lastVerified}
                  </span>
                </div>

                <div className="divide-y divide-stone-100">
                  {result.sources.map((src, idx) => (
                    <a
                      key={idx}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-3 flex items-center justify-between gap-4 hover:bg-stone-50 -mx-2 px-2 rounded-lg transition group"
                    >
                      <div className="min-w-0">
                        <span className="inline-block text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-stone-100 text-stone-600 mb-1">
                          {src.category}
                        </span>
                        <div className="text-xs font-semibold text-stone-900 group-hover:underline">
                          {src.title}
                        </div>
                        <div className="text-[11px] font-mono text-stone-400 truncate mt-0.5">
                          {src.url}
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-stone-400 group-hover:text-stone-900 shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </section>
        </main>
      )}

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-stone-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-stone-700 flex items-center gap-3 text-xs">
          <span>{toast.message}</span>
          {toast.showCompareAction && (
            <button
              onClick={() => {
                setViewMode('compare');
                setToast(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-stone-900 font-semibold hover:bg-stone-100 transition"
            >
              View ({pinnedOffers.length}) <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-stone-200/80 bg-[#F8F7F4] py-4 px-4 sm:px-6 text-[11px] text-stone-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>
            StipendScope • {ORIGINS_DATA.origins.length} Origin Countries → {UNIVERSITIES.length} Universities in {COUNTRIES.length} Major Economies • {CURRENCY_DATA.currencies.length} World Currencies
          </div>
          <div>
            Policy Registry v{POLICIES_DATA.version} • FX: {rateMeta.source} ({rateMeta.updatedAt})
          </div>
        </div>
      </footer>
    </div>
  );
}
