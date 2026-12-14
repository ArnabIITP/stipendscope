import React, { useState, useMemo, useEffect, useCallback, startTransition } from 'react';
import {
  ShieldCheck, Plane, Scale, RefreshCw, Plus, X, Wifi, Utensils, Bus,
  Gauge, HeartPulse, Check, RotateCcw, ArrowRight, ArrowLeft, Info,
  LocateFixed, ExternalLink, AlertCircle, Wallet, Coffee, FileText,
  Calendar, Undo2, Redo2, Compass, SlidersHorizontal, ArrowLeftRight
} from 'lucide-react';
import COUNTRIES from './data/countries.json';
import UNIVERSITIES from './data/universities.json';
import CURRENCY_DATA from './data/currencies.json';
import ORIGINS_DATA from './data/origins.json';
import POLICIES_DATA from './data/policies.json';
import Logo from './components/Logo';
import CartographicBg from './components/CartographicBg';
import CurrencyPicker from './components/CurrencyPicker';
import OriginPicker from './components/OriginPicker';
import DestinationExplorer from './components/DestinationExplorer';
import CompareView from './components/CompareView';
import { useHistoryState } from './hooks/useHistoryState';
import { calculateStipendModel, getUsdRate, getCurrencyMeta, getOriginByCode } from './utils/calculator';

const STORAGE_KEY = 'stipendscope_pinned_v5';

const INITIAL_PLANNER_STATE = {
  selectedCountryCode: '',
  selectedCityId: '',
  selectedUniId: '',
  customInstituteName: '',
  citizenshipCode: 'IN',
  stipendAmount: 1000,
  inputCurrency: 'USD',
  stipendType: 'auto',
  durationMonths: 6,
  housingProvided: false,
  housingType: 'shared',
  customRentUSD: '',
  utilitiesIncluded: false,
  foodStyle: 'balanced',
  transitMode: 'student_pass',
  includeHealthInsurance: true,
  customTelecomUSD: ''
};

function getBaselineForDestination(countryCode, cityId, uniId, citizenshipCode) {
  const uni = UNIVERSITIES.find(u => u.id === uniId) || null;
  const country = COUNTRIES.find(c => c.code === countryCode) || null;
  const defaultStipend = uni
    ? uni.defaultStipendMonthly
    : (countryCode === 'IN' ? 15000 : countryCode === 'JP' ? 130000 : countryCode === 'TW' ? 15000 : countryCode === 'KR' ? 1100000 : 1200);
  const defaultCurr = uni?.defaultCurrency || country?.currency || 'USD';
  const defaultHousing = Boolean(uni?.housingIncludedDefault);
  return {
    selectedCountryCode: countryCode,
    selectedCityId: cityId,
    selectedUniId: uniId,
    citizenshipCode,
    stipendAmount: defaultStipend,
    inputCurrency: defaultCurr,
    stipendType: 'auto',
    durationMonths: 6,
    housingProvided: defaultHousing,
    housingType: 'shared',
    customRentUSD: '',
    utilitiesIncluded: defaultHousing,
    foodStyle: 'balanced',
    transitMode: 'student_pass',
    includeHealthInsurance: true,
    customTelecomUSD: ''
  };
}

