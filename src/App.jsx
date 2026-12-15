import React, { useState, useMemo, useEffect, useCallback, startTransition } from 'react';
import { createPortal } from 'react-dom';
import {
  ShieldCheck, Plane, Scale, RefreshCw, Plus, X, Wifi, Utensils, Bus,
  Gauge, HeartPulse, Check, RotateCcw, ArrowRight, ArrowLeft, Info,
  LocateFixed, ExternalLink, AlertCircle, Wallet, Coffee, FileText,
  Calendar, Undo2, Redo2, Compass, SlidersHorizontal, ArrowLeftRight,
  Share2, Printer, Snowflake, Sun, Landmark, ReceiptText, Building2, Users, Briefcase, Flag, ShieldAlert, MapPin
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
import ReverseCalculatorCard from './components/ReverseCalculatorCard';
import PrintDossier from './components/PrintDossier';
import TimelineAndFellowshipsTab from './components/TimelineAndFellowshipsTab';
import BilateralPolicyCard from './components/BilateralPolicyCard';
import StipendAllocationBar from './components/StipendAllocationBar';
import { useHistoryState } from './hooks/useHistoryState';
import {
  calculateStipendModel,
  solveRequiredGrossStipend,
  getUsdRate,
  getCurrencyMeta,
  getOriginByCode,
  buildShareableUrl,
  parseShareableUrl,
  buildPolicyReportUrl
} from './utils/calculator';

const STORAGE_KEY = 'stipendscope_pinned_v6';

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
  // Full Offer Perks Matrix
  housingTier: 'private', // 'provided' | 'subsidized' | 'private'
  housingType: 'shared', // 'shared' | 'studio'
  customRentUSD: '',
  utilitiesIncluded: false,
  insuranceCovered: false,
  benchFeeCovered: true,
  customBenchFeeUSD: '',
  mealPerk: 'self_funded', // 'included' | 'subsidized_mess' | 'self_funded'
  foodStyle: 'balanced',
  transitMode: 'student_pass',
  includeHealthInsurance: true,
  customTelecomUSD: '',
  // Seasonality & Winter Gear
  arrivalSeason: 'summer', // 'winter' | 'spring' | 'summer' | 'autumn'
  ownsWinterGear: false,
  accompanyingSpouse: false
};

function getBaselineForDestination(countryCode, cityId, uniId, citizenshipCode) {
  const uni = UNIVERSITIES.find(u => u.id === uniId) || null;
  const country = COUNTRIES.find(c => c.code === countryCode) || null;
  const origin = getOriginByCode(citizenshipCode);
  const defaultStipend = uni
    ? uni.defaultStipendMonthly
    : (countryCode === 'IN' ? 15000 : countryCode === 'JP' ? 130000 : countryCode === 'TW' ? 15000 : countryCode === 'KR' ? 1100000 : 1200);
  const defaultCurr = uni?.defaultCurrency || country?.currency || 'USD';
  const defaultHousingTier = uni?.housingIncludedDefault ? 'provided' : 'private';
  const defaultInsCovered = ['kaust', 'cern', 'oist', 'mbzuai'].includes(uniId);
  return {
    selectedCountryCode: countryCode,
    selectedCityId: cityId,
    selectedUniId: uniId,
    citizenshipCode,
    stipendAmount: defaultStipend,
    inputCurrency: defaultCurr,
    stipendType: 'auto',
    durationMonths: 6,
    housingTier: defaultHousingTier,
    housingType: 'shared',
    customRentUSD: '',
    utilitiesIncluded: defaultHousingTier !== 'private',
    insuranceCovered: defaultInsCovered,
    benchFeeCovered: true,
    customBenchFeeUSD: '',
    mealPerk: 'self_funded',
    foodStyle: 'balanced',
    transitMode: 'student_pass',
    includeHealthInsurance: true,
    customTelecomUSD: '',
    arrivalSeason: 'summer',
    ownsWinterGear: origin?.originClimate === 'cold_temperate',
    accompanyingSpouse: false
  };
}

