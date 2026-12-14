import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search, Globe, Building2, MapPin, Home, ShieldCheck, Plane,
  Scale, RefreshCw, Plus, X, Wifi, Utensils, Bus, TrainFront,
  Gauge, HeartPulse, Check, RotateCcw, ArrowRight, Info, LocateFixed
} from 'lucide-react';
import COUNTRIES from './data/countries.json';
import UNIVERSITIES from './data/universities.json';
import VISA_DATA from './data/visas.json';
import CURRENCY_DATA from './data/currencies.json';
import CurrencyPicker from './components/CurrencyPicker';
import CompareView from './components/CompareView';
import { calculateStipendModel, getUsdRate, getCurrencyMeta } from './utils/calculator';

const STORAGE_KEY = 'stipendscope_pinned_v3';

export default function App() {
  // Active Top-Level View: 'planner' | 'compare'
  const [viewMode, setViewMode] = useState('planner');

  // Active Result Tab inside Planner: 'ledger' | 'living' | 'visa'
  const [activeTab, setActiveTab] = useState('ledger');

  // Search Mode: 'university' | 'location'
  const [searchMode, setSearchMode] = useState('university');
  const [regionFilter, setRegionFilter] = useState('ALL');

  // NO DEFAULT UNIVERSITY ON REFRESH — Clean landing state until user picks one
  const [selectedCountryCode, setSelectedCountryCode] = useState('');
  const [selectedCityId, setSelectedCityId] = useState('');
  const [selectedUniId, setSelectedUniId] = useState('');
  const [customInstituteName, setCustomInstituteName] = useState('');

  // Autocomplete Search Input
  const [uniQuery, setUniQuery] = useState('');
  const [showUniDropdown, setShowUniDropdown] = useState(false);
  const uniDropdownRef = useRef(null);

  // Financial & Personal State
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

  // Display Currency & Geo Detection
  const [displayCurrency, setDisplayCurrency] = useState('USD');
  const [detectedLabel, setDetectedLabel] = useState('');
  const [detectingGPS, setDetectingGPS] = useState(false);

  // Live FX State
  const [liveRates, setLiveRates] = useState(null);
  const [rateMeta, setRateMeta] = useState({ source: 'Dec 2026 Reference', updatedAt: 'Dec 2026' });
  const [loadingRates, setLoadingRates] = useState(false);

  // Persistent Pinned Comparison Offers + Toast Notification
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
      // ignore storage quota issues
    }
  }, [pinnedOffers]);

  const showToast = (message, showCompareAction = false) => {
    setToast({ message, showCompareAction });
    setTimeout(() => setToast(null), 4000);
  };

  // Apply detected country -> set display currency & citizenship if matched
  const applyDetectedCountry = (countryCode, cityLabel) => {
    if (!countryCode) return;
    const cc = countryCode.toUpperCase();
    const mappedCurr = CURRENCY_DATA.countryToCurrency[cc];
    if (mappedCurr) {
      setDisplayCurrency(mappedCurr);
    }
    const matchedCit = VISA_DATA.citizenships.find(c => c.code === cc);
    if (matchedCit) {
      setCitizenshipCode(matchedCit.code);
    }
    setDetectedLabel(cityLabel ? `${cityLabel}, ${cc}` : cc);
  };

  // Initial Silent IP Geo + Live FX Rate Load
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
      // seamless fallback
    } finally {
      setLoadingRates(false);
    }
  };

  useEffect(() => {
    fetchLiveRates();
    // Auto-detect visitor location via Vercel edge geo headers silently on first visit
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
        // fallback to browser timezone / locale
      }
      try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
        if (tz.includes('Kolkata') || tz.includes('Calcutta')) applyDetectedCountry('IN', 'India');
        else if (tz.includes('Lagos')) applyDetectedCountry('NG', 'Nigeria');
        else if (tz.includes('Nairobi')) applyDetectedCountry('KE', 'Kenya');
        else if (tz.includes('London')) applyDetectedCountry('GB', 'UK');
        else if (tz.includes('Berlin') || tz.includes('Paris')) applyDetectedCountry('DE', 'Europe');
      } catch {
        // ignore
      }
    })();
  }, []);

  // Explicit Browser GPS Location Detection
  const handleDetectGPS = () => {
    if (!navigator.geolocation) {
      showToast('Browser GPS is not available on this device.');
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
              const curr = CURRENCY_DATA.countryToCurrency[data.country] || 'USD';
              showToast(`GPS detected ${data.city || data.country} — currency set to ${curr}`);
            } else {
              showToast('Could not resolve country from GPS coordinates.');
            }
          }
        } catch {
          showToast('Location lookup failed. Choose currency manually.');
        } finally {
          setDetectingGPS(false);
        }
      },
      () => {
        setDetectingGPS(false);
        showToast('GPS permission denied. You can search any of 114+ currencies manually.');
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

  // Resolved Destination Objects (null until user chooses!)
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

  // Smart Multi-Token University Search (matches name, acronym, TU9, NIRF, CCU, Minnesota, CMI, ISI, city, country)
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

  // Selection Handlers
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
    setActiveTab('ledger');
  };

  // Run Core Calculation Only When Destination Is Selected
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

  const formatMoney = (amountUSD, targetCurr = displayCurrency) => {
    const rate = getUsdRate(targetCurr, selectedCountry, liveRates);
    const val = rate > 0 ? amountUSD / rate : amountUSD;
    const meta = getCurrencyMeta(targetCurr);
    const sign = val < 0 ? '-' : '';
    return `${sign}${meta.symbol}${Math.abs(Math.round(val)).toLocaleString('en-US')}`;
  };

  const activeTitle = selectedUniversity
    ? selectedUniversity.name
    : (customInstituteName.trim()
        ? `${customInstituteName.trim()} (${selectedCity?.name})`
        : `${selectedCity?.name}, ${selectedCountry?.name}`);

  // Current Offer Fingerprint so Pin Button reflects exact pinned state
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
      otherLivingUSD: result.breakdown.foodUSD + result.breakdown.telecomUSD + result.breakdown.transitUSD + result.breakdown.healthUSD,
      monthlyNetSavingsUSD: result.monthlyNetSavingsUSD,
      visaName: result.visaInfo.visaName,
      visaFeeUSD: result.visaInfo.totalFeeUSD,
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

  const activeCitizen = VISA_DATA.citizenships.find(c => c.code === citizenshipCode) || VISA_DATA.citizenships[0];

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-stone-900 flex flex-col">
      {/* Clean Minimal Top Navigation */}
      <header className="sticky top-0 z-40 bg-[#F8F7F4]/90 backdrop-blur-md border-b border-stone-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button
            onClick={() => setViewMode('planner')}
            className="flex items-center gap-2.5 text-left group"
          >
            <div className="w-8 h-8 rounded-lg bg-stone-900 text-white flex items-center justify-center font-serif-display text-lg">
              S
            </div>
            <div>
              <div className="font-semibold text-sm tracking-tight text-stone-900 flex items-center gap-2">
                StipendScope
                <span className="hidden md:inline text-[10px] font-medium px-2 py-0.5 rounded-full bg-stone-200/80 text-stone-600">
                  2026 Edition
                </span>
              </div>
              <div className="text-[11px] text-stone-500 hidden sm:block">
                Stipend, Tax, Living &amp; Visa Planner
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Compare Button — Always Visible & Unmistakable */}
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

            {/* Searchable 114+ World Currency Picker + GPS Auto-Detect */}
            <CurrencyPicker
              value={displayCurrency}
              onChange={setDisplayCurrency}
              onDetectGPS={handleDetectGPS}
              detectingGPS={detectingGPS}
              detectedLabel={detectedLabel}
            />

            <button
              onClick={fetchLiveRates}
              title={`Exchange Rates: ${rateMeta.source} (${rateMeta.updatedAt})`}
              className="p-2 rounded-lg bg-white border border-stone-200 hover:border-stone-400 text-stone-500 hover:text-stone-900 transition hidden sm:flex"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRates ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT SWITCHER */}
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
        /* ================= CLEAN, UNCLUTTERED LANDING STATE (NO DEFAULT SELECTION) ================= */
        <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-12 sm:py-16">
          <div className="max-w-2xl w-full space-y-8">
            <div className="text-center space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-stone-600 bg-white border border-stone-200 px-3 py-1 rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <span>{COUNTRIES.length} Major Economies</span>
                <span className="text-stone-300">•</span>
                <span>{UNIVERSITIES.length} National Flagship Universities</span>
                <span className="text-stone-300">•</span>
                <span>{CURRENCY_DATA.currencies.length} World Currencies</span>
              </div>
              <h1 className="text-4xl sm:text-5xl font-serif-display text-stone-900 tracking-tight leading-[1.08]">
                Know what a research stipend is actually worth.
              </h1>
              <p className="text-sm sm:text-base text-stone-500 max-w-xl mx-auto leading-relaxed">
                Calculate real after-tax income, accommodation, utilities, food, country-best mobile SIM, campus transit, visa fees, and PPP purchasing power—before you accept an offer.
              </p>
            </div>

            {/* Clean Centered Search & Filter Card */}
            <div className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
              {/* Mode Toggle + Citizenship */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="inline-flex p-1 bg-stone-100 rounded-xl border border-stone-200/70">
                  <button
                    onClick={() => setSearchMode('university')}
                    className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                      searchMode === 'university' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" /> Search University / Lab
                  </button>
                  <button
                    onClick={() => setSearchMode('location')}
                    className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                      searchMode === 'location' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5" /> Country → City
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-stone-500">Passport:</span>
                  <select
                    value={citizenshipCode}
                    onChange={(e) => setCitizenshipCode(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-stone-50 border border-stone-200 text-xs font-medium text-stone-800 focus:outline-none focus:border-stone-500"
                  >
                    {VISA_DATA.citizenships.map(c => (
                      <option key={c.code} value={c.code}>{c.flag} {c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Region Filter Pills */}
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
                    placeholder="Search any university, lab, city, or ranking (e.g. MIT, TU9, ISI Kolkata, CMI, Minnesota, CCU, KAUST, CERN)..."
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
                            No direct match in our {UNIVERSITIES.length} pre-mapped hubs. Switch to <strong>Country → City</strong> to model any city or custom lab.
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
                              <div className="flex items-center gap-1.5 shrink-0">
                                {u.nationalBadge && (
                                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200">
                                    {u.nationalBadge}
                                  </span>
                                )}
                              </div>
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
                    <label className="block text-xs font-medium text-stone-500 mb-1.5">1. Select Country</label>
                    <select
                      value={selectedCountryCode}
                      onChange={(e) => handleCountryChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 focus:bg-white focus:border-stone-900 rounded-xl text-sm text-stone-900 focus:outline-none"
                    >
                      <option value="">Choose a country ({availableCountries.length})...</option>
                      {availableCountries.map(c => (
                        <option key={c.code} value={c.code}>{c.name} ({c.currency})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-500 mb-1.5">2. Select City / Research Hub</label>
                    <select
                      disabled={!selectedCountry}
                      value={selectedCityId}
                      onChange={(e) => handleCityChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-sm text-stone-900 disabled:opacity-50 focus:outline-none"
                    >
                      <option value="">Select country first...</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Subtle Location / Currency Info Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100 text-xs text-stone-500">
                <span className="flex items-center gap-1.5">
                  <LocateFixed className="w-3.5 h-3.5 text-stone-400" />
                  {detectedLabel
                    ? `Detected: ${detectedLabel} • Viewing in ${displayCurrency}`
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

            {/* Subtle Example Links — Not Pre-Selected, Just 1-Click Starters */}
            <div className="text-center space-y-2.5">
              <p className="text-xs text-stone-400">Or inspect a benchmark destination:</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {[
                  { id: 'kaust', label: 'KAUST (Saudi, 0% Tax)' },
                  { id: 'cern', label: 'CERN (Geneva, 0% Tax)' },
                  { id: 'tu-darmstadt', label: 'TU Darmstadt (TU9)' },
                  { id: 'ccu-tw', label: 'CCU Chiayi (Taiwan)' },
                  { id: 'umn', label: 'Univ. of Minnesota' },
                  { id: 'isi-kolkata', label: 'ISI Kolkata (NIRF)' },
                  { id: 'mit', label: 'MIT (Cambridge)' }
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
        /* ================= ACTIVE CALCULATOR WORKSPACE ================= */
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT SIDEBAR: Calm, Structured Controls (4 cols) */}
          <aside className="lg:col-span-4 space-y-4">
            {/* Destination Card */}
            <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                  Destination
                </span>
                <button
                  onClick={handleResetSelection}
                  className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 hover:text-stone-900 transition"
                >
                  <RotateCcw className="w-3 h-3" /> Change / Clear
                </button>
              </div>

              {/* Compact Mode Switcher */}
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
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">Country</label>
                    <select
                      value={selectedCountryCode}
                      onChange={(e) => handleCountryChange(e.target.value)}
                      className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium text-stone-900 focus:outline-none focus:border-stone-900"
                    >
                      {COUNTRIES.map(c => (
                        <option key={c.code} value={c.code}>{c.name} ({c.currency})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">City ({selectedCountry.cities.length} hubs)</label>
                    <select
                      value={selectedCityId}
                      onChange={(e) => handleCityChange(e.target.value)}
                      className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium text-stone-900 focus:outline-none focus:border-stone-900"
                    >
                      {selectedCountry.cities.map(city => (
                        <option key={city.id} value={city.id}>{city.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-500 mb-1">
                      University in {selectedCity.name} ({universitiesInCity.length} mapped)
                    </label>
                    <select
                      value={selectedUniId}
                      onChange={(e) => {
                        const u = UNIVERSITIES.find(x => x.id === e.target.value);
                        if (u) handleSelectUniversity(u);
                        else setSelectedUniId('');
                      }}
                      className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium text-stone-900 focus:outline-none focus:border-stone-900"
                    >
                      <option value="">General City / Custom Institute ({selectedCity.name})</option>
                      {universitiesInCity.map(u => (
                        <option key={u.id} value={u.id}>{u.name}</option>
                      ))}
                    </select>
                  </div>
                  {!selectedUniId && (
                    <input
                      type="text"
                      value={customInstituteName}
                      onChange={(e) => setCustomInstituteName(e.target.value)}
                      placeholder="Optional custom university or lab name..."
                      className="w-full px-3 py-1.5 bg-stone-50 border border-stone-200 rounded-lg text-xs text-stone-900"
                    />
                  )}
                  {/* Also show quick list of all major universities in this country */}
                  <div className="pt-1">
                    <label className="block text-[11px] text-stone-400 mb-1">
                      All {universitiesInCountry.length} premier hubs in {selectedCountry.name}
                    </label>
                    <select
                      value={selectedUniId}
                      onChange={(e) => {
                        const u = UNIVERSITIES.find(x => x.id === e.target.value);
                        if (u) handleSelectUniversity(u);
                      }}
                      className="w-full px-3 py-1.5 bg-white border border-stone-200 rounded-lg text-xs text-stone-700"
                    >
                      <option value="">Jump directly to any {selectedCountry.name} university...</option>
                      {universitiesInCountry.map(u => (
                        <option key={u.id} value={u.id}>{u.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Stipend & Stay Inputs Card */}
            <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 block">
                Offer &amp; Citizenship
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
                    className="w-24 px-2.5 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono font-semibold text-stone-900 focus:outline-none"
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
                <label className="block text-xs font-medium text-stone-600 mb-1">Stipend Tax Classification</label>
                <select
                  value={stipendType}
                  onChange={(e) => setStipendType(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-800 focus:outline-none"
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
                        ? 'Zero rent & utilities deducted from stipend.'
                        : `Deducting ${selectedCity.name} student rent.`}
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Citizenship</label>
                  <select
                    value={citizenshipCode}
                    onChange={(e) => setCitizenshipCode(e.target.value)}
                    className="w-full px-2.5 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-900 focus:outline-none"
                  >
                    {VISA_DATA.citizenships.map(cit => (
                      <option key={cit.code} value={cit.code}>{cit.flag} {cit.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Duration: <span className="font-mono font-bold text-stone-900">{durationMonths} mo</span>
                  </label>
                  <div className="flex items-center gap-2 pt-1.5">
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
                      className="w-12 px-1.5 py-1 bg-stone-50 border border-stone-200 rounded-md text-xs font-mono text-center"
                    />
                  </div>
                </div>
              </div>
            </div>
          </aside>

          {/* RIGHT WORKSPACE: Calm Editorial Headline + 3 Organized Tabs (8 cols) */}
          <section className="lg:col-span-8 space-y-5">
            {/* Title & Unmistakable Pin Action Header */}
            <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-stone-500">
                      {selectedCity.name}, {selectedCountry.name}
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

                {/* Working Pin to Compare Button */}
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

              {/* 4 Clean Headline Metrics */}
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
                  <div className="text-[11px] text-stone-500">{durationMonths}-Mo Net Total</div>
                  <div className={`text-lg font-bold font-mono mt-1 ${result.totals.totalNetAfterEverythingUSD >= 0 ? 'text-stone-900' : 'text-rose-700'}`}>
                    {formatMoney(result.totals.totalNetAfterEverythingUSD)}
                  </div>
                  <div className="text-[11px] text-stone-500 mt-0.5">
                    Incl. {formatMoney(result.visaInfo.totalFeeUSD)} visa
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

            {/* Clean Segmented Tabs */}
            <div className="flex items-center gap-1.5 border-b border-stone-200 pb-0.5 overflow-x-auto">
              {[
                { id: 'ledger', label: 'Cashflow, Tax & PPP' },
                { id: 'living', label: 'Living Costs, SIM & Campus Transit' },
                { id: 'visa', label: `Visa & Passport (${formatMoney(result.visaInfo.totalFeeUSD)})` }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition whitespace-nowrap -mb-[3px] ${
                    activeTab === tab.id
                      ? 'border-stone-900 text-stone-900'
                      : 'border-transparent text-stone-500 hover:text-stone-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* TAB 1: CASHFLOW, TAX & PPP */}
            {activeTab === 'ledger' && (
              <div className="space-y-4">
                {/* Itemized Ledger Table */}
                <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-stone-900">Itemized Monthly &amp; Stay Ledger</h2>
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
                          <td className="py-2.5 text-right text-rose-700">
                            {result.monthlyTaxUSD === 0 ? '0' : `-${formatMoney(result.monthlyTaxUSD)}`}
                          </td>
                          <td className="py-2.5 text-right text-rose-700">
                            {result.totals.totalTaxUSD === 0 ? '0' : `-${formatMoney(result.totals.totalTaxUSD)}`}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2.5 font-sans text-stone-600">
                            Accommodation ({housingProvided ? 'Institute Provided' : housingType === 'studio' ? 'Private Studio' : 'Shared / Dorm'})
                          </td>
                          <td className="py-2.5 text-right text-stone-700">
                            {housingProvided ? '0' : `-${formatMoney(result.breakdown.rentUSD)}`}
                          </td>
                          <td className="py-2.5 text-right text-stone-700">
                            {housingProvided ? '0' : `-${formatMoney(result.totals.totalRentUSD)}`}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2.5 font-sans text-stone-600">Utilities (Electricity, Water, Heat, Wi-Fi)</td>
                          <td className="py-2.5 text-right text-stone-700">
                            {result.breakdown.utilitiesUSD === 0 ? '0' : `-${formatMoney(result.breakdown.utilitiesUSD)}`}
                          </td>
                          <td className="py-2.5 text-right text-stone-700">
                            {result.totals.totalUtilitiesUSD === 0 ? '0' : `-${formatMoney(result.totals.totalUtilitiesUSD)}`}
                          </td>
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
                          <td className="py-2.5 text-right text-stone-700">
                            {result.breakdown.transitUSD === 0 ? '0' : `-${formatMoney(result.breakdown.transitUSD)}`}
                          </td>
                          <td className="py-2.5 text-right text-stone-700">
                            {result.totals.totalTransitUSD === 0 ? '0' : `-${formatMoney(result.totals.totalTransitUSD)}`}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2.5 font-sans text-stone-600">Local Health Insurance</td>
                          <td className="py-2.5 text-right text-stone-700">
                            {result.breakdown.healthUSD === 0 ? '0' : `-${formatMoney(result.breakdown.healthUSD)}`}
                          </td>
                          <td className="py-2.5 text-right text-stone-700">
                            {result.totals.totalHealthUSD === 0 ? '0' : `-${formatMoney(result.totals.totalHealthUSD)}`}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2.5 font-sans text-stone-600">One-Time Visa &amp; Permit Fees</td>
                          <td className="py-2.5 text-right text-stone-400">—</td>
                          <td className="py-2.5 text-right text-rose-700">
                            {result.visaInfo.totalFeeUSD === 0 ? '0' : `-${formatMoney(result.visaInfo.totalFeeUSD)}`}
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

                {/* Tax Law & PPP Two-Column Explainer */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-700" /> Statutory Tax Rule
                      </h3>
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        result.monthlyTaxUSD === 0
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}>
                        {result.effectiveTaxRate === 0 ? '0% Tax' : `${result.effectiveTaxRate.toFixed(1)}% Eff.`}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-stone-900">{result.taxStatusBadge}</div>
                    <p className="text-xs text-stone-600 leading-relaxed">{result.taxExplanation}</p>
                    {result.treatyNote && (
                      <p className="text-xs text-stone-700 bg-stone-50 border border-stone-200 rounded-lg p-2.5">
                        <strong>Tax Treaty ({activeCitizen.name} → {selectedCountry.name}):</strong> {result.treatyNote}
                      </p>
                    )}
                  </div>

                  <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                      <Gauge className="w-4 h-4 text-stone-700" /> Purchasing Power Parity (PPP)
                    </h3>
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between py-1.5 border-b border-stone-100">
                        <span className="text-stone-500">Price Level vs {activeCitizen.name}</span>
                        <span className="font-mono font-bold text-stone-900">
                          {result.ppp.costMultiplierVsHome.toFixed(2)}× ({result.ppp.destPpp} vs {result.ppp.homePpp})
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-1.5 border-b border-stone-100">
                        <span className="text-stone-500">Local Purchasing Power (US=100)</span>
                        <span className="font-mono font-bold text-stone-900">
                          ${Math.round(result.ppp.stipendInPppIntlUSD).toLocaleString()} PPP-$
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-1.5">
                        <span className="text-stone-500">Monthly Savings in {activeCitizen.currency}</span>
                        <span className={`font-mono font-bold ${result.monthlyNetSavingsUSD >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {formatMoney(result.monthlyNetSavingsUSD, activeCitizen.currency)}/mo
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: LIVING COSTS, TELECOM & INSTITUTE TRANSIT */}
            {activeTab === 'living' && (
              <div className="space-y-4">
                {/* Institute Internal vs External Transit Card */}
                <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                      <Bus className="w-4 h-4 text-stone-700" />
                      Campus Mobility &amp; External Public Transport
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
                        {selectedUniversity?.transit?.internalShuttle || `City-level model for ${selectedCity.name}. Verify internal campus shuttle schedules with your host department.`}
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

                {/* Granular Living Controls: Fooding, Utilities, Telecom SIM, Health */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Fooding & Utilities */}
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
                        <span className="text-stone-700">
                          Utilities included in rent (~${selectedCity.utilitiesUSD}/mo)
                        </span>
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

                  {/* Country Default Best-Value Telecom Operator */}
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
                      <div className="text-[11px] text-stone-500">Alternative: {selectedCountry.telecom?.alt}</div>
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

            {/* TAB 3: VISA & PASSPORT IMPACT */}
            {activeTab === 'visa' && (
              <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-stone-500">
                      {activeCitizen.flag} {activeCitizen.name} Passport → {selectedCountry.name} ({durationMonths} months)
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
                      {formatMoney(result.visaInfo.totalFeeUSD)}
                    </div>
                    {displayCurrency !== 'USD' && (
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
                    <div className="text-stone-500">SEVIS / IHS / Biometrics</div>
                    <div className="text-lg font-bold font-mono text-stone-900 mt-1">
                      {formatMoney(result.visaInfo.extraFeeUSD)}
                    </div>
                    <div className="text-[11px] text-stone-500 truncate" title={result.visaInfo.extraFeeLabel}>
                      {result.visaInfo.extraFeeLabel}
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-700 leading-relaxed flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-stone-900 mb-0.5">{result.visaInfo.tierLabel || 'Visa Guidance'}</div>
                    <p>{result.visaInfo.notes}</p>
                  </div>
                </div>
              </div>
            )}
          </section>
        </main>
      )}

      {/* Unmistakable Floating Toast Feedback when Pinning / GPS Detecting */}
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

      {/* Clean Editorial Footer */}
      <footer className="border-t border-stone-200/80 bg-[#F8F7F4] py-4 px-4 sm:px-6 text-[11px] text-stone-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>
            StipendScope • {COUNTRIES.length} Major Research Economies • {UNIVERSITIES.length} Flagship Universities &amp; Labs • {CURRENCY_DATA.currencies.length} World Currencies
          </div>
          <div>
            2026 Tax, Visa, Telecom &amp; World Bank PPP Benchmarks • FX: {rateMeta.source} ({rateMeta.updatedAt})
          </div>
        </div>
      </footer>
    </div>
  );
}