export default function App() {
  const [viewMode, setViewMode] = useState('planner'); // 'planner' | 'compare'
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'living' | 'visa' | 'sources'
  const [switchModalOpen, setSwitchModalOpen] = useState(false);

  // System-Engineered Undo / Redo / Rollback History State
  const {
    state: planner,
    setState: setPlanner,
    undo,
    redo,
    canUndo,
    canRedo,
    undoCount,
    redoCount
  } = useHistoryState(INITIAL_PLANNER_STATE);

  // Display Currency & Geo Detection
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
      const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('stipendscope_pinned_v4');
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
      // ignore storage quota errors
    }
  }, [pinnedOffers]);

  const showToast = useCallback((message, showCompareAction = false) => {
    setToast({ message, showCompareAction });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const updatePlanner = useCallback((patch, record = true) => {
    startTransition(() => {
      setPlanner(prev => ({ ...prev, ...patch }), { record });
    });
  }, [setPlanner]);

  const applyDetectedCountry = useCallback((countryCode, cityLabel) => {
    if (!countryCode) return;
    const cc = String(countryCode).trim().toUpperCase();
    const matchedOrigin = ORIGINS_DATA.origins.find(o => o.code === cc);
    if (matchedOrigin) {
      setPlanner(prev => ({ ...prev, citizenshipCode: matchedOrigin.code }), { record: false });
      if (matchedOrigin.currency) setDisplayCurrency(matchedOrigin.currency);
    } else if (CURRENCY_DATA.countryToCurrency[cc]) {
      setDisplayCurrency(CURRENCY_DATA.countryToCurrency[cc]);
    }
    setDetectedLabel(cityLabel ? `${cityLabel}, ${cc}` : cc);
  }, [setPlanner]);

  const fetchLiveRates = useCallback(async () => {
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
  }, []);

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
  }, [fetchLiveRates, applyDetectedCountry]);

  const handleDetectGPS = useCallback(() => {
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
              showToast(`GPS located ${data.city || origin.name} — currency set to ${origin.currency}`);
            } else {
              showToast('Could not resolve country from GPS coordinates.');
            }
          }
        } catch {
          showToast('Location lookup failed. Choose country or currency manually.');
        } finally {
          setDetectingGPS(false);
        }
      },
      () => {
        setDetectingGPS(false);
        showToast('GPS permission denied. Select any of 198 countries or 114 currencies manually.');
      },
      { timeout: 8000 }
    );
  }, [applyDetectedCountry, showToast]);

  // Close Switch Destination modal on Escape
  useEffect(() => {
    if (!switchModalOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setSwitchModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [switchModalOpen]);

  // Resolved Destination Entities
  const selectedCountry = useMemo(
    () => COUNTRIES.find(c => c.code === planner.selectedCountryCode) || null,
    [planner.selectedCountryCode]
  );
  const selectedCity = useMemo(
    () => selectedCountry?.cities.find(ct => ct.id === planner.selectedCityId) || null,
    [selectedCountry, planner.selectedCityId]
  );
  const selectedUniversity = useMemo(
    () => UNIVERSITIES.find(u => u.id === planner.selectedUniId) || null,
    [planner.selectedUniId]
  );

  const hasSelection = Boolean(selectedCountry && selectedCity);
  const activeOrigin = useMemo(() => getOriginByCode(planner.citizenshipCode), [planner.citizenshipCode]);

  // Detect if current workspace inputs diverge from official verified baseline (enables "Revert to Defaults" rollback!)
  const isModifiedFromBaseline = useMemo(() => {
    if (!hasSelection) return false;
    const base = getBaselineForDestination(
      planner.selectedCountryCode,
      planner.selectedCityId,
      planner.selectedUniId,
      planner.citizenshipCode
    );
    return (
      Number(planner.stipendAmount) !== Number(base.stipendAmount) ||
      planner.inputCurrency !== base.inputCurrency ||
      planner.stipendType !== base.stipendType ||
      Number(planner.durationMonths) !== Number(base.durationMonths) ||
      planner.housingProvided !== base.housingProvided ||
      planner.housingType !== base.housingType ||
      planner.customRentUSD !== '' ||
      planner.utilitiesIncluded !== base.utilitiesIncluded ||
      planner.foodStyle !== base.foodStyle ||
      planner.transitMode !== base.transitMode ||
      planner.includeHealthInsurance !== base.includeHealthInsurance ||
      planner.customTelecomUSD !== ''
    );
  }, [hasSelection, planner]);

  // Handlers
  const handleSelectUniversity = useCallback((uni) => {
    const base = getBaselineForDestination(uni.countryCode, uni.cityId, uni.id, planner.citizenshipCode);
    startTransition(() => {
      setPlanner(prev => ({
        ...prev,
        ...base,
        customInstituteName: '',
        durationMonths: prev.durationMonths || 6
      }));
      setSwitchModalOpen(false);
      setViewMode('planner');
    });
  }, [planner.citizenshipCode, setPlanner]);

  const handleSelectCityCustom = useCallback((countryCode, cityId, customName) => {
    const base = getBaselineForDestination(countryCode, cityId, '', planner.citizenshipCode);
    startTransition(() => {
      setPlanner(prev => ({
        ...prev,
        ...base,
        customInstituteName: customName || '',
        durationMonths: prev.durationMonths || 6
      }));
      setSwitchModalOpen(false);
      setViewMode('planner');
    });
  }, [planner.citizenshipCode, setPlanner]);

  const handleBackToAtlas = useCallback(() => {
    startTransition(() => {
      setPlanner(prev => ({
        ...prev,
        selectedCountryCode: '',
        selectedCityId: '',
        selectedUniId: '',
        customInstituteName: ''
      }));
      setActiveTab('overview');
    });
  }, [setPlanner]);

  const handleRevertToDefaults = useCallback(() => {
    if (!hasSelection) return;
    const base = getBaselineForDestination(
      planner.selectedCountryCode,
      planner.selectedCityId,
      planner.selectedUniId,
      planner.citizenshipCode
    );
    startTransition(() => {
      setPlanner(prev => ({
        ...prev,
        ...base,
        customInstituteName: prev.customInstituteName
      }));
    });
    showToast('Rolled back all overrides to verified official defaults.');
  }, [hasSelection, planner.selectedCountryCode, planner.selectedCityId, planner.selectedUniId, planner.citizenshipCode, setPlanner, showToast]);

  const handleCitizenshipChange = useCallback((code) => {
    updatePlanner({ citizenshipCode: code });
  }, [updatePlanner]);

  const handleDisplayCurrencyChange = useCallback((code) => {
    startTransition(() => setDisplayCurrency(code));
  }, []);

  const handleInputCurrencyChange = useCallback((code) => {
    updatePlanner({ inputCurrency: code });
  }, [updatePlanner]);

  // Run Financial, PPP, Daily & Visa Model
  const result = useMemo(() => {
    if (!hasSelection) return null;
    return calculateStipendModel({
      country: selectedCountry,
      city: selectedCity,
      university: selectedUniversity,
      citizenshipCode: planner.citizenshipCode,
      stipendMonthlyInput: Number(planner.stipendAmount) || 0,
      inputCurrency: planner.inputCurrency,
      stipendType: planner.stipendType,
      durationMonths: Number(planner.durationMonths) || 1,
      housingProvided: planner.housingProvided,
      housingType: planner.housingType,
      customRentMonthlyUSD: planner.customRentUSD,
      utilitiesIncluded: planner.utilitiesIncluded,
      foodStyle: planner.foodStyle,
      transitMode: planner.transitMode,
      includeHealthInsurance: planner.includeHealthInsurance,
      customTelecomUSD: planner.customTelecomUSD,
      liveRates
    });
  }, [hasSelection, selectedCountry, selectedCity, selectedUniversity, planner, liveRates]);

  const formatMoney = useCallback((amountUSD, targetCurr = displayCurrency) => {
    const rate = getUsdRate(targetCurr, selectedCountry, liveRates);
    const val = rate > 0 ? amountUSD / rate : amountUSD;
    const meta = getCurrencyMeta(targetCurr);
    const sign = val < 0 ? '-' : '';
    return `${sign}${meta.symbol}${Math.abs(Math.round(val)).toLocaleString('en-US')}`;
  }, [displayCurrency, selectedCountry, liveRates]);

  const activeTitle = selectedUniversity
    ? selectedUniversity.name
    : (planner.customInstituteName.trim()
        ? `${planner.customInstituteName.trim()} (${selectedCity?.name})`
        : `${selectedCity?.name}, ${selectedCountry?.name}`);

  const currentOfferKey = hasSelection
    ? `${planner.selectedUniId || planner.selectedCityId}|${planner.stipendAmount}|${planner.inputCurrency}|${planner.durationMonths}|${planner.housingProvided}|${planner.citizenshipCode}`
    : '';

  const isAlreadyPinned = useMemo(
    () => pinnedOffers.some(p => p.offerKey === currentOfferKey),
    [pinnedOffers, currentOfferKey]
  );

  const handleTogglePin = () => {
    if (!hasSelection || !result) return;
    if (isAlreadyPinned) {
      setPinnedOffers(prev => prev.filter(p => p.offerKey !== currentOfferKey));
      showToast('Removed from comparison deck.');
      return;
    }
    const shortTitle = selectedUniversity
      ? selectedUniversity.shortName
      : (planner.customInstituteName.trim() || selectedCity.name);

    const entry = {
      id: `${Date.now()}`,
      offerKey: currentOfferKey,
      uniId: planner.selectedUniId,
      countryCode: selectedCountry.code,
      cityId: selectedCity.id,
      customInstituteName: planner.customInstituteName,
      stipendAmount: Number(planner.stipendAmount) || 0,
      inputCurrency: planner.inputCurrency,
      title: shortTitle,
      countryName: selectedCountry.name,
      cityName: selectedCity.name,
      durationMonths: planner.durationMonths,
      housingProvided: planner.housingProvided,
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
    const base = getBaselineForDestination(offer.countryCode, offer.cityId, offer.uniId || '', planner.citizenshipCode);
    startTransition(() => {
      setPlanner(prev => ({
        ...prev,
        ...base,
        customInstituteName: offer.customInstituteName || '',
        stipendAmount: offer.stipendAmount,
        inputCurrency: offer.inputCurrency,
        durationMonths: offer.durationMonths,
        housingProvided: offer.housingProvided,
        utilitiesIncluded: offer.housingProvided
      }));
      setViewMode('planner');
    });
  };

  return (
    <div className="min-h-screen atlas-grid-bg text-[#14221D] flex flex-col relative">
      <CartographicBg />

      {/* Top Navigation with Bespoke Logo + Undo/Redo Rollback Controls */}
      <header className="sticky top-0 z-40 bg-[#F4F1EA]/90 backdrop-blur-md border-b border-[#DED8CA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2.5">
          {/* Brand Logo */}
          <button
            onClick={() => setViewMode('planner')}
            className="flex items-center gap-3 text-left group"
          >
            <Logo size={36} />
            <div>
              <div className="font-bold text-sm tracking-tight text-[#0F2922] flex items-center gap-2">
                <span>StipendScope</span>
                <span className="hidden lg:inline text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-[#E8E2D5] text-[#44504A]">
                  ATLAS v{POLICIES_DATA.version}
                </span>
              </div>
              <div className="text-[11px] text-[#6B726D] hidden sm:block">
                Global Research Relocation &amp; Stipend Atlas
              </div>
            </div>
          </button>

          {/* Center / Right Controls: Rollback (Undo / Redo) + Compare + Currency */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Proper Rollback Undo / Redo Cluster */}
            <div className="inline-flex items-center bg-white border border-[#DED8CA] rounded-xl p-0.5 shadow-[0_1px_2px_rgba(20,34,29,0.03)]">
              <button
                type="button"
                onClick={undo}
                disabled={!canUndo}
                title={canUndo ? `Undo last change (${undoCount} steps • Ctrl+Z)` : 'Nothing to undo'}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-[#14221D] hover:bg-[#FAF8F4] disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Undo</span>
                {canUndo && <span className="text-[10px] font-mono text-[#7A756A]">{undoCount}</span>}
              </button>
              <div className="w-px h-4 bg-[#E7E2D6]" />
              <button
                type="button"
                onClick={redo}
                disabled={!canRedo}
                title={canRedo ? `Redo (${redoCount} steps • Ctrl+Y)` : 'Nothing to redo'}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-[#14221D] hover:bg-[#FAF8F4] disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
              >
                <Redo2 className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Redo</span>
              </button>
            </div>

            {/* Compare Button */}
            <button
              onClick={() => setViewMode(v => (v === 'compare' ? 'planner' : 'compare'))}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                viewMode === 'compare'
                  ? 'bg-[#0F2922] text-[#F4F1EA] border-[#0F2922]'
                  : pinnedOffers.length > 0
                    ? 'bg-[#EDF5F0] text-[#14533C] border-[#B8D8C6] hover:bg-[#DFEDE5]'
                    : 'bg-white text-[#2D3833] border-[#DED8CA] hover:border-[#0F2922]'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Compare</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                viewMode === 'compare'
                  ? 'bg-white/20 text-white'
                  : pinnedOffers.length > 0
                    ? 'bg-[#14533C] text-white'
                    : 'bg-[#EFECE4] text-[#55605A]'
              }`}>
                {pinnedOffers.length}
              </span>
            </button>

            {/* Two-Pane World Currency Picker */}
            <CurrencyPicker
              value={displayCurrency}
              onChange={handleDisplayCurrencyChange}
              onDetectGPS={handleDetectGPS}
              detectingGPS={detectingGPS}
              detectedLabel={detectedLabel}
            />

            <button
              onClick={fetchLiveRates}
              title={`FX: ${rateMeta.source} (${rateMeta.updatedAt})`}
              className="p-2 rounded-xl bg-white border border-[#DED8CA] hover:border-[#0F2922] text-[#6B726D] hover:text-[#0F2922] transition-colors hidden sm:flex"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRates ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      {viewMode === 'compare' ? (
        <main className="flex-1 relative z-10">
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
        /* ================= CARTOGRAPHIC BOARDING-PASS LANDING STUDIO ================= */
        <main className="flex-1 relative z-10 flex flex-col items-center justify-center px-4 sm:px-6 py-10 sm:py-14">
          <div className="max-w-4xl w-full space-y-8">
            {/* Editorial Headline */}
            <div className="text-center space-y-3.5">
              <div className="inline-flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-[#14533C] bg-white/90 border border-[#DED8CA] px-3.5 py-1 rounded-full shadow-[0_1px_2px_rgba(20,34,29,0.04)]">
                <Compass className="w-3.5 h-3.5 text-[#B4532A]" />
                <span>{ORIGINS_DATA.origins.length} Origin Passports</span>
                <span className="text-[#CFC7B8]">•</span>
                <span>{UNIVERSITIES.length} Flagship Universities</span>
                <span className="text-[#CFC7B8]">•</span>
                <span>{COUNTRIES.length} Research Economies</span>
              </div>
              <h1 className="text-4xl sm:text-5xl md:text-[54px] font-serif-display text-[#0F2922] tracking-tight leading-[1.05]">
                Your research stipend, decoded before departure.
              </h1>
              <p className="text-sm sm:text-base text-[#525E58] max-w-2xl mx-auto leading-relaxed">
                Real after-tax stipends, day-1 relocation cash, daily pocket budgets, country-best mobile SIMs, campus shuttle rules, duration-aware visas, and clickable official sources.
              </p>
            </div>

            {/* Tactile Boarding-Pass Journey Builder Card */}
            <div className="bg-white/95 backdrop-blur-xs border border-[#DED8CA] rounded-3xl shadow-[0_12px_40px_rgba(15,41,34,0.06)] overflow-hidden">
              {/* Top Ticket Strip: FROM (198 Origins) + STAY DURATION */}
              <div className="p-5 sm:p-6 bg-[#FAF8F4] grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                <div className="sm:col-span-7">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-[#6B726D] mb-1.5">
                    01 · Departure Passport (198 Countries — Grouped by Region)
                  </label>
                  <OriginPicker value={planner.citizenshipCode} onChange={handleCitizenshipChange} />
                </div>

                <div className="sm:col-span-5">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-[#6B726D]">
                      02 · Stay Duration
                    </label>
                    <span className="font-mono text-xs font-bold text-[#0F2922]">
                      {planner.durationMonths} {planner.durationMonths === 1 ? 'month' : 'months'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 h-[42px] px-3.5 bg-white border border-[#DED8CA] rounded-xl">
                    <Calendar className="w-4 h-4 text-[#B4532A] shrink-0" />
                    <input
                      type="range"
                      min="1"
                      max="24"
                      value={planner.durationMonths}
                      onChange={(e) => updatePlanner({ durationMonths: Number(e.target.value) })}
                      className="w-full accent-[#0F2922] cursor-pointer"
                    />
                    <div className="flex gap-1 shrink-0">
                      {[3, 6, 12].map(m => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => updatePlanner({ durationMonths: m })}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-colors ${
                            planner.durationMonths === m
                              ? 'bg-[#0F2922] text-white'
                              : 'bg-[#EFECE4] text-[#55605A] hover:bg-[#E2DCCE]'
                          }`}
                        >
                          {m}m
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Perforated Boarding Pass Divider */}
              <div className="relative h-5 bg-white flex items-center">
                <div className="w-3 h-5 rounded-r-full bg-[#F4F1EA] border-y border-r border-[#DED8CA] -ml-px" />
                <div className="flex-1 h-px ticket-divider mx-2" />
                <span className="text-[10px] font-mono uppercase tracking-widest text-[#8A8478] px-2 flex items-center gap-1.5">
                  <Plane className="w-3 h-3 text-[#B4532A]" /> Destination Corridor
                </span>
                <div className="flex-1 h-px ticket-divider mx-2" />
                <div className="w-3 h-5 rounded-l-full bg-[#F4F1EA] border-y border-l border-[#DED8CA] -mr-px" />
              </div>

              {/* Bottom Ticket Body: Destination Explorer (Quick Search OR 3-Column Atlas) */}
              <div className="p-5 sm:p-6 pt-3 space-y-4">
                <DestinationExplorer
                  onSelectUniversity={handleSelectUniversity}
                  onSelectCityCustom={handleSelectCityCustom}
                />

                {/* Footer Detection Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EFECE4] text-xs text-[#6B726D]">
                  <span className="flex items-center gap-1.5">
                    <LocateFixed className="w-3.5 h-3.5 text-[#14533C]" />
                    {detectedLabel
                      ? `Detected ${detectedLabel} • Viewing in ${displayCurrency}`
                      : `Viewing in ${displayCurrency}`}
                  </span>
                  <button
                    type="button"
                    onClick={handleDetectGPS}
                    className="text-[#0F2922] font-semibold underline underline-offset-2 hover:text-[#14533C]"
                  >
                    {detectingGPS ? 'Locating via GPS...' : 'Detect via Browser GPS'}
                  </button>
                </div>
              </div>
            </div>

            {/* Clean Deep-Policy Quick Starters */}
            <div className="text-center space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[#7A756A]">
                Verified Deep-Policy Benchmarks
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {[
                  { id: 'mit', label: 'MIT · Cambridge' },
                  { id: 'nus', label: 'NUS · Singapore (TEP vs STP)' },
                  { id: 'cern', label: 'CERN · Geneva (0% Tax)' },
                  { id: 'kaust', label: 'KAUST · VSRP (0% Tax)' },
                  { id: 'tu-darmstadt', label: 'TU Darmstadt · TU9' },
                  { id: 'ccu-tw', label: 'CCU · Chiayi (TEEP)' },
                  { id: 'isi-kolkata', label: 'ISI Kolkata · NIRF' }
                ].map(item => (
                  <button
                    key={item.id}
                    onClick={() => {
                      const u = UNIVERSITIES.find(x => x.id === item.id);
                      if (u) handleSelectUniversity(u);
                    }}
                    className="text-xs font-medium px-3.5 py-1.5 rounded-full bg-white/90 border border-[#DED8CA] hover:border-[#0F2922] hover:bg-white text-[#14221D] transition-colors shadow-[0_1px_2px_rgba(20,34,29,0.03)]"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </main>
      ) : (
        /* ================= ACTIVE WORKSPACE DOSSIER ================= */
        <main className="flex-1 relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
          {/* Workspace Rollback & Corridor Command Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleBackToAtlas}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#DED8CA] hover:border-[#0F2922] text-xs font-semibold text-[#14221D] transition-colors shadow-[0_1px_2px_rgba(20,34,29,0.03)]"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Atlas
              </button>

              <button
                type="button"
                onClick={() => setSwitchModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#DED8CA] hover:border-[#0F2922] text-xs font-semibold text-[#14533C] transition-colors shadow-[0_1px_2px_rgba(20,34,29,0.03)]"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" /> Switch Destination
              </button>
            </div>

            {/* Dedicated Rollback to Official Defaults Button */}
            <div className="flex items-center gap-2">
              {isModifiedFromBaseline && (
                <button
                  type="button"
                  onClick={handleRevertToDefaults}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FDF6EA] hover:bg-[#F8EAD2] border border-[#EBD2A7] text-xs font-semibold text-[#9A5B13] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Revert Overrides to Official Defaults
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT CONTROLS RAIL (4 cols) */}
            <aside className="lg:col-span-4 space-y-4">
              {/* Route & Offer Controls Card */}
              <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#7A756A] flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#B4532A]" />
                    Corridor &amp; Stipend Parameters
                  </span>
                </div>

                {/* FROM Passport (Two-Pane Modal Picker) */}
                <div>
                  <label className="block text-[11px] font-semibold text-[#5A655F] mb-1">
                    Departure Passport (198 Countries)
                  </label>
                  <OriginPicker value={planner.citizenshipCode} onChange={handleCitizenshipChange} compact />
                </div>

                {/* Gross Stipend + Two-Pane Currency Picker (No 114-item <select>!) */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-[#5A655F]">Monthly Gross Stipend</label>
                    {selectedUniversity && Number(planner.stipendAmount) !== selectedUniversity.defaultStipendMonthly && (
                      <button
                        type="button"
                        onClick={() => updatePlanner({
                          stipendAmount: selectedUniversity.defaultStipendMonthly,
                          inputCurrency: selectedUniversity.defaultCurrency
                        })}
                        className="text-[11px] font-semibold text-[#B4532A] hover:underline"
                      >
                        Reset ({selectedUniversity.defaultCurrency} {selectedUniversity.defaultStipendMonthly.toLocaleString()})
                      </button>
                    )}
                  </div>
                  <div className="flex gap-2 items-stretch">
                    <CurrencyPicker
                      value={planner.inputCurrency}
                      onChange={handleInputCurrencyChange}
                      onDetectGPS={handleDetectGPS}
                      detectingGPS={detectingGPS}
                      detectedLabel={detectedLabel}
                      compactTrigger
                      title="Select Stipend Offer Currency"
                    />
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={planner.stipendAmount}
                      onChange={(e) => updatePlanner({ stipendAmount: e.target.value })}
                      className="flex-1 min-w-0 px-3 py-2 bg-[#FAF8F4] border border-[#DED8CA] focus:bg-white focus:border-[#0F2922] rounded-xl text-sm font-mono font-bold text-[#14221D] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Duration Slider + Quick Pills */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-[#5A655F]">Stay Duration</label>
                    <span className="font-mono text-xs font-bold text-[#0F2922]">
                      {planner.durationMonths} {planner.durationMonths === 1 ? 'month' : 'months'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min="1"
                      max="24"
                      value={planner.durationMonths}
                      onChange={(e) => updatePlanner({ durationMonths: Number(e.target.value) })}
                      className="w-full accent-[#0F2922] cursor-pointer"
                    />
                    <input
                      type="number"
                      min="1"
                      max="36"
                      value={planner.durationMonths}
                      onChange={(e) => updatePlanner({ durationMonths: Math.max(1, Number(e.target.value)) })}
                      className="w-14 px-2 py-1 bg-[#FAF8F4] border border-[#DED8CA] rounded-lg text-xs font-mono text-center font-bold"
                    />
                  </div>
                  <div className="flex gap-1.5 mt-2">
                    {[2, 3, 6, 9, 12].map(m => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => updatePlanner({ durationMonths: m })}
                        className={`flex-1 py-1 text-[11px] font-mono font-semibold rounded-lg border transition-colors ${
                          planner.durationMonths === m
                            ? 'bg-[#0F2922] text-[#F4F1EA] border-[#0F2922]'
                            : 'bg-[#FAF8F4] text-[#55605A] border-[#DED8CA] hover:border-[#0F2922]'
                        }`}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>

                {/* Legal Stipend Classification (Segmented Pills — No Dropdown!) */}
                <div>
                  <label className="block text-[11px] font-semibold text-[#5A655F] mb-1.5">
                    Stipend Legal Classification
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: 'auto', label: 'Auto-Detect' },
                      { id: 'scholarship', label: 'Scholarship / Grant' },
                      { id: 'employment', label: 'Salaried Contract' },
                      { id: 'international_org', label: 'Int\'l Org (CERN)' }
                    ].map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updatePlanner({ stipendType: opt.id })}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border text-center transition-colors ${
                          planner.stipendType === opt.id
                            ? 'bg-[#0F2922] text-[#F4F1EA] border-[#0F2922]'
                            : 'bg-[#FAF8F4] text-[#55605A] border-[#DED8CA] hover:border-[#0F2922]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Accommodation Block */}
                <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E4DFD3] space-y-2.5">
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={planner.housingProvided}
                      onChange={(e) => updatePlanner({
                        housingProvided: e.target.checked,
                        utilitiesIncluded: e.target.checked ? true : planner.utilitiesIncluded
                      })}
                      className="mt-0.5 w-4 h-4 rounded accent-[#0F2922]"
                    />
                    <div>
                      <span className="text-xs font-bold text-[#14221D] block">
                        Accommodation Provided by Institute
                      </span>
                      <span className="text-[11px] text-[#6B726D]">
                        {planner.housingProvided
                          ? 'Zero rent, utilities & security deposit deducted.'
                          : `Deducting ${selectedCity.name} student rent.`}
                      </span>
                    </div>
                  </label>

                  {!planner.housingProvided && (
                    <div className="pt-2.5 border-t border-[#E4DFD3] space-y-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => updatePlanner({ housingType: 'shared', customRentUSD: '' })}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                            planner.housingType === 'shared'
                              ? 'bg-[#0F2922] text-[#F4F1EA] border-[#0F2922]'
                              : 'bg-white text-[#55605A] border-[#DED8CA]'
                          }`}
                        >
                          Shared (${selectedCity.rentSharedUSD})
                        </button>
                        <button
                          type="button"
                          onClick={() => updatePlanner({ housingType: 'studio', customRentUSD: '' })}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                            planner.housingType === 'studio'
                              ? 'bg-[#0F2922] text-[#F4F1EA] border-[#0F2922]'
                              : 'bg-white text-[#55605A] border-[#DED8CA]'
                          }`}
                        >
                          Studio (${selectedCity.rentStudioUSD})
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          placeholder={`Custom rent USD ($${result.breakdown.defaultRentUSD})`}
                          value={planner.customRentUSD}
                          onChange={(e) => updatePlanner({ customRentUSD: e.target.value })}
                          className="flex-1 px-2.5 py-1.5 bg-white border border-[#DED8CA] rounded-lg text-[11px] font-mono text-[#14221D]"
                        />
                        {planner.customRentUSD !== '' && (
                          <button
                            type="button"
                            onClick={() => updatePlanner({ customRentUSD: '' })}
                            className="text-[11px] font-semibold text-[#B4532A] hover:underline shrink-0"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </aside>

            {/* RIGHT DOSSIER & ANALYTICS CANVAS (8 cols) */}
            <section className="lg:col-span-8 space-y-5">
              {/* Boarding-Pass Dossier Header Card */}
              <div className="bg-white/95 border border-[#DED8CA] rounded-2xl shadow-xs overflow-hidden">
                {/* Corridor Route Ribbon */}
                <div className="px-5 py-3 bg-[#0F2922] text-[#F4F1EA] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 text-xs font-mono">
                    <span className="px-2 py-0.5 rounded bg-white/15 font-bold">{activeOrigin.code}</span>
                    <span className="font-sans text-[#D5E2DC] hidden sm:inline">{activeOrigin.name}</span>
                    <span className="text-[#E07A47] flex items-center gap-1">
                      ─── <Plane className="w-3.5 h-3.5" /> ───
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#E07A47] text-white font-bold">{selectedCountry.code}</span>
                    <span className="font-sans font-semibold">{selectedCity.name}</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleTogglePin}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      isAlreadyPinned
                        ? 'bg-[#217052] text-white hover:bg-[#195A41]'
                        : 'bg-[#F4F1EA] text-[#0F2922] hover:bg-white'
                    }`}
                  >
                    {isAlreadyPinned ? (
                      <><Check className="w-3.5 h-3.5" /> Pinned</>
                    ) : (
                      <><Plus className="w-3.5 h-3.5" /> Pin to Compare</>
                    )}
                  </button>
                </div>

                {/* Title & 4 Headline KPIs */}
                <div className="p-5 space-y-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedUniversity?.nationalBadge && (
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-[#EDF5F0] text-[#14533C] border border-[#C6E0D1]">
                          {selectedUniversity.nationalBadge}
                        </span>
                      )}
                      {selectedUniversity?.qsRank > 0 && selectedUniversity.qsRank <= 1000 && (
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[#FAF8F4] text-[#55605A] border border-[#E4DFD3]">
                          QS #{selectedUniversity.qsRank}
                        </span>
                      )}
                      <span className="text-[11px] font-mono text-[#7A756A]">
                        {planner.durationMonths} mo stay • {selectedCountry.currency}
                      </span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-serif-display text-[#0F2922] tracking-tight">
                      {activeTitle}
                    </h1>
                    {selectedUniversity?.programNote && (
                      <p className="text-xs text-[#5A655F]">{selectedUniversity.programNote}</p>
                    )}
                  </div>

                  {/* 4 Key Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#EFECE4]">
                    <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                      <div className="text-[11px] text-[#6B726D]">After-Tax / Month</div>
                      <div className="text-lg font-bold font-mono text-[#14221D] mt-1">
                        {formatMoney(result.netAfterTaxMonthlyUSD)}
                      </div>
                      <div className="text-[11px] text-[#6B726D] mt-0.5">
                        Tax: <span className="text-[#9F2B2B] font-mono font-semibold">{result.effectiveTaxRate.toFixed(1)}%</span>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                      <div className="text-[11px] text-[#6B726D]">Monthly Surplus</div>
                      <div className={`text-lg font-bold font-mono mt-1 ${result.monthlyNetSavingsUSD >= 0 ? 'text-[#14533C]' : 'text-[#9F2B2B]'}`}>
                        {formatMoney(result.monthlyNetSavingsUSD)}
                      </div>
                      <div className="text-[11px] text-[#6B726D] mt-0.5">
                        Costs: {formatMoney(result.breakdown.totalMonthlyLivingExpensesUSD)}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                      <div className="text-[11px] text-[#6B726D]">Day-1 Cash Needed</div>
                      <div className="text-lg font-bold font-mono text-[#14221D] mt-1">
                        {formatMoney(result.upfront.totalDay1CashUSD)}
                      </div>
                      <div className="text-[11px] text-[#6B726D] mt-0.5">
                        Flight + Visa + Deposit
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                      <div className="text-[11px] text-[#6B726D]">PPP Affordability</div>
                      <div className={`text-lg font-bold font-mono mt-1 ${
                        result.ppp.stipendAdequacyRatio >= 1.25
                          ? 'text-[#14533C]'
                          : result.ppp.stipendAdequacyRatio >= 0.95
                            ? 'text-[#9A5B13]'
                            : 'text-[#9F2B2B]'
                      }`}>
                        {result.ppp.stipendAdequacyRatio.toFixed(2)}×
                      </div>
                      <div className="text-[11px] text-[#6B726D] mt-0.5">
                        {result.ppp.stipendAdequacyRatio >= 1.25 ? 'Comfortable' : result.ppp.stipendAdequacyRatio >= 0.95 ? 'Tight / Break-even' : 'Underfunded'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Clean Tab Navigation */}
              <div className="flex items-center gap-1 border-b border-[#DED8CA] overflow-x-auto">
                {[
                  { id: 'overview', label: 'Overview & Daily Budget' },
                  { id: 'living', label: 'Living, SIM & Transit' },
                  { id: 'visa', label: `Visa, Duration & Tax (${formatMoney(result.upfront.visaUSD)})` },
                  { id: 'sources', label: `Official Sources (${result.sources.length})` }
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap -mb-[1px] ${
                      activeTab === tab.id
                        ? 'border-[#0F2922] text-[#0F2922]'
                        : 'border-transparent text-[#6B726D] hover:text-[#14221D]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* TAB 1: OVERVIEW, DAY-1 CASH & DAILY BUDGET */}
              {activeTab === 'overview' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Upfront Cash Before Payday */}
                    <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-[#6B726D] flex items-center gap-1.5">
                          <Wallet className="w-4 h-4 text-[#B4532A]" />
                          Upfront Cash Before Payday
                        </h2>
                        <span className="text-xs font-mono font-bold text-[#0F2922]">
                          {formatMoney(result.upfront.totalDay1CashUSD)}
                        </span>
                      </div>
                      <div className="space-y-2 text-xs font-mono">
                        <div className="flex justify-between py-1 border-b border-[#F3F0E8]">
                          <span className="font-sans text-[#55605A]">Round-Trip Flight ({activeOrigin.code} ↔ {selectedCountry.code})</span>
                          <span className={result.upfront.flightsCoveredByUni ? 'text-[#14533C] font-semibold' : 'text-[#14221D]'}>
                            {result.upfront.flightsCoveredByUni ? 'Covered (0)' : formatMoney(result.upfront.flightUSD)}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-[#F3F0E8]">
                          <span className="font-sans text-[#55605A]">Visa, SEVIS/IHS &amp; Medical</span>
                          <span className={result.upfront.visaCoveredByUni ? 'text-[#14533C] font-semibold' : 'text-[#14221D]'}>
                            {result.upfront.visaCoveredByUni ? 'Covered (0)' : formatMoney(result.upfront.visaUSD)}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-[#F3F0E8]">
                          <span className="font-sans text-[#55605A]">Housing Deposit ({result.upfront.depositMonths}× rent)</span>
                          <span className="text-[#14221D]">{result.upfront.depositUSD === 0 ? '0' : formatMoney(result.upfront.depositUSD)}</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="font-sans text-[#55605A]">Month-1 Buffer (~{result.upfront.firstPaydayLagDays}d lag)</span>
                          <span className="text-[#14221D]">{formatMoney(result.upfront.firstMonthBufferUSD)}</span>
                        </div>
                      </div>
                      <p className="text-[11px] text-[#6B726D] leading-relaxed pt-1 border-t border-[#F3F0E8]">
                        {result.upfront.depositNote}
                      </p>
                    </div>

                    {/* Daily Pocket Expenses */}
                    <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-[#6B726D] flex items-center gap-1.5">
                          <Coffee className="w-4 h-4 text-[#14533C]" />
                          Daily Out-of-Pocket Budget
                        </h2>
                        <span className="text-xs font-mono font-bold text-[#0F2922]">
                          {formatMoney(result.daily.totalDailyPocketUSD)}/day
                        </span>
                      </div>
                      <div className="space-y-2 text-xs font-mono">
                        <div className="flex justify-between py-1 border-b border-[#F3F0E8]">
                          <span className="font-sans text-[#55605A]">Breakfast &amp; Coffee</span>
                          <span className="text-[#14221D]">{formatMoney(result.daily.breakfastUSD)}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-[#F3F0E8]">
                          <span className="font-sans text-[#55605A]">Campus Canteen / Lunch</span>
                          <span className="text-[#14221D]">{formatMoney(result.daily.lunchUSD)}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-[#F3F0E8]">
                          <span className="font-sans text-[#55605A]">Dinner &amp; Groceries Share</span>
                          <span className="text-[#14221D]">{formatMoney(result.daily.dinnerUSD)}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-[#F3F0E8]">
                          <span className="font-sans text-[#55605A]">Local Commute / Day</span>
                          <span className="text-[#14221D]">{formatMoney(result.daily.commuteUSD)}</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="font-sans text-[#55605A]">SIM, Laundry &amp; Essentials / Day</span>
                          <span className="text-[#14221D]">{formatMoney(result.daily.miscUSD)}</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#6B726D] pt-1 border-t border-[#F3F0E8]">
                        <span>Weekly Groceries: <strong className="font-mono text-[#14221D]">{formatMoney(result.daily.weeklyGroceriesUSD)}/wk</strong></span>
                        <span>Local: <strong className="font-mono text-[#14221D]">{formatMoney(result.daily.totalDailyPocketUSD, selectedCountry.currency)}/day</strong></span>
                      </div>
                    </div>
                  </div>

                  {/* Full Itemized Cashflow Ledger */}
                  <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-[#0F2922]">Itemized Monthly &amp; {planner.durationMonths}-Month Ledger</h2>
                      <span className="text-xs font-mono text-[#6B726D]">
                        Local gross: {selectedCountry.symbol}{Math.round(result.grossMonthlyLocal).toLocaleString()}/mo
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#E4DFD3] text-[#7A756A]">
                            <th className="py-2 font-semibold">Component</th>
                            <th className="py-2 font-semibold text-right">Monthly ({displayCurrency})</th>
                            <th className="py-2 font-semibold text-right">{planner.durationMonths}-Mo Total ({displayCurrency})</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F3F0E8] font-mono">
                          <tr>
                            <td className="py-2.5 font-sans font-semibold text-[#14221D]">Gross Stipend</td>
                            <td className="py-2.5 text-right text-[#14221D]">{formatMoney(result.grossMonthlyUSD)}</td>
                            <td className="py-2.5 text-right text-[#14221D]">{formatMoney(result.totals.totalGrossUSD)}</td>
                          </tr>
                          <tr>
                            <td className="py-2.5 font-sans text-[#55605A]">Income / Withholding Tax ({result.effectiveTaxRate.toFixed(1)}%)</td>
                            <td className="py-2.5 text-right text-[#9F2B2B]">{result.monthlyTaxUSD === 0 ? '0' : `-${formatMoney(result.monthlyTaxUSD)}`}</td>
                            <td className="py-2.5 text-right text-[#9F2B2B]">{result.totals.totalTaxUSD === 0 ? '0' : `-${formatMoney(result.totals.totalTaxUSD)}`}</td>
                          </tr>
                          <tr>
                            <td className="py-2.5 font-sans text-[#55605A]">Accommodation ({planner.housingProvided ? 'Institute Provided' : planner.housingType === 'studio' ? 'Private Studio' : 'Shared / Dorm'})</td>
                            <td className="py-2.5 text-right text-[#44504A]">{planner.housingProvided ? '0' : `-${formatMoney(result.breakdown.rentUSD)}`}</td>
                            <td className="py-2.5 text-right text-[#44504A]">{planner.housingProvided ? '0' : `-${formatMoney(result.totals.totalRentUSD)}`}</td>
                          </tr>
                          <tr>
                            <td className="py-2.5 font-sans text-[#55605A]">Utilities (Electricity, Water, Heat, Wi-Fi)</td>
                            <td className="py-2.5 text-right text-[#44504A]">{result.breakdown.utilitiesUSD === 0 ? '0' : `-${formatMoney(result.breakdown.utilitiesUSD)}`}</td>
                            <td className="py-2.5 text-right text-[#44504A]">{result.totals.totalUtilitiesUSD === 0 ? '0' : `-${formatMoney(result.totals.totalUtilitiesUSD)}`}</td>
                          </tr>
                          <tr>
                            <td className="py-2.5 font-sans text-[#55605A]">Fooding ({planner.foodStyle === 'frugal' ? 'Self-Cook' : planner.foodStyle === 'dining' ? 'Dining Out' : 'Canteen + Cook'})</td>
                            <td className="py-2.5 text-right text-[#44504A]">-{formatMoney(result.breakdown.foodUSD)}</td>
                            <td className="py-2.5 text-right text-[#44504A]">-{formatMoney(result.totals.totalFoodUSD)}</td>
                          </tr>
                          <tr>
                            <td className="py-2.5 font-sans text-[#55605A]">Mobile SIM ({selectedCountry.telecom?.operator})</td>
                            <td className="py-2.5 text-right text-[#44504A]">-{formatMoney(result.breakdown.telecomUSD)}</td>
                            <td className="py-2.5 text-right text-[#44504A]">-{formatMoney(result.totals.totalTelecomUSD)}</td>
                          </tr>
                          <tr>
                            <td className="py-2.5 font-sans text-[#55605A]">External Public Transport</td>
                            <td className="py-2.5 text-right text-[#44504A]">{result.breakdown.transitUSD === 0 ? '0' : `-${formatMoney(result.breakdown.transitUSD)}`}</td>
                            <td className="py-2.5 text-right text-[#44504A]">{result.totals.totalTransitUSD === 0 ? '0' : `-${formatMoney(result.totals.totalTransitUSD)}`}</td>
                          </tr>
                          <tr>
                            <td className="py-2.5 font-sans text-[#55605A]">Local Health Insurance</td>
                            <td className="py-2.5 text-right text-[#44504A]">{result.breakdown.healthUSD === 0 ? '0' : `-${formatMoney(result.breakdown.healthUSD)}`}</td>
                            <td className="py-2.5 text-right text-[#44504A]">{result.totals.totalHealthUSD === 0 ? '0' : `-${formatMoney(result.totals.totalHealthUSD)}`}</td>
                          </tr>
                          {result.breakdown.monthlyMiscAndFeesUSD > 0 && (
                            <tr>
                              <td className="py-2.5 font-sans text-[#55605A]">Mandatory Local / University Fees (GEZ / SERAFE / MSF)</td>
                              <td className="py-2.5 text-right text-[#44504A]">-{formatMoney(result.breakdown.monthlyMiscAndFeesUSD)}</td>
                              <td className="py-2.5 text-right text-[#44504A]">-{formatMoney(result.totals.totalMiscFeesUSD)}</td>
                            </tr>
                          )}
                          <tr>
                            <td className="py-2.5 font-sans text-[#55605A]">One-Time Visa &amp; Permit Fees</td>
                            <td className="py-2.5 text-right text-[#8A8478]">—</td>
                            <td className="py-2.5 text-right text-[#9F2B2B]">
                              {result.upfront.visaUSD === 0 ? '0 (Exempt / Covered)' : `-${formatMoney(result.upfront.visaUSD)}`}
                            </td>
                          </tr>
                          <tr className="bg-[#FAF8F4] font-bold">
                            <td className="py-3 px-2 font-sans text-[#0F2922] rounded-l-lg">Net Surplus / Deficit</td>
                            <td className={`py-3 text-right ${result.monthlyNetSavingsUSD >= 0 ? 'text-[#14533C]' : 'text-[#9F2B2B]'}`}>
                              {formatMoney(result.monthlyNetSavingsUSD)}/mo
                            </td>
                            <td className={`py-3 px-2 text-right rounded-r-lg ${result.totals.totalNetAfterEverythingUSD >= 0 ? 'text-[#14533C]' : 'text-[#9F2B2B]'}`}>
                              {formatMoney(result.totals.totalNetAfterEverythingUSD)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* PPP Reality Strip */}
                  <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#6B726D] flex items-center gap-1.5">
                        <Gauge className="w-4 h-4 text-[#14533C]" />
                        Purchasing Power Parity (World Bank ICP, US = 100)
                      </h3>
                      <span className="text-xs font-mono text-[#6B726D]">
                        {selectedCountry.name} ({result.ppp.destPpp}) vs {activeOrigin.name} ({result.ppp.homePpp})
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                        <div className="text-[#6B726D]">Price Level vs {activeOrigin.name}</div>
                        <div className="text-base font-bold font-mono text-[#0F2922] mt-0.5">{result.ppp.costMultiplierVsHome.toFixed(2)}×</div>
                      </div>
                      <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                        <div className="text-[#6B726D]">Local Purchasing Power</div>
                        <div className="text-base font-bold font-mono text-[#0F2922] mt-0.5">${Math.round(result.ppp.stipendInPppIntlUSD).toLocaleString()} PPP-$</div>
                      </div>
                      <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                        <div className="text-[#6B726D]">Monthly Savings in {activeOrigin.currency}</div>
                        <div className={`text-base font-bold font-mono mt-0.5 ${result.monthlyNetSavingsUSD >= 0 ? 'text-[#14533C]' : 'text-[#9F2B2B]'}`}>
                          {formatMoney(result.monthlyNetSavingsUSD, activeOrigin.currency)}/mo
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: LIVING, SIM & TRANSIT */}
              {activeTab === 'living' && (
                <div className="space-y-4">
                  <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-3">
                    <h2 className="text-sm font-bold text-[#0F2922] flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-[#B4532A]" />
                      Hidden Costs &amp; {selectedUniversity ? selectedUniversity.shortName : selectedCountry.name} Insider Notes
                    </h2>
                    <p className="text-xs text-[#44504A] leading-relaxed bg-[#FAF8F4] p-3.5 rounded-xl border border-[#E7E2D6]">
                      <strong>Country Note ({selectedCountry.name}):</strong> {result.policyMeta.hiddenFeeSummary}
                    </p>
                    {result.policyMeta.insiderAlerts.length > 0 && (
                      <ul className="space-y-2 text-xs text-[#2D3833]">
                        {result.policyMeta.insiderAlerts.map((alert, i) => (
                          <li key={i} className="flex items-start gap-2.5 leading-relaxed">
                            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#B4532A] shrink-0" />
                            <span>{alert}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Institute Transport */}
                  <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-[#0F2922] flex items-center gap-2">
                        <Bus className="w-4 h-4 text-[#14533C]" />
                        Institute Transport — Internal vs. External
                      </h2>
                      <div className="inline-flex p-0.5 bg-[#EFECE4] rounded-lg border border-[#E2DCCE]">
                        {[
                          { id: 'student_pass', label: `Student ($${result.breakdown.studentTransitUSD})` },
                          { id: 'standard', label: `Standard ($${result.breakdown.standardTransitUSD})` },
                          { id: 'campus_only', label: 'Campus/Bike ($0)' }
                        ].map(opt => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updatePlanner({ transitMode: opt.id })}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                              planner.transitMode === opt.id ? 'bg-white text-[#0F2922] shadow-xs' : 'text-[#5A655F]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6] space-y-1">
                        <div className="font-bold text-[#0F2922]">Internal University Shuttle / Campus</div>
                        <p className="text-[#4B5751] leading-relaxed">
                          {selectedUniversity?.transit?.internalShuttle || `City-level model for ${selectedCity.name}. Check host department for internal campus shuttles.`}
                        </p>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6] space-y-1">
                        <div className="font-bold text-[#0F2922]">External City &amp; Regional Transit</div>
                        <p className="text-[#4B5751] leading-relaxed">
                          {selectedUniversity?.transit?.externalTransit || `Standard public transit pass in ${selectedCity.name} averages ~$${selectedCity.transitUSD}/mo.`}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Fooding, Utilities, SIM & Health */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-4">
                      <div>
                        <label className="text-xs font-bold text-[#0F2922] flex items-center gap-1.5 mb-2">
                          <Utensils className="w-3.5 h-3.5 text-[#14533C]" />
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
                              type="button"
                              onClick={() => updatePlanner({ foodStyle: opt.id })}
                              className={`py-2 px-2 rounded-xl border text-center transition-colors ${
                                planner.foodStyle === opt.id
                                  ? 'bg-[#0F2922] text-[#F4F1EA] border-[#0F2922]'
                                  : 'bg-[#FAF8F4] border-[#DED8CA] text-[#55605A] hover:border-[#0F2922]'
                              }`}
                            >
                              <div className="text-xs font-semibold">{opt.label}</div>
                              <div className="text-[10px] opacity-75">{opt.sub}</div>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-[#EFECE4] space-y-2.5 text-xs">
                        <label className="flex items-center justify-between cursor-pointer">
                          <span className="text-[#44504A]">Utilities included in rent (~${selectedCity.utilitiesUSD}/mo)</span>
                          <input
                            type="checkbox"
                            disabled={planner.housingProvided}
                            checked={planner.housingProvided || planner.utilitiesIncluded}
                            onChange={(e) => updatePlanner({ utilitiesIncluded: e.target.checked })}
                            className="w-4 h-4 accent-[#0F2922]"
                          />
                        </label>
                        <label className="flex items-center justify-between cursor-pointer">
                          <span className="text-[#44504A] flex items-center gap-1.5">
                            <HeartPulse className="w-3.5 h-3.5 text-[#B4532A]" />
                            Local Health Insurance (~${selectedCity.healthInsUSD}/mo)
                          </span>
                          <input
                            type="checkbox"
                            checked={planner.includeHealthInsurance}
                            onChange={(e) => updatePlanner({ includeHealthInsurance: e.target.checked })}
                            className="w-4 h-4 accent-[#0F2922]"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold text-[#0F2922] flex items-center gap-1.5">
                          <Wifi className="w-3.5 h-3.5 text-[#14533C]" />
                          Best-Value SIM ({selectedCountry.name})
                        </h3>
                        <span className="text-xs font-mono font-bold text-[#0F2922]">
                          {selectedCountry.symbol}{selectedCountry.telecom?.localMonthly}/mo
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6] space-y-1">
                        <div className="text-xs font-bold text-[#14221D]">{selectedCountry.telecom?.operator}</div>
                        <div className="text-[11px] text-[#4B5751]">{selectedCountry.telecom?.plan}</div>
                        <div className="text-[11px] text-[#7A756A]">Alt: {selectedCountry.telecom?.alt}</div>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs pt-1">
                        <span className="text-[#6B726D]">Override SIM (USD/mo):</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0"
                            placeholder={`$${selectedCountry.telecom?.usdMonthly}`}
                            value={planner.customTelecomUSD}
                            onChange={(e) => updatePlanner({ customTelecomUSD: e.target.value })}
                            className="w-24 px-2.5 py-1 bg-[#FAF8F4] border border-[#DED8CA] rounded-lg text-xs font-mono text-[#14221D]"
                          />
                          {planner.customTelecomUSD !== '' && (
                            <button
                              type="button"
                              onClick={() => updatePlanner({ customTelecomUSD: '' })}
                              className="text-[11px] font-semibold text-[#B4532A] hover:underline"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: VISA, DURATION & TAX */}
              {activeTab === 'visa' && (
                <div className="space-y-4">
                  <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs text-[#6B726D]">
                          [{activeOrigin.code}] {activeOrigin.name} Passport → {selectedCountry.name} ({planner.durationMonths} months)
                        </div>
                        <h2 className="text-base font-bold text-[#0F2922] mt-0.5">{result.visaInfo.visaName}</h2>
                      </div>
                      <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#EDF5F0] text-[#14533C] border border-[#C6E0D1]">
                        {result.visaInfo.citizenshipImpact}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                        <div className="text-[#6B726D]">Total Visa &amp; Permit Cost</div>
                        <div className="text-lg font-bold font-mono text-[#0F2922] mt-1">
                          {result.upfront.visaCoveredByUni ? 'Covered (0)' : formatMoney(result.visaInfo.totalFeeUSD)}
                        </div>
                        {displayCurrency !== 'USD' && !result.upfront.visaCoveredByUni && (
                          <div className="text-[11px] font-mono text-[#7A756A]">${result.visaInfo.totalFeeUSD} USD</div>
                        )}
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                        <div className="text-[#6B726D]">Consular / Gov Fee</div>
                        <div className="text-lg font-bold font-mono text-[#0F2922] mt-1">
                          {formatMoney(result.visaInfo.govFeeUSD)}
                        </div>
                        <div className="text-[11px] text-[#6B726D]">Processing: {result.visaInfo.processingDays}</div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                        <div className="text-[#6B726D]">SEVIS / IHS / Biometrics / TB</div>
                        <div className="text-lg font-bold font-mono text-[#0F2922] mt-1">
                          {formatMoney(result.visaInfo.extraFeeUSD)}
                        </div>
                        <div className="text-[11px] text-[#6B726D]">{result.visaInfo.extraFeeLabel}</div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E4DFD3] text-xs text-[#44504A] leading-relaxed flex items-start gap-2.5">
                      <Info className="w-4 h-4 text-[#14533C] shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-[#0F2922] mb-0.5">{result.visaInfo.tierLabel || 'Visa Guidance'}</div>
                        <p>{result.visaInfo.notes}</p>
                      </div>
                    </div>

                    {result.visaInfo.altTrack && (
                      <div className="p-3.5 rounded-xl bg-[#FDF6EA] border border-[#EBD2A7] flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="space-y-0.5">
                          <div className="font-bold text-[#7C450B]">
                            Duration Threshold Notice — {result.visaInfo.altTrack.label}:
                          </div>
                          <div className="text-[#8E5313]">
                            Switches to <strong>{result.visaInfo.altTrack.name}</strong> (~{formatMoney(result.visaInfo.altTrack.estFeeUSD)})
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => updatePlanner({
                            durationMonths: planner.durationMonths <= result.visaInfo.shortTermMonths
                              ? result.visaInfo.shortTermMonths + 3
                              : Math.max(1, result.visaInfo.shortTermMonths)
                          })}
                          className="px-3 py-1.5 rounded-lg bg-white border border-[#DFB97C] text-[#7C450B] font-semibold hover:bg-[#FAF0DF] transition-colors"
                        >
                          Preview {planner.durationMonths <= result.visaInfo.shortTermMonths ? `${result.visaInfo.shortTermMonths + 3} mo` : `${result.visaInfo.shortTermMonths} mo`}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Statutory Tax Card */}
                  <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#6B726D] flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-[#14533C]" /> Statutory Tax Rule ({selectedCountry.name})
                      </h3>
                      <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                        result.monthlyTaxUSD === 0
                          ? 'bg-[#EDF5F0] text-[#14533C] border border-[#B8D8C6]'
                          : 'bg-[#FDF6EA] text-[#9A5B13] border border-[#EBD2A7]'
                      }`}>
                        {result.taxStatusBadge}
                      </span>
                    </div>
                    <p className="text-xs text-[#44504A] leading-relaxed">{result.taxExplanation}</p>
                    {result.treatyNote && (
                      <p className="text-xs text-[#14221D] bg-[#FAF8F4] border border-[#E4DFD3] rounded-xl p-3">
                        <strong>Tax Treaty ({activeOrigin.name} → {selectedCountry.name}):</strong> {result.treatyNote}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: OFFICIAL SOURCES */}
              {activeTab === 'sources' && (
                <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE4] pb-3">
                    <div>
                      <h2 className="text-sm font-bold text-[#0F2922] flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#14533C]" />
                        Verified Official Sources &amp; Policy Documents
                      </h2>
                      <p className="text-xs text-[#6B726D] mt-0.5">
                        Direct government, tax authority, immigration, and university references backing {selectedCountry.name}.
                      </p>
                    </div>
                    <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-[#FAF8F4] text-[#55605A] border border-[#E4DFD3]">
                      Verified {result.policyMeta.lastVerified}
                    </span>
                  </div>

                  <div className="divide-y divide-[#F3F0E8]">
                    {result.sources.map((src, idx) => (
                      <a
                        key={idx}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-3 flex items-center justify-between gap-4 hover:bg-[#FAF8F4] -mx-2 px-2 rounded-xl transition-colors group"
                      >
                        <div className="min-w-0">
                          <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#EFECE4] text-[#44504A] mb-1">
                            {src.category}
                          </span>
                          <div className="text-xs font-semibold text-[#14221D] group-hover:text-[#14533C] group-hover:underline">
                            {src.title}
                          </div>
                          <div className="text-[11px] font-mono text-[#8A8478] truncate mt-0.5">
                            {src.url}
                          </div>
                        </div>
                        <ExternalLink className="w-4 h-4 text-[#8A8478] group-hover:text-[#0F2922] shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        </main>
      )}

      {/* Switch Destination Spacious Modal (Full Quick Search + 3-Column Cascading Atlas) */}
      {switchModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#14221D]/45 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSwitchModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-label="Switch Research Destination"
            className="w-full max-w-4xl bg-white border border-[#DED8CA] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
          >
            <div className="px-5 py-3.5 bg-[#FAF8F4] border-b border-[#E7E2D6] flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-[#0F2922]">Switch Research Destination</div>
                <div className="text-[11px] text-[#6B726D]">Search 286 universities or browse the 3-column Country → City → Institute Atlas</div>
              </div>
              <button
                type="button"
                onClick={() => setSwitchModalOpen(false)}
                className="p-1.5 rounded-lg text-[#6B726D] hover:text-[#14221D] hover:bg-[#EAE5DA]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              <DestinationExplorer
                onSelectUniversity={handleSelectUniversity}
                onSelectCityCustom={handleSelectCityCustom}
                autoFocusSearch
              />
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#0F2922] text-[#F4F1EA] px-4 py-3 rounded-xl shadow-2xl border border-[#24473D] flex items-center gap-3 text-xs">
          <span>{toast.message}</span>
          {toast.showCompareAction && (
            <button
              onClick={() => {
                setViewMode('compare');
                setToast(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E07A47] text-white font-semibold hover:bg-[#C96838] transition-colors"
            >
              Compare ({pinnedOffers.length}) <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {/* Footer */}
      <footer className="relative z-10 border-t border-[#DED8CA] bg-[#F4F1EA]/90 py-4 px-4 sm:px-6 text-[11px] text-[#6B726D]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>
            StipendScope Atlas • {ORIGINS_DATA.origins.length} Origin Passports → {UNIVERSITIES.length} Flagship Universities in {COUNTRIES.length} Major Economies
          </div>
          <div>
            Policy Registry v{POLICIES_DATA.version} • FX: {rateMeta.source} ({rateMeta.updatedAt})
          </div>
        </div>
      </footer>
    </div>
  );
}