export default function App() {
  const [viewMode, setViewMode] = useState('planner'); // 'planner' | 'compare'
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'living' | 'visa' | 'sources'
  const [switchModalOpen, setSwitchModalOpen] = useState(false);

  // Hydrate initial state from Shareable URL if query parameters are present
  const urlBootstrap = useMemo(
    () => parseShareableUrl(window.location.search, UNIVERSITIES, COUNTRIES),
    []
  );

  const {
    state: planner,
    setState: setPlanner,
    undo,
    redo,
    canUndo,
    canRedo,
    undoCount,
    redoCount,
    maxHistory
  } = useHistoryState(
    urlBootstrap ? { ...INITIAL_PLANNER_STATE, ...urlBootstrap.patch } : INITIAL_PLANNER_STATE
  );

  const [displayCurrency, setDisplayCurrency] = useState(urlBootstrap?.viewCurrency || 'USD');
  const [detectedLabel, setDetectedLabel] = useState('');
  const [detectingGPS, setDetectingGPS] = useState(false);

  // Live FX State
  const [liveRates, setLiveRates] = useState(null);
  const [rateMeta, setRateMeta] = useState({ source: 'Dec 2026 Reference', updatedAt: 'Dec 2026' });
  const [loadingRates, setLoadingRates] = useState(false);

  // Persistent Pinned Comparison Deck
  const [pinnedOffers, setPinnedOffers] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('stipendscope_pinned_v5');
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

  const updatePlanner = useCallback((patch, options = {}) => {
    const opts = typeof options === 'boolean' ? { record: options } : options;
    startTransition(() => {
      setPlanner(prev => ({ ...prev, ...patch }), opts);
    });
  }, [setPlanner]);

  const applyDetectedCountry = useCallback((countryCode, cityLabel) => {
    if (!countryCode) return;
    const cc = String(countryCode).trim().toUpperCase();
    const matchedOrigin = ORIGINS_DATA.origins.find(o => o.code === cc);
    if (matchedOrigin) {
      setPlanner(prev => ({
        ...prev,
        citizenshipCode: matchedOrigin.code,
        ownsWinterGear: matchedOrigin.originClimate === 'cold_temperate'
      }), { record: false });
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
      // fallback
    } finally {
      setLoadingRates(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveRates();
    // Skip IP auto-overwrite if user opened a specific shared offer URL!
    if (urlBootstrap) return;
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
  }, [fetchLiveRates, applyDetectedCountry, urlBootstrap]);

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

  useEffect(() => {
    if (!switchModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') setSwitchModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [switchModalOpen]);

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
      planner.housingTier !== base.housingTier ||
      planner.housingType !== base.housingType ||
      planner.customRentUSD !== '' ||
      planner.insuranceCovered !== base.insuranceCovered ||
      planner.benchFeeCovered !== base.benchFeeCovered ||
      planner.customBenchFeeUSD !== '' ||
      planner.mealPerk !== base.mealPerk ||
      planner.foodStyle !== base.foodStyle ||
      planner.transitMode !== base.transitMode ||
      planner.arrivalSeason !== base.arrivalSeason ||
      planner.accompanyingSpouse !== base.accompanyingSpouse ||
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
        durationMonths: prev.durationMonths || 6,
        arrivalSeason: prev.arrivalSeason || 'summer'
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
        durationMonths: prev.durationMonths || 6,
        arrivalSeason: prev.arrivalSeason || 'summer'
      }));
      setSwitchModalOpen(false);
      setViewMode('planner');
    });
  }, [planner.citizenshipCode, setPlanner]);

  const handleBackToAtlas = useCallback(() => {
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    startTransition(() => {
      setPlanner(prev => ({
        ...prev,
        selectedCountryCode: '',
        selectedCityId: '',
        selectedUniId: '',
        customInstituteName: ''
      }), { clearHistory: true });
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
    const origin = getOriginByCode(code);
    updatePlanner({
      citizenshipCode: code,
      ownsWinterGear: origin?.originClimate === 'cold_temperate'
    });
  }, [updatePlanner]);

  const handleDisplayCurrencyChange = useCallback((code) => {
    startTransition(() => setDisplayCurrency(code));
  }, []);

  const handleInputCurrencyChange = useCallback((code) => {
    updatePlanner({ inputCurrency: code });
  }, [updatePlanner]);

  const handleCopyShareUrl = useCallback(async () => {
    if (!hasSelection) return;
    const url = buildShareableUrl(planner, displayCurrency);
    window.history.replaceState({}, '', url);
    try {
      await navigator.clipboard.writeText(url);
      showToast('Shareable offer link copied to clipboard!');
    } catch {
      showToast('Offer link updated in browser address bar — copy to share.');
    }
  }, [hasSelection, planner, displayCurrency, showToast]);

  const handlePrintPdf = useCallback(() => {
    window.print();
  }, []);

  // Core v6 Calculation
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
      housingTier: planner.housingTier,
      housingType: planner.housingType,
      customRentMonthlyUSD: planner.customRentUSD,
      utilitiesIncluded: planner.utilitiesIncluded,
      insuranceCovered: planner.insuranceCovered,
      benchFeeCovered: planner.benchFeeCovered,
      customBenchFeeUSD: planner.customBenchFeeUSD,
      mealPerk: planner.mealPerk,
      foodStyle: planner.foodStyle,
      transitMode: planner.transitMode,
      includeHealthInsurance: planner.includeHealthInsurance,
      customTelecomUSD: planner.customTelecomUSD,
      arrivalSeason: planner.arrivalSeason,
      ownsWinterGear: planner.ownsWinterGear,
      accompanyingSpouse: planner.accompanyingSpouse,
      liveRates
    });
  }, [hasSelection, selectedCountry, selectedCity, selectedUniversity, planner, liveRates]);

  // Baseline Break-Even (for PDF Dossier)
  const baselineBreakEven = useMemo(() => {
    if (!hasSelection || !result) return { requiredGrossUSD: 0, requiredGrossLocal: 0 };
    return solveRequiredGrossStipend({
      country: selectedCountry,
      city: selectedCity,
      university: selectedUniversity,
      citizenshipCode: planner.citizenshipCode,
      stipendType: planner.stipendType,
      durationMonths: Number(planner.durationMonths) || 1,
      totalMonthlyLivingExpensesUSD: result.breakdown.totalMonthlyLivingExpensesUSD,
      targetMonthlySavingsUSD: 0,
      amortizeVisaUSD: result.upfront.visaUSD + result.upfront.winterGearUSD,
      liveRates
    });
  }, [hasSelection, result, selectedCountry, selectedCity, selectedUniversity, planner, liveRates]);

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
    ? `${planner.selectedUniId || planner.selectedCityId}|${planner.stipendAmount}|${planner.inputCurrency}|${planner.durationMonths}|${planner.housingTier}|${planner.benchFeeCovered}|${planner.accompanyingSpouse ? 'sp' : 'solo'}|${planner.citizenshipCode}`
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
      housingProvided: planner.housingTier === 'provided',
      housingTier: planner.housingTier,
      grossMonthlyUSD: result.grossMonthlyUSD,
      monthlyTaxUSD: result.monthlyTaxUSD + (result.monthlySocialSecUSD || 0),
      effectiveTaxRate: result.totalDeductionRate ?? result.effectiveTaxRate,
      rentAndUtilUSD: result.breakdown.rentUSD + result.breakdown.utilitiesUSD,
      otherLivingUSD: result.breakdown.foodUSD + result.breakdown.telecomUSD + result.breakdown.transitUSD + result.breakdown.healthUSD + result.breakdown.benchFeeUSD + result.breakdown.hiddenLocalMonthlyUSD,
      monthlyNetSavingsUSD: result.monthlyNetSavingsUSD,
      visaName: result.visaInfo.visaName,
      visaFeeUSD: result.upfront.visaUSD,
      totalNetAfterEverythingUSD: result.totals.totalNetAfterEverythingUSD,
      adequacy: result.ppp.stipendAdequacyRatio,
      accompanyingSpouse: planner.accompanyingSpouse,
      proofOfFundsPasses: result.proofOfFunds ? result.proofOfFunds.passes : true,
      proofOfFundsGapUSD: result.proofOfFunds ? result.proofOfFunds.gapTotalUSD : 0,
      estimatedTaxRefundUSD: result.taxRefund?.eligible ? result.taxRefund.estimatedRefundUSD : 0,
      bilateralLevel: result.bilateral?.statusLevel || 'clear',
      bilateralBadge: result.bilateral?.statusBadge || 'Standard Corridor'
    };
    setPinnedOffers(prev => [entry, ...prev.slice(0, 4)]);
    showToast(`Pinned "${shortTitle}" to Compare`, true);
  };

  const handleLoadPinnedOffer = (offer) => {
    const base = getBaselineForDestination(offer.countryCode, offer.cityId, offer.uniId || '', planner.citizenshipCode);
    const tier = offer.housingTier || (offer.housingProvided ? 'provided' : 'private');
    startTransition(() => {
      setPlanner(prev => ({
        ...prev,
        ...base,
        customInstituteName: offer.customInstituteName || '',
        stipendAmount: offer.stipendAmount,
        inputCurrency: offer.inputCurrency,
        durationMonths: offer.durationMonths,
        housingTier: tier,
        utilitiesIncluded: tier !== 'private',
        accompanyingSpouse: Boolean(offer.accompanyingSpouse)
      }));
      setViewMode('planner');
    });
  };

  return (
    <div className="min-h-screen atlas-grid-bg text-[#14221D] flex flex-col relative">
      <div className="no-print"><CartographicBg /></div>

      {/* Printable 1-Page Executive PDF Dossier (Visible ONLY when printing / saving PDF) */}
      {hasSelection && result && (
        <PrintDossier
          activeTitle={activeTitle}
          selectedCountry={selectedCountry}
          selectedCity={selectedCity}
          activeOrigin={activeOrigin}
          planner={planner}
          result={result}
          breakEven={baselineBreakEven}
          displayCurrency={displayCurrency}
          formatMoney={formatMoney}
          policyVersion={POLICIES_DATA.version}
        />
      )}

      {/* Top Navigation */}
      <header className="no-print sticky top-0 z-40 bg-[#F4F1EA]/90 backdrop-blur-md border-b border-[#DED8CA]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-15 sm:h-16 flex items-center justify-between gap-2">
          <button onClick={() => setViewMode('planner')} className="flex items-center gap-2 sm:gap-3 text-left min-w-0">
            <Logo size={36} />
            <div>
              <div className="font-bold text-xs sm:text-sm tracking-tight text-[#0F2922] flex items-center gap-2 truncate">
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

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Rollback Undo / Redo Cluster — desktop/tablet header (moves to workspace bar on <640px phones) */}
            {(hasSelection || canUndo || canRedo) && (
            <div className="hidden sm:inline-flex items-center bg-white border border-[#DED8CA] rounded-xl p-0.5 shadow-[0_1px_2px_rgba(20,34,29,0.03)]">
              <button
                type="button"
                onClick={undo}
                disabled={!canUndo}
                title={canUndo ? `Undo (${undoCount}/${maxHistory} saved • Ctrl+Z)` : 'At baseline (0 undos)'}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-[#14221D] hover:bg-[#FAF8F4] disabled:opacity-35 transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Undo</span>
                {canUndo && <span className="text-[10px] font-mono text-[#7A756A]">{undoCount}/{maxHistory}</span>}
              </button>
              <div className="w-px h-4 bg-[#E7E2D6]" />
              <button
                type="button"
                onClick={redo}
                disabled={!canRedo}
                title={canRedo ? `Redo (${redoCount} steps • Ctrl+Y)` : 'Nothing to redo'}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-[#14221D] hover:bg-[#FAF8F4] disabled:opacity-35 transition-colors"
              >
                <Redo2 className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Redo</span>
              </button>
            </div>
            )}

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

      {/* MAIN CONTENT (Hidden in Print Mode since PrintDossier renders!) */}
      {viewMode === 'compare' ? (
        <main className="no-print flex-1 relative z-10">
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
        /* ================= LANDING BOARDING-PASS STUDIO ================= */
        <main className="no-print flex-1 relative z-10 flex flex-col items-center justify-center px-4 sm:px-6 py-6 sm:py-9">
          <div className="max-w-4xl w-full space-y-6">
            <div className="text-center space-y-2.5">
              <div className="inline-flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-[#14533C] bg-white/90 border border-[#DED8CA] px-3.5 py-1 rounded-full shadow-[0_1px_2px_rgba(20,34,29,0.04)]">
                <Compass className="w-3.5 h-3.5 text-[#B4532A]" />
                <span>{ORIGINS_DATA.origins.length} Origin Passports</span>
                <span className="text-[#CFC7B8]">•</span>
                <span>{UNIVERSITIES.length} Flagship Universities</span>
                <span className="text-[#CFC7B8]">•</span>
                <span>2026 Proof-of-Funds, Tax Refund &amp; Perks Engine</span>
              </div>
              <h1 className="text-3xl sm:text-4xl md:text-[46px] font-serif-display text-[#0F2922] tracking-tight leading-[1.06]">
                Your research stipend, decoded before departure.
              </h1>
              <p className="text-sm sm:text-base text-[#525E58] max-w-2xl mx-auto leading-relaxed">
                Built for visiting research interns: 3-tier housing, bench fees, spouse mode, legal work limits, 2026 embassy proof-of-funds, tax refunds, pre-departure timelines, corridor fellowships, and printable PDF dossiers.
              </p>
            </div>

            {/* Boarding-Pass Journey Builder */}
            <div className="bg-white border border-[#D8D1C1] rounded-2xl sm:rounded-3xl shadow-[0_14px_42px_rgba(15,41,34,0.07)] overflow-hidden">
              <div className="p-4 sm:p-6 bg-[#FAF8F4] grid grid-cols-1 sm:grid-cols-12 gap-3.5 sm:gap-4 items-end">
                <div className="sm:col-span-5">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-[#6B726D] mb-1.5">
                    01 · Departure Passport (198 Countries)
                  </label>
                  <OriginPicker value={planner.citizenshipCode} onChange={handleCitizenshipChange} />
                </div>

                <div className="sm:col-span-4">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-[#6B726D]">
                      02 · Duration
                    </label>
                    <span className="font-mono text-xs font-bold text-[#0F2922]">
                      {planner.durationMonths} mo
                    </span>
                  </div>
                  <div className="flex items-center gap-2 h-[42px] px-3 bg-white border border-[#DED8CA] rounded-xl">
                    <Calendar className="w-3.5 h-3.5 text-[#B4532A] shrink-0" />
                    <input
                      type="range"
                      min="1"
                      max="24"
                      value={planner.durationMonths}
                      onChange={(e) => updatePlanner({ durationMonths: Number(e.target.value) }, { group: 'duration' })}
                      className="w-full accent-[#0F2922] cursor-pointer"
                    />
                  </div>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-[#6B726D] mb-1.5">
                    03 · Arrival Season
                  </label>
                  <div className="grid grid-cols-2 gap-1 h-[42px] p-1 bg-white border border-[#DED8CA] rounded-xl">
                    {[
                      { id: 'winter', label: 'Winter' },
                      { id: 'summer', label: 'Summer' }
                    ].map(s => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => updatePlanner({ arrivalSeason: s.id })}
                        className={`rounded-lg text-xs font-semibold transition-colors ${
                          planner.arrivalSeason === s.id
                            ? 'bg-[#0F2922] text-[#F4F1EA]'
                            : 'text-[#55605A] hover:bg-[#FAF8F4]'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Perforated Divider */}
              <div className="relative h-5 bg-white flex items-center">
                <div className="w-3 h-5 rounded-r-full bg-[#F4F1EA] border-y border-r border-[#DED8CA] -ml-px" />
                <div className="flex-1 h-px ticket-divider mx-2" />
                <span className="text-[10px] font-mono uppercase tracking-widest text-[#8A8478] px-2 flex items-center gap-1.5">
                  <Plane className="w-3 h-3 text-[#B4532A]" /> Destination Corridor
                </span>
                <div className="flex-1 h-px ticket-divider mx-2" />
                <div className="w-3 h-5 rounded-l-full bg-[#F4F1EA] border-y border-l border-[#DED8CA] -mr-px" />
              </div>

              <div className="p-4 sm:p-6 pt-3 space-y-4">
                <DestinationExplorer
                  onSelectUniversity={handleSelectUniversity}
                  onSelectCityCustom={handleSelectCityCustom}
                  listHeight={240}
                />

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

            {/* Deep Policy Benchmark Starters */}
            <div className="text-center space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[#7A756A]">
                Verified Deep-Policy Benchmarks
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {[
                  { id: 'mit', label: 'MIT · $625 Bench + J-1' },
                  { id: 'oxford', label: 'Oxford · UKVI Nov 2026' },
                  { id: 'nus', label: 'NUS · TEP vs STP' },
                  { id: 'cern', label: 'CERN · CHF 3,486 Net' },
                  { id: 'tu-darmstadt', label: 'TU Darmstadt · €992 Sperrkonto' },
                  { id: 'kaust', label: 'KAUST · VSRP 0% Tax' },
                  { id: 'ccu-tw', label: 'CCU · Chiayi TEEP' }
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
        <main className="no-print flex-1 relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
          {/* Workspace Command Bar: Rollback + Share URL + Export PDF */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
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

            <div className="flex flex-wrap items-center gap-2">
              {/* Mobile-only Undo/Redo pill (<640px) */}
              {(canUndo || canRedo) && (
                <div className="sm:hidden inline-flex items-center bg-white border border-[#DED8CA] rounded-xl p-0.5 shadow-[0_1px_2px_rgba(20,34,29,0.03)]">
                  <button
                    type="button"
                    onClick={undo}
                    disabled={!canUndo}
                    aria-label="Undo"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#14221D] disabled:opacity-35"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    {canUndo && <span className="text-[10px] font-mono text-[#7A756A]">{undoCount}/{maxHistory}</span>}
                  </button>
                  <div className="w-px h-4 bg-[#E7E2D6]" />
                  <button
                    type="button"
                    onClick={redo}
                    disabled={!canRedo}
                    aria-label="Redo"
                    className="inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#14221D] disabled:opacity-35"
                  >
                    <Redo2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {isModifiedFromBaseline && (
                <button
                  type="button"
                  onClick={handleRevertToDefaults}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FDF6EA] hover:bg-[#F8EAD2] border border-[#EBD2A7] text-xs font-semibold text-[#9A5B13] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Revert Overrides
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyShareUrl}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#DED8CA] hover:border-[#0F2922] text-xs font-semibold text-[#14221D] transition-colors shadow-[0_1px_2px_rgba(20,34,29,0.03)]"
              >
                <Share2 className="w-3.5 h-3.5 text-[#14533C]" /> Copy Share Link
              </button>

              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F2922] hover:bg-[#173D33] text-[#F4F1EA] text-xs font-semibold transition-colors shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" /> Export PDF Dossier
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT RAIL: Corridor + Full Offer Perks Matrix (4 cols) */}
            <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-1">
              {/* Card 1: Corridor, Stipend, Duration & Season */}
              <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-4">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#7A756A] flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#B4532A]" />
                  Corridor, Stipend &amp; Season
                </span>

                <div>
                  <label className="block text-[11px] font-semibold text-[#5A655F] mb-1">
                    Departure Passport (198 Countries)
                  </label>
                  <OriginPicker value={planner.citizenshipCode} onChange={handleCitizenshipChange} compact />
                </div>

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
                      onChange={(e) => updatePlanner({ stipendAmount: e.target.value }, { group: 'stipend' })}
                      className="flex-1 min-w-0 px-3 py-2 bg-[#FAF8F4] border border-[#DED8CA] focus:bg-white focus:border-[#0F2922] rounded-xl text-base sm:text-sm font-mono font-bold text-[#14221D] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Duration */}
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
                      onChange={(e) => updatePlanner({ durationMonths: Number(e.target.value) }, { group: 'duration' })}
                      className="w-full accent-[#0F2922] cursor-pointer"
                    />
                    <input
                      type="number"
                      min="1"
                      max="36"
                      value={planner.durationMonths}
                      onChange={(e) => updatePlanner({ durationMonths: Math.max(1, Number(e.target.value)) }, { group: 'duration' })}
                      className="w-16 sm:w-14 px-2 py-1 bg-[#FAF8F4] border border-[#DED8CA] rounded-lg text-base sm:text-xs font-mono text-center font-bold"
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

                {/* Arrival Season Selector */}
                <div>
                  <label className="block text-[11px] font-semibold text-[#5A655F] mb-1.5">
                    Arrival Season (Affects Heating/AC &amp; Winter Gear)
                  </label>
                  <div className="grid grid-cols-2 min-[380px]:grid-cols-4 gap-1">
                    {[
                      { id: 'winter', label: 'Winter' },
                      { id: 'spring', label: 'Spring' },
                      { id: 'summer', label: 'Summer' },
                      { id: 'autumn', label: 'Autumn' }
                    ].map(s => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => updatePlanner({ arrivalSeason: s.id })}
                        className={`py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                          planner.arrivalSeason === s.id
                            ? 'bg-[#0F2922] text-[#F4F1EA] border-[#0F2922]'
                            : 'bg-[#FAF8F4] text-[#55605A] border-[#DED8CA] hover:border-[#0F2922]'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Stipend Tax Classification */}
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
              </div>

              {/* Card 2: Full Offer Perks Matrix (3-Tier Housing, Insurance, Bench Fees, Meals) */}
              <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-4">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#7A756A] flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#14533C]" />
                  Offer Perks Matrix
                </span>

                {/* 3-Tier Housing */}
                <div className="space-y-2">
                  <label className="block text-[11px] font-semibold text-[#5A655F]">
                    Housing Tier
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'provided', label: 'Free', sub: '$0' },
                      { id: 'subsidized', label: 'Uni Dorm', sub: `~$${result.breakdown.dormRentUSD}` },
                      { id: 'private', label: 'Private', sub: `~$${selectedCity.rentSharedUSD}` }
                    ].map(t => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => updatePlanner({
                          housingTier: t.id,
                          customRentUSD: '',
                          utilitiesIncluded: t.id !== 'private'
                        })}
                        className={`py-2 px-1.5 rounded-xl border text-center transition-colors ${
                          planner.housingTier === t.id
                            ? 'bg-[#0F2922] text-[#F4F1EA] border-[#0F2922]'
                            : 'bg-[#FAF8F4] text-[#55605A] border-[#DED8CA] hover:border-[#0F2922]'
                        }`}
                      >
                        <div className="text-[11px] font-bold">{t.label}</div>
                        <div className="text-[10px] font-mono opacity-80">{t.sub}</div>
                      </button>
                    ))}
                  </div>

                  {planner.housingTier === 'private' && (
                    <div className="pt-1 space-y-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => updatePlanner({ housingType: 'shared', customRentUSD: '' })}
                          className={`py-1.5 rounded-lg text-[11px] font-semibold border ${
                            planner.housingType === 'shared'
                              ? 'bg-[#EDF5F0] text-[#14533C] border-[#B8D8C6]'
                              : 'bg-white text-[#55605A] border-[#DED8CA]'
                          }`}
                        >
                          Shared (${selectedCity.rentSharedUSD})
                        </button>
                        <button
                          type="button"
                          onClick={() => updatePlanner({ housingType: 'studio', customRentUSD: '' })}
                          className={`py-1.5 rounded-lg text-[11px] font-semibold border ${
                            planner.housingType === 'studio'
                              ? 'bg-[#EDF5F0] text-[#14533C] border-[#B8D8C6]'
                              : 'bg-white text-[#55605A] border-[#DED8CA]'
                          }`}
                        >
                          Studio (${selectedCity.rentStudioUSD})
                        </button>
                      </div>
                    </div>
                  )}

                  {planner.housingTier !== 'provided' && (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="0"
                        placeholder={`Custom rent USD ($${result.breakdown.defaultRentUSD})`}
                        value={planner.customRentUSD}
                        onChange={(e) => updatePlanner({ customRentUSD: e.target.value }, { group: 'customRent' })}
                        className="flex-1 min-w-0 px-2.5 py-1.5 bg-[#FAF8F4] border border-[#DED8CA] rounded-lg text-base sm:text-[11px] font-mono text-[#14221D]"
                      />
                      {planner.customRentUSD !== '' && (
                        <button
                          type="button"
                          onClick={() => updatePlanner({ customRentUSD: '' })}
                          className="text-[11px] font-semibold text-[#B4532A] hover:underline"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Meals / Dining Perk */}
                <div className="space-y-1.5 pt-2 border-t border-[#EFECE4]">
                  <label className="block text-[11px] font-semibold text-[#5A655F]">
                    Meals / Dining Support
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'included', label: 'Included', sub: '$0' },
                      { id: 'subsidized_mess', label: 'Sub. Mess', sub: `${Math.round((selectedCountry.mealSubsidyFactor || 0.78) * 100)}%` },
                      { id: 'self_funded', label: 'Self-Paid', sub: '100%' }
                    ].map(m => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => updatePlanner({ mealPerk: m.id })}
                        className={`py-1.5 px-1.5 rounded-xl border text-center transition-colors ${
                          planner.mealPerk === m.id
                            ? 'bg-[#0F2922] text-[#F4F1EA] border-[#0F2922]'
                            : 'bg-[#FAF8F4] text-[#55605A] border-[#DED8CA] hover:border-[#0F2922]'
                        }`}
                      >
                        <div className="text-[11px] font-bold">{m.label}</div>
                        <div className="text-[10px] font-mono opacity-80">{m.sub}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Health Insurance Sponsorship + Institutional Bench Fee Perks */}
                <div className="space-y-2.5 pt-2 border-t border-[#EFECE4] text-xs">
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={planner.insuranceCovered}
                      onChange={(e) => updatePlanner({ insuranceCovered: e.target.checked })}
                      className="mt-0.5 w-4 h-4 accent-[#0F2922]"
                    />
                    <div>
                      <span className="font-semibold text-[#14221D] block">Health Insurance Sponsored by Host</span>
                      <span className="text-[11px] text-[#6B726D]">
                        {planner.insuranceCovered
                          ? 'Covered ($0 out-of-pocket health plan).'
                          : result.breakdown.benchBundlesInsurance
                            ? 'Already bundled inside MIT Visiting Fee ($0 extra).'
                            : `Self-paid local plan (~$${selectedCity.healthInsUSD}/mo).`}
                      </span>
                    </div>
                  </label>

                  {/* Accompanying Spouse / Partner Mode */}
                  <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E4DFD3] space-y-1.5">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={planner.accompanyingSpouse}
                        onChange={(e) => updatePlanner({ accompanyingSpouse: e.target.checked })}
                        className="mt-0.5 w-4 h-4 accent-[#0F2922]"
                      />
                      <div>
                        <span className="font-semibold text-[#14221D] flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#14533C]" /> Accompanying Spouse / Partner
                        </span>
                        <span className="text-[11px] text-[#6B726D] block mt-0.5">
                          {planner.accompanyingSpouse
                            ? 'Active: Scales housing to 1BR/couple, food 1.75×, SIM/transit/health 2×, spouse visa & embassy proof-of-funds.'
                            : 'Solo researcher budget (toggle on to model couple relocation).'}
                        </span>
                      </div>
                    </label>
                  </div>

                                    <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E4DFD3] space-y-2">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={planner.benchFeeCovered}
                        onChange={(e) => updatePlanner({ benchFeeCovered: e.target.checked })}
                        className="mt-0.5 w-4 h-4 accent-[#0F2922]"
                      />
                      <div>
                        <span className="font-semibold text-[#14221D] block">
                          Bench / Visiting Student Fees Waived or Lab-Paid
                        </span>
                        <span className="text-[11px] text-[#6B726D]">
                          {planner.benchFeeCovered
                            ? (result.breakdown.defaultBenchFeeUSD > 0
                                ? `Assumes host lab pays ~$${result.breakdown.defaultBenchFeeUSD}/mo institutional fee.`
                                : 'No institutional visiting fee deducted.')
                            : `Deducting $${result.breakdown.benchFeeUSD}/mo visiting/bench fee.`}
                        </span>
                      </div>
                    </label>

                    {!planner.benchFeeCovered && (
                      <div className="space-y-1.5 pt-1.5 border-t border-[#E4DFD3]">
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min="0"
                            placeholder={`Fee USD/mo ($${result.breakdown.defaultBenchFeeUSD})`}
                            value={planner.customBenchFeeUSD}
                            onChange={(e) => updatePlanner({ customBenchFeeUSD: e.target.value }, { group: 'customBench' })}
                            className="flex-1 min-w-0 px-2.5 py-1.5 sm:py-1 bg-white border border-[#DED8CA] rounded-lg text-base sm:text-[11px] font-mono text-[#14221D]"
                          />
                          {planner.customBenchFeeUSD !== '' && (
                            <button
                              type="button"
                              onClick={() => updatePlanner({ customBenchFeeUSD: '' })}
                              className="text-[11px] font-semibold text-[#B4532A] hover:underline"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                        {result.breakdown.benchFeeNote && (
                          <p className="text-[10px] text-[#5A655F] leading-relaxed">
                            {result.breakdown.benchFeeNote}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </aside>

            {/* RIGHT DOSSIER & ANALYTICS CANVAS (8 cols) */}
            <section className="lg:col-span-8 space-y-5">
              {/* Boarding-Pass Dossier Header */}
              <div className="bg-white/95 border border-[#DED8CA] rounded-2xl shadow-xs overflow-hidden">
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

                <div className="p-5 space-y-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedUniversity?.nationalBadge && (
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-[#EDF5F0] text-[#14533C] border border-[#C6E0D1]">
                          {selectedUniversity.nationalBadge}
                        </span>
                      )}
                      {result.corridorPolicy && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('visa')}
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md border transition-colors ${
                            result.corridorPolicy.tier === 'RESTRICTED'
                              ? 'bg-[#FDF2F2] text-[#9F2B2B] border-[#E7B8B8] hover:bg-[#FCE4E4]'
                              : result.corridorPolicy.tier === 'SCREENING'
                                ? 'bg-[#FDF6EA] text-[#9A5B13] border-[#EBD2A7] hover:bg-[#F9EBD3]'
                                : result.corridorPolicy.tier === 'FAST_TRACK'
                                  ? 'bg-[#EDF5F0] text-[#14533C] border-[#B8D8C6] hover:bg-[#DFEDE5]'
                                  : 'bg-[#FAF8F4] text-[#44504A] border-[#E4DFD3] hover:bg-[#EFECE4]'
                          }`}
                        >
                          {result.corridorPolicy.badgeLabel}
                        </button>
                      )}
                                            {result.proofOfFunds && (
                        <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md border ${
                          result.proofOfFunds.passes
                            ? 'bg-[#EDF5F0] text-[#14533C] border-[#C6E0D1]'
                            : 'bg-[#FDF6EA] text-[#9A5B13] border-[#EBD2A7]'
                        }`}>
                          {result.proofOfFunds.passes
                            ? 'Embassy Funds: PASS'
                            : `Embassy Funds Gap: ${formatMoney(result.proofOfFunds.gapTotalUSD)}`}
                        </span>
                      )}
                      <span className="text-[11px] font-mono text-[#7A756A] capitalize">
                        {planner.durationMonths}m · {planner.arrivalSeason} arrival
                      </span>
                      {planner.accompanyingSpouse && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#FDF6EA] text-[#9A5B13] border border-[#EBD2A7]">
                          Couple / Spouse Mode
                        </span>
                      )}
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-serif-display text-[#0F2922] tracking-tight">
                      {activeTitle}
                    </h1>
                    {selectedUniversity?.programNote && (
                      <p className="text-xs text-[#5A655F]">{selectedUniversity.programNote}</p>
                    )}
                  </div>

                  {/* Compact Corridor Eligibility & Sovereign Clearance Strip (High-signal, zero clutter) */}
                  {result.bilateral && (result.bilateral.statusLevel === 'critical' || result.bilateral.statusLevel === 'warning' || result.bilateral.statusLevel === 'advantage') && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('visa')}
                      className={`w-full text-left p-3 rounded-xl border text-xs flex items-start justify-between gap-3 transition-colors ${
                        result.bilateral.statusLevel === 'critical'
                          ? 'bg-[#FDF2F2] border-[#E7B8B8] text-[#7A1D1D] hover:bg-[#FCE8E8]'
                          : result.bilateral.statusLevel === 'warning'
                            ? 'bg-[#FDF6EA] border-[#EBD2A7] text-[#7C450B] hover:bg-[#FAF0DC]'
                            : 'bg-[#EDF5F0] border-[#B8D8C6] text-[#144734] hover:bg-[#E2F0E8]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        {result.bilateral.statusLevel === 'advantage'
                          ? <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#14533C]" />
                          : <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />}
                        <div className="min-w-0">
                          <span className="font-bold">{result.bilateral.statusBadge}: </span>
                          <span className="opacity-95">{result.bilateral.headline}</span>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold underline underline-offset-2 shrink-0">
                        Policy Details →
                      </span>
                    </button>
                  )}

                  {/* 4 Headline KPIs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#EFECE4]">
                    <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                      <div className="text-[11px] text-[#6B726D]">After-Tax / Month</div>
                      <div className="text-base sm:text-lg font-bold font-mono text-[#14221D] mt-1 break-words">
                        {formatMoney(result.netAfterTaxMonthlyUSD)}
                      </div>
                      <div className="text-[11px] text-[#6B726D] mt-0.5">
                        {result.effectiveSocialSecRate > 0
                          ? <>Tax+SS: <span className="text-[#9F2B2B] font-mono font-semibold">{result.totalDeductionRate.toFixed(1)}%</span></>
                          : <>Tax: <span className="text-[#9F2B2B] font-mono font-semibold">{result.effectiveTaxRate.toFixed(1)}%</span></>}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                      <div className="text-[11px] text-[#6B726D]">Monthly Surplus</div>
                      <div className={`text-base sm:text-lg font-bold font-mono mt-1 break-words ${result.monthlyNetSavingsUSD >= 0 ? 'text-[#14533C]' : 'text-[#9F2B2B]'}`}>
                        {formatMoney(result.monthlyNetSavingsUSD)}
                      </div>
                      <div className="text-[11px] text-[#6B726D] mt-0.5">
                        Costs: {formatMoney(result.breakdown.totalMonthlyLivingExpensesUSD)}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                      <div className="text-[11px] text-[#6B726D]">Day-1 Cash (No Airfare)</div>
                      <div className="text-base sm:text-lg font-bold font-mono text-[#14221D] mt-1 break-words">
                        {formatMoney(result.upfront.totalDay1CashUSD)}
                      </div>
                      <div className="text-[11px] text-[#6B726D] mt-0.5">
                        Visa + Deposit + M1{result.upfront.winterGearUSD > 0 ? ' + Gear' : ''}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                      <div className="text-[11px] text-[#6B726D]">PPP Affordability</div>
                      <div className={`text-base sm:text-lg font-bold font-mono mt-1 ${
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

                  {result.corridorPolicy && (result.corridorPolicy.tier === 'RESTRICTED' || result.corridorPolicy.tier === 'SCREENING') && (
                    <div className={`px-3.5 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                      result.corridorPolicy.tier === 'RESTRICTED'
                        ? 'bg-[#FDF2F2] border-[#E7B8B8] text-[#7D1D1D]'
                        : 'bg-[#FDF6EA] border-[#EBD2A7] text-[#7C450B]'
                    }`}>
                      <span className="flex items-center gap-2 font-semibold">
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                        <span>{result.corridorPolicy.headline}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('visa')}
                        className="font-bold underline underline-offset-2 shrink-0 hover:opacity-80"
                      >
                        Read Policy &amp; Exceptions →
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Segmented Workspace Tab Navigation */}
              <div className="p-1.5 bg-[#EAE4D7]/85 border border-[#DDD6C6] rounded-2xl flex items-center gap-1 overflow-x-auto no-scrollbar touch-scroll">
                {[
                  { id: 'overview', label: 'Overview & Break-Even' },
                  { id: 'living', label: 'Living, Season & Transit' },
                  { id: 'visa', label: 'Visa, Funds & Policy' },
                  { id: 'timeline', label: 'Timeline & Fellowships' },
                  { id: 'sources', label: `Sources (${result.sources.length})` }
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                      activeTab === tab.id
                        ? 'bg-[#0F2922] text-[#F4F1EA] shadow-xs'
                        : 'text-[#4B5751] hover:text-[#0F2922] hover:bg-white/60'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* ==================== TAB 1: OVERVIEW, REVERSE BREAK-EVEN & DAILY ==================== */}
              {activeTab === 'overview' && (
                <div className="space-y-4">
                  {/* Reverse Break-Even Stipend Calculator */}
                  <ReverseCalculatorCard
                    country={selectedCountry}
                    city={selectedCity}
                    university={selectedUniversity}
                    citizenshipCode={planner.citizenshipCode}
                    stipendType={planner.stipendType}
                    durationMonths={Number(planner.durationMonths) || 1}
                    result={result}
                    displayCurrency={displayCurrency}
                    formatMoney={formatMoney}
                    liveRates={liveRates}
                    onApplyStipend={(amt, curr) => {
                      updatePlanner({ stipendAmount: amt, inputCurrency: curr });
                      showToast(`Applied break-even target: ${curr} ${amt.toLocaleString()}/mo`);
                    }}
                  />

                  {/* Upfront Day-1 Cash (NO TENTATIVE AIRFARE) + Daily Pocket Budget */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-[#6B726D] flex items-center gap-1.5">
                          <Wallet className="w-4 h-4 text-[#B4532A]" />
                          Day-1 Cash Needed (Excl. Airfare)
                        </h2>
                        <span className="text-xs font-mono font-bold text-[#0F2922]">
                          {formatMoney(result.upfront.totalDay1CashUSD)}
                        </span>
                      </div>
                      <div className="space-y-2 text-xs font-mono">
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
                        <div className="flex justify-between py-1 border-b border-[#F3F0E8]">
                          <span className="font-sans text-[#55605A]">Month-1 Buffer (~{result.upfront.firstPaydayLagDays}d lag)</span>
                          <span className="text-[#14221D]">{formatMoney(result.upfront.firstMonthBufferUSD)}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-[#F3F0E8]">
                          <span className="font-sans text-[#55605A]">Winter Gear Kit ({planner.arrivalSeason})</span>
                          <span className="text-[#14221D]">
                            {result.upfront.winterGearUSD === 0 ? '0' : formatMoney(result.upfront.winterGearUSD)}
                          </span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="font-sans text-[#7A756A]">International Airfare</span>
                          <span className="font-sans text-[11px] font-semibold text-[#6B726D]">
                            {result.upfront.flightsCoveredByUni ? 'Covered by Program' : 'Excluded (tentative)'}
                          </span>
                        </div>
                      </div>
                      <p className="text-[11px] text-[#6B726D] leading-relaxed pt-1 border-t border-[#F3F0E8]">
                        {result.upfront.depositNote}
                      </p>
                    </div>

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

                  {/* Full Itemized Ledger */}
                  <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-[#0F2922]">Itemized Monthly &amp; {planner.durationMonths}-Month Ledger</h2>
                      <span className="text-xs font-mono text-[#6B726D]">
                        Local gross: {selectedCountry.symbol}{Math.round(result.grossMonthlyLocal).toLocaleString()}/mo
                      </span>
                    </div>
                    <StipendAllocationBar result={result} formatMoney={formatMoney} />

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
                          {result.monthlySocialSecUSD > 0 && (
                            <tr>
                              <td className="py-2.5 font-sans text-[#55605A]">Mandatory Social Security ({result.effectiveSocialSecRate.toFixed(1)}%)</td>
                              <td className="py-2.5 text-right text-[#9F2B2B]">-{formatMoney(result.monthlySocialSecUSD)}</td>
                              <td className="py-2.5 text-right text-[#9F2B2B]">-{formatMoney(result.totals.totalSocialSecUSD)}</td>
                            </tr>
                          )}
                          <tr>
                            <td className="py-2.5 font-sans text-[#55605A]">
                              Accommodation ({planner.housingTier === 'provided' ? 'Free Institute' : planner.housingTier === 'subsidized' ? 'Subsidized Uni Dorm' : `Private ${planner.housingType}`})
                            </td>
                            <td className="py-2.5 text-right text-[#44504A]">{result.breakdown.rentUSD === 0 ? '0' : `-${formatMoney(result.breakdown.rentUSD)}`}</td>
                            <td className="py-2.5 text-right text-[#44504A]">{result.totals.totalRentUSD === 0 ? '0' : `-${formatMoney(result.totals.totalRentUSD)}`}</td>
                          </tr>
                          <tr>
                            <td className="py-2.5 font-sans text-[#55605A]">Utilities ({result.seasonality.seasonalUtilityLabel})</td>
                            <td className="py-2.5 text-right text-[#44504A]">{result.breakdown.utilitiesUSD === 0 ? '0' : `-${formatMoney(result.breakdown.utilitiesUSD)}`}</td>
                            <td className="py-2.5 text-right text-[#44504A]">{result.totals.totalUtilitiesUSD === 0 ? '0' : `-${formatMoney(result.totals.totalUtilitiesUSD)}`}</td>
                          </tr>
                          <tr>
                            <td className="py-2.5 font-sans text-[#55605A]">
                              Meals ({planner.mealPerk === 'included' ? 'Included' : planner.mealPerk === 'subsidized_mess' ? 'Subsidized Mess' : planner.foodStyle})
                            </td>
                            <td className="py-2.5 text-right text-[#44504A]">{result.breakdown.foodUSD === 0 ? '0' : `-${formatMoney(result.breakdown.foodUSD)}`}</td>
                            <td className="py-2.5 text-right text-[#44504A]">{result.totals.totalFoodUSD === 0 ? '0' : `-${formatMoney(result.totals.totalFoodUSD)}`}</td>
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
                            <td className="py-2.5 font-sans text-[#55605A]">
                              Health Insurance {result.breakdown.benchBundlesInsurance ? '(Bundled in Bench Fee)' : planner.insuranceCovered ? '(Host Sponsored)' : ''}
                            </td>
                            <td className="py-2.5 text-right text-[#44504A]">{result.breakdown.healthUSD === 0 ? '0' : `-${formatMoney(result.breakdown.healthUSD)}`}</td>
                            <td className="py-2.5 text-right text-[#44504A]">{result.totals.totalHealthUSD === 0 ? '0' : `-${formatMoney(result.totals.totalHealthUSD)}`}</td>
                          </tr>
                          {result.breakdown.benchFeeUSD > 0 && (
                            <tr>
                              <td className="py-2.5 font-sans text-[#55605A]">Institutional Bench / Visiting Student Fee</td>
                              <td className="py-2.5 text-right text-[#9F2B2B]">-{formatMoney(result.breakdown.benchFeeUSD)}</td>
                              <td className="py-2.5 text-right text-[#9F2B2B]">-{formatMoney(result.totals.totalBenchFeesUSD)}</td>
                            </tr>
                          )}
                          {result.breakdown.hiddenLocalMonthlyUSD > 0 && (
                            <tr>
                              <td className="py-2.5 font-sans text-[#55605A]">Mandatory Local Fee (e.g., GEZ / SERAFE)</td>
                              <td className="py-2.5 text-right text-[#44504A]">-{formatMoney(result.breakdown.hiddenLocalMonthlyUSD)}</td>
                              <td className="py-2.5 text-right text-[#44504A]">-{formatMoney(result.totals.totalHiddenFeesUSD)}</td>
                            </tr>
                          )}
                          <tr>
                            <td className="py-2.5 font-sans text-[#55605A]">One-Time Visa &amp; Winter Gear (Excl. Airfare)</td>
                            <td className="py-2.5 text-right text-[#8A8478]">—</td>
                            <td className="py-2.5 text-right text-[#9F2B2B]">
                              {(result.upfront.visaUSD + result.upfront.winterGearUSD) === 0 ? '0' : `-${formatMoney(result.upfront.visaUSD + result.upfront.winterGearUSD)}`}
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
                          {result.taxRefund.eligible && (
                            <tr className="bg-[#EDF5F0] font-semibold">
                              <td className="py-2.5 px-2 font-sans text-[#14533C] rounded-l-lg">
                                Est. Net Including End-of-Year Tax Refund (+{formatMoney(result.taxRefund.estimatedRefundUSD)})
                              </td>
                              <td className="py-2.5 text-right text-[#14533C]">—</td>
                              <td className="py-2.5 px-2 text-right text-[#14533C] rounded-r-lg">
                                {formatMoney(result.totals.totalNetIncludingRefundUSD)}
                              </td>
                            </tr>
                          )}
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

              {/* ==================== TAB 2: LIVING, SEASONALITY, WINTER GEAR, SIM & TRANSIT ==================== */}
              {activeTab === 'living' && (
                <div className="space-y-4">
                  {/* City-Specific Seasonality & Winter Gear Kit Card */}
                  <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-[#0F2922] flex items-center gap-2">
                        {result.seasonality.climateZone === 'hot_tropical' || result.seasonality.climateZone === 'mild'
                          ? <Sun className="w-4 h-4 text-[#B4532A]" />
                          : <Snowflake className="w-4 h-4 text-[#14533C]" />}
                        City Climate &amp; Seasonal Gear ({selectedCity.name})
                      </h2>
                      <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-[#FAF8F4] border border-[#E4DFD3] text-[#44504A] capitalize">
                        Climate: {result.seasonality.climateZone.replace('_', ' ')} · {planner.arrivalSeason} arrival
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6] text-xs space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#14221D]">
                          Utility Seasonality: <span className="text-[#B4532A]">{result.seasonality.seasonalUtilityLabel}</span>
                        </span>
                        <span className="font-mono text-[#44504A]">
                          Base ${selectedCity.utilitiesUSD}/mo → Adjusted ${result.breakdown.baseUtilitiesUSD}/mo
                        </span>
                      </div>

                      {result.seasonality.recommendedWinterGearUSD > 0 ? (
                        <div className="pt-2 border-t border-[#E7E2D6] space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[#0F2922]">
                              One-Time Winter Clothing Kit ({result.seasonality.warmOriginToColdDest ? `Essential for ${activeOrigin.name} → ${selectedCity.name}` : 'Recommended'}):
                              {' '}<span className="font-mono">{formatMoney(result.seasonality.winterGearOutOfPocketUSD)}</span>
                            </span>
                            <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-[#14533C]">
                              <input
                                type="checkbox"
                                checked={planner.ownsWinterGear}
                                onChange={(e) => updatePlanner({ ownsWinterGear: e.target.checked })}
                                className="w-3.5 h-3.5 accent-[#0F2922]"
                              />
                              <span>I already own winter gear ($0)</span>
                            </label>
                          </div>

                          {!planner.ownsWinterGear && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                              {result.seasonality.winterGearItems.map((g, i) => (
                                <div key={i} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white border border-[#EAE5DA]">
                                  <span className="text-[#44504A]">{g.item}</span>
                                  <span className="font-mono font-semibold text-[#14221D]">{formatMoney(g.usd)}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-[#5A655F]">
                          No heavy winter gear purchase required for a <strong>{planner.arrivalSeason}</strong> arrival in {selectedCity.name} ($0 one-time gear cost).
                        </p>
                      )}
                    </div>
                  </div>

                  {/* City Municipal Registration & Local Housing Law Card */}
                  {result.cityPolicy && (
                    <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-sm font-bold text-[#0F2922] flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-[#14533C]" />
                          Local City &amp; Municipal Policy ({selectedCity.name}, {selectedCountry.name})
                        </h2>
                        {result.cityPolicy.hasCitySpecificLaw && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#EDF5F0] text-[#14533C] border border-[#C6E0D1]">
                            City-Specific Law Verified
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                        <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6] space-y-1">
                          <div className="font-bold text-[#0F2922]">Municipal Registration</div>
                          <p className="text-[11px] text-[#4B5751] leading-relaxed">{result.cityPolicy.registrationRule}</p>
                        </div>
                        <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6] space-y-1">
                          <div className="font-bold text-[#0F2922]">Local Rent &amp; Broker Law</div>
                          <p className="text-[11px] text-[#4B5751] leading-relaxed">{result.cityPolicy.housingLaw}</p>
                        </div>
                        <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6] space-y-1">
                          <div className="font-bold text-[#0F2922]">On-the-Ground Local Tip</div>
                          <p className="text-[11px] text-[#4B5751] leading-relaxed">{result.cityPolicy.localTip}</p>
                        </div>
                      </div>
                    </div>
                  )}

                                    {/* Hidden Fees & Insider Alerts */}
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
                          {selectedUniversity?.transit?.internalShuttle || `City-level model for ${selectedCity.name}. Check host department for internal shuttles.`}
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

                  {/* Fooding Style, Utilities & Telecom */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-4">
                      <div>
                        <label className="text-xs font-bold text-[#0F2922] flex items-center gap-1.5 mb-2">
                          <Utensils className="w-3.5 h-3.5 text-[#14533C]" />
                          Self-Funded Fooding Style (Base: ${selectedCity.foodUSD}/mo)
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
                              disabled={planner.mealPerk !== 'self_funded'}
                              onClick={() => updatePlanner({ foodStyle: opt.id })}
                              className={`py-2 px-2 rounded-xl border text-center transition-colors disabled:opacity-45 ${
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
                          <span className="text-[#44504A]">Utilities included in rent (~${result.breakdown.baseUtilitiesUSD}/mo)</span>
                          <input
                            type="checkbox"
                            disabled={planner.housingTier !== 'private'}
                            checked={planner.housingTier !== 'private' || planner.utilitiesIncluded}
                            onChange={(e) => updatePlanner({ utilitiesIncluded: e.target.checked })}
                            className="w-4 h-4 accent-[#0F2922]"
                          />
                        </label>
                        <label className="flex items-center justify-between cursor-pointer">
                          <span className="text-[#44504A] flex items-center gap-1.5">
                            <HeartPulse className="w-3.5 h-3.5 text-[#B4532A]" />
                            Include Local Health Insurance (~${selectedCity.healthInsUSD}/mo)
                          </span>
                          <input
                            type="checkbox"
                            disabled={planner.insuranceCovered || result.breakdown.benchBundlesInsurance}
                            checked={!planner.insuranceCovered && !result.breakdown.benchBundlesInsurance && planner.includeHealthInsurance}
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
                            onChange={(e) => updatePlanner({ customTelecomUSD: e.target.value }, { group: 'customSim' })}
                            className="w-28 sm:w-24 px-2.5 py-1 bg-[#FAF8F4] border border-[#DED8CA] rounded-lg text-base sm:text-xs font-mono text-[#14221D]"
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

              {/* ==================== TAB 3: VISA, EMBASSY PROOF-OF-FUNDS & TAX REFUND ==================== */}
              {activeTab === 'visa' && (
                <div className="space-y-4">
                  {/* Bilateral Corridor, Sovereign Override & City Municipal Policy */}
                  <BilateralPolicyCard
                    bilateral={result.bilateral}
                    origin={activeOrigin}
                    country={selectedCountry}
                    city={selectedCity}
                    university={selectedUniversity}
                  />

                  {/* Corridor Eligibility, Sovereignty & Exception Dossier */}
                  {result.corridorPolicy && (
                    <div className={`border rounded-2xl p-5 shadow-xs space-y-3.5 ${
                      result.corridorPolicy.tier === 'RESTRICTED'
                        ? 'bg-[#FFFBFB] border-[#E7B8B8]'
                        : result.corridorPolicy.tier === 'SCREENING'
                          ? 'bg-[#FFFDF8] border-[#EBD2A7]'
                          : result.corridorPolicy.tier === 'FAST_TRACK'
                            ? 'bg-[#FAFDFB] border-[#B8D8C6]'
                            : 'bg-white/95 border-[#DED8CA]'
                    }`}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-mono text-[#6B726D]">
                            Individual Case Policy: [{activeOrigin.code}] {activeOrigin.name} → {selectedUniversity ? selectedUniversity.shortName : selectedCity.name} ({selectedCountry.code})
                          </div>
                          <h2 className="text-sm font-bold text-[#0F2922] mt-0.5 flex items-center gap-2">
                            <ShieldAlert className={`w-4 h-4 shrink-0 ${
                              result.corridorPolicy.tier === 'RESTRICTED'
                                ? 'text-[#9F2B2B]'
                                : result.corridorPolicy.tier === 'SCREENING'
                                  ? 'text-[#9A5B13]'
                                  : 'text-[#14533C]'
                            }`} />
                            {result.corridorPolicy.headline}
                          </h2>
                        </div>
                        <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border shrink-0 ${
                          result.corridorPolicy.tier === 'RESTRICTED'
                            ? 'bg-[#FDF2F2] text-[#9F2B2B] border-[#E7B8B8]'
                            : result.corridorPolicy.tier === 'SCREENING'
                              ? 'bg-[#FDF6EA] text-[#9A5B13] border-[#EBD2A7]'
                              : result.corridorPolicy.tier === 'FAST_TRACK'
                                ? 'bg-[#EDF5F0] text-[#14533C] border-[#B8D8C6]'
                                : 'bg-[#FAF8F4] text-[#44504A] border-[#E4DFD3]'
                        }`}>
                          {result.corridorPolicy.badgeLabel}
                        </span>
                      </div>

                      <div className="p-3.5 rounded-xl bg-white/80 border border-[#E7E2D6] text-xs text-[#2D3833] leading-relaxed">
                        <strong className="text-[#0F2922]">Normal Policy &amp; Exceptions: </strong>
                        {result.corridorPolicy.normalVsExceptionNote}
                      </div>

                      <div className="grid grid-cols-1 gap-2">
                        {result.corridorPolicy.gateChecks.map((gc, idx) => (
                          <div key={idx} className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6] flex items-start justify-between gap-3 text-xs">
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#EFECE4] text-[#44504A]">
                                  {gc.gate}
                                </span>
                                <span className="font-bold text-[#14221D]">{gc.title}</span>
                              </div>
                              <p className="text-[11px] text-[#4B5751] leading-relaxed">{gc.detail}</p>
                            </div>
                            <span className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              gc.status === 'RESTRICTED'
                                ? 'bg-[#FDF2F2] text-[#9F2B2B]'
                                : gc.status === 'CAUTION'
                                  ? 'bg-[#FDF6EA] text-[#9A5B13]'
                                  : gc.status === 'PASS'
                                    ? 'bg-[#EDF5F0] text-[#14533C]'
                                    : 'bg-[#EFECE4] text-[#44504A]'
                            }`}>
                              {gc.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                                    {/* Embassy Proof-of-Funds / Blocked Account Gap Checker */}
                  {result.proofOfFunds && (
                    <div className={`border rounded-2xl p-5 shadow-xs space-y-3.5 ${
                      result.proofOfFunds.passes
                        ? 'bg-white/95 border-[#B8D8C6]'
                        : 'bg-[#FFFDF9] border-[#EBD2A7]'
                    }`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-sm font-bold text-[#0F2922] flex items-center gap-2">
                            <Landmark className="w-4 h-4 text-[#B4532A]" />
                            Embassy Proof-of-Funds / Blocked Account Checker (2026)
                          </h2>
                          <p className="text-[11px] text-[#6B726D] mt-0.5">
                            {result.proofOfFunds.mechanism}
                          </p>
                        </div>
                        <span className={`text-xs font-bold px-3 py-1 rounded-full ${
                          result.proofOfFunds.passes
                            ? 'bg-[#EDF5F0] text-[#14533C] border border-[#B8D8C6]'
                            : 'bg-[#FDF2F2] text-[#9F2B2B] border border-[#E7B8B8]'
                        }`}>
                          {result.proofOfFunds.isExempt
                            ? 'EXEMPT — No Visa Funds Proof Needed'
                            : result.proofOfFunds.passes
                              ? 'PASS — Stipend Satisfies Embassy Floor'
                              : `GAP: Show ${formatMoney(result.proofOfFunds.gapTotalUSD)} Extra`}
                        </span>
                      </div>

                      {/* Progress Bar */}
                      {!result.proofOfFunds.isExempt && (
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-[11px] font-mono text-[#55605A]">
                            <span>Offer Coverage ({result.proofOfFunds.evaluatedBasis || 'stipend'})</span>
                            <span className="font-bold">{Math.round(result.proofOfFunds.stipendCoversPct)}%</span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-[#EFECE4] overflow-hidden">
                            <div
                              style={{ width: `${Math.min(100, result.proofOfFunds.stipendCoversPct)}%` }}
                              className={`h-full rounded-full transition-all ${
                                result.proofOfFunds.passes ? 'bg-[#14533C]' : 'bg-[#E07A47]'
                              }`}
                            />
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                          <div className="text-[#6B726D]">Embassy Monthly Floor</div>
                          <div className="text-base font-bold font-mono text-[#0F2922] mt-0.5">
                            {formatMoney(result.proofOfFunds.requiredMonthlyUSD)}/mo
                          </div>
                          <div className="text-[10px] font-mono text-[#7A756A]">
                            {result.proofOfFunds.currency} {Math.round(result.proofOfFunds.requiredMonthlyLocal).toLocaleString()}/mo
                            {result.proofOfFunds.housingDiscountApplied ? ' (free housing discount!)' : ''}
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                          <div className="text-[#6B726D]">Total Required ({result.proofOfFunds.cappedMonths}m cap)</div>
                          <div className="text-base font-bold font-mono text-[#0F2922] mt-0.5">
                            {formatMoney(result.proofOfFunds.requiredTotalUSD)}
                          </div>
                          <div className="text-[10px] font-mono text-[#7A756A]">
                            {result.proofOfFunds.currency} {Math.round(result.proofOfFunds.requiredTotalLocal).toLocaleString()} total
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
                          <div className="text-[#6B726D]">Personal Bank / Blocked Gap</div>
                          <div className={`text-base font-bold font-mono mt-0.5 ${result.proofOfFunds.gapTotalUSD <= 1 ? 'text-[#14533C]' : 'text-[#9F2B2B]'}`}>
                            {result.proofOfFunds.gapTotalUSD <= 1 ? '0 (Covered)' : formatMoney(result.proofOfFunds.gapTotalUSD)}
                          </div>
                          <div className="text-[10px] text-[#7A756A]">
                            {result.proofOfFunds.gapTotalUSD <= 1 ? 'No blocked-account top-up needed' : 'Hold in bank/Sperrkonto before interview'}
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-[#44504A] leading-relaxed">
                        {result.proofOfFunds.notes}
                      </p>
                    </div>
                  )}

                  {/* Active Visa Track */}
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

                  {/* Legal Part-Time Work Guardrails & Spouse Work Authorization */}
                  <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#6B726D] flex items-center gap-1.5">
                        <Briefcase className="w-4 h-4 text-[#14533C]" />
                        Legal Part-Time Work &amp; Spouse Work Rights ({selectedCountry.name})
                      </h3>
                      <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-[#FAF8F4] border border-[#E4DFD3] text-[#44504A]">
                        {planner.accompanyingSpouse ? 'Couple Mode Active' : 'Solo Visa Guardrail'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6] space-y-1">
                        <div className="font-bold text-[#0F2922]">Short-Stay Work Limit</div>
                        <p className="text-[11px] text-[#4B5751] leading-relaxed">{result.workRights.shortTerm}</p>
                      </div>
                      <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6] space-y-1">
                        <div className="font-bold text-[#0F2922]">Long-Stay Work Limit</div>
                        <p className="text-[11px] text-[#4B5751] leading-relaxed">{result.workRights.longTerm}</p>
                      </div>
                      <div className="p-3 rounded-xl bg-[#EDF5F0]/70 border border-[#C6E0D1] space-y-1">
                        <div className="font-bold text-[#14533C]">Spouse / Partner Work Rights</div>
                        <p className="text-[11px] text-[#2D473B] leading-relaxed">{result.workRights.spouseRights}</p>
                      </div>
                    </div>

                    {planner.accompanyingSpouse && result.spousePolicy?.notes && (
                      <div className="p-3 rounded-xl bg-[#FDF6EA] border border-[#EBD2A7] text-[11px] text-[#7C450B] leading-relaxed">
                        <strong>Dependent / Spouse Relocation Note:</strong> {result.spousePolicy.notes}
                      </div>
                    )}
                  </div>

                                    {/* Statutory Tax Rule + End-of-Year Tax Refund Estimator */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#6B726D] flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-[#14533C]" /> Statutory Tax Rule
                        </h3>
                        <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                          result.monthlyTaxUSD === 0
                            ? 'bg-[#EDF5F0] text-[#14533C] border border-[#B8D8C6]'
                            : 'bg-[#FDF6EA] text-[#9A5B13] border border-[#EBD2A7]'
                        }`}>
                          {result.effectiveTaxRate === 0 ? '0% Tax' : `${result.effectiveTaxRate.toFixed(1)}% Eff.`}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-[#0F2922]">{result.taxStatusBadge}</div>
                      <p className="text-xs text-[#44504A] leading-relaxed">{result.taxExplanation}</p>
                      {result.socialSecLabel && (
                        <div className="text-[11px] text-[#2D3833] bg-[#FAF8F4] border border-[#E4DFD3] rounded-xl p-2.5 space-y-0.5">
                          <div className="font-semibold text-[#0F2922]">Social Security / Payroll: {result.socialSecLabel}</div>
                          {result.socialSecNote && <p className="text-[#55605A]">{result.socialSecNote}</p>}
                        </div>
                      )}
                      {result.treatyNote && (
                        <p className="text-xs text-[#14221D] bg-[#FAF8F4] border border-[#E4DFD3] rounded-xl p-2.5">
                          <strong>Tax Treaty ({activeOrigin.name} → {selectedCountry.name}):</strong> {result.treatyNote}
                        </p>
                      )}
                    </div>

                    <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#6B726D] flex items-center gap-1.5">
                          <ReceiptText className="w-4 h-4 text-[#B4532A]" /> End-of-Year Tax Refund Estimator
                        </h3>
                        <span className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-full ${
                          result.taxRefund.eligible
                            ? 'bg-[#EDF5F0] text-[#14533C] border border-[#B8D8C6]'
                            : 'bg-[#FAF8F4] text-[#6B726D] border border-[#E4DFD3]'
                        }`}>
                          {result.taxRefund.eligible
                            ? `+${formatMoney(result.taxRefund.estimatedRefundUSD)} Est. Refund`
                            : '0 Refund'}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-[#0F2922]">{result.taxRefund.status}</div>
                      <p className="text-xs text-[#44504A] leading-relaxed">{result.taxRefund.note}</p>
                      <div className="text-[11px] font-mono text-[#6B726D] pt-1 border-t border-[#EFECE4]">
                        Filing Form: <strong className="text-[#14221D]">{result.taxRefund.form}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ==================== TAB 4: TIMELINE & FELLOWSHIPS ==================== */}
              {activeTab === 'timeline' && (
                <TimelineAndFellowshipsTab
                  country={selectedCountry}
                  university={selectedUniversity}
                  origin={activeOrigin}
                  durationMonths={Number(planner.durationMonths) || 1}
                  timelineSteps={result.timelineSteps}
                />
              )}

                            {/* ==================== TAB 4: OFFICIAL SOURCES ==================== */}
              {activeTab === 'sources' && (
                <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE4] pb-3">
                    <div>
                      <h2 className="text-sm font-bold text-[#0F2922] flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#14533C]" />
                        Verified Official Sources &amp; Policy Documents
                      </h2>
                      <p className="text-xs text-[#6B726D] mt-0.5">
                        Direct government, tax authority, proof-of-funds, immigration, and university references backing {selectedCountry.name}.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-[#FAF8F4] text-[#55605A] border border-[#E4DFD3]">
                        Verified {result.policyMeta.lastVerified}
                      </span>
                      <a
                        href={buildPolicyReportUrl({
                          university: selectedUniversity,
                          country: selectedCountry,
                          city: selectedCity,
                          origin: activeOrigin,
                          durationMonths: planner.durationMonths,
                          visaName: result.visaInfo.visaName,
                          policyVersion: POLICIES_DATA.version
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FDF6EA] hover:bg-[#F8EAD2] border border-[#EBD2A7] text-[11px] font-semibold text-[#9A5B13] transition-colors"
                      >
                        <Flag className="w-3 h-3" /> Report Outdated Policy
                      </a>
                    </div>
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

      {/* Switch Destination Modal (Portalized into document.body — zero backdrop-filter clipping!) */}
      {switchModalOpen && createPortal(
        <div
          className="no-print fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-6 bg-[#0F1E19]/55 backdrop-blur-[3px] modal-backdrop-anim"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSwitchModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Switch Research Destination"
            className="w-full sm:max-w-4xl bg-white border-t sm:border border-[#D8D1C1] rounded-t-2xl sm:rounded-2xl shadow-[0_24px_70px_rgba(15,30,25,0.28)] overflow-hidden flex flex-col max-h-[90dvh] sm:max-h-[88dvh] modal-panel-anim safe-pb sm:pb-0"
          >
            <div className="px-5 py-3.5 bg-[#FAF8F4] border-b border-[#E7E2D6] flex items-center justify-between shrink-0">
              <div>
                <div className="text-sm font-bold text-[#0F2922]">Switch Research Destination</div>
                <div className="text-[11px] text-[#6B726D]">Search {UNIVERSITIES.length} flagship universities or browse the 3-column Country → City → Institute Atlas</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden sm:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#EFECE4] text-[#6B726D]">ESC</span>
                <button
                  type="button"
                  onClick={() => setSwitchModalOpen(false)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-[#6B726D] hover:text-[#14221D] hover:bg-[#EAE5DA] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-5 overflow-y-auto">
              <DestinationExplorer
                onSelectUniversity={handleSelectUniversity}
                onSelectCityCustom={handleSelectCityCustom}
                autoFocusSearch
                listHeight={320}
              />
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Toast */}
      {toast && (
        <div className="no-print fixed bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-3 sm:inset-x-auto sm:right-5 sm:max-w-md z-[90] bg-[#0F2922] text-[#F4F1EA] px-4 py-3 rounded-xl shadow-2xl border border-[#24473D] flex items-center justify-between gap-3 text-xs">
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
      <footer className="no-print relative z-10 border-t border-[#DED8CA] bg-[#F4F1EA]/90 pt-4 safe-pb sm:pb-4 px-4 sm:px-6 text-[11px] text-[#6B726D]">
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
