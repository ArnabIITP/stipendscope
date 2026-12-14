import COUNTRIES from '../data/countries.json';
import VISA_DATA from '../data/visas.json';
import CURRENCY_DATA from '../data/currencies.json';
import ORIGINS_DATA from '../data/origins.json';
import POLICIES_DATA from '../data/policies.json';

const VISA_RULES = VISA_DATA.visaRules;
const WORLD_CURRENCIES = CURRENCY_DATA.currencies;
const ORIGINS = ORIGINS_DATA.origins;
const FLIGHT_MATRIX = ORIGINS_DATA.flightMatrixUSD;
const DEST_REGION_MAP = ORIGINS_DATA.destRegionMap;
const COUNTRY_POLICIES = POLICIES_DATA.countryPolicies;
const UNIVERSITY_POLICIES = POLICIES_DATA.universityPolicies;
const GLOBAL_SOURCES = POLICIES_DATA.globalSources;

const EU_DESTS = new Set(['DE', 'FR', 'NL', 'SE', 'DK', 'NO', 'FI', 'BE', 'AT', 'IE', 'IT', 'ES', 'LU', 'CH']);

export function getOriginByCode(code) {
  return ORIGINS.find(o => o.code === code) || ORIGINS.find(o => o.code === 'IN') || ORIGINS[0];
}

export function getUsdRate(currencyCode, countryObj, liveRates) {
  if (currencyCode === 'USD') return 1.0;
  if (liveRates && liveRates[currencyCode]) return liveRates[currencyCode];
  const worldCurr = WORLD_CURRENCIES.find(c => c.code === currencyCode);
  if (worldCurr) return worldCurr.usdRate;
  if (countryObj && countryObj.currency === currencyCode) return countryObj.usdRate;
  const found = COUNTRIES.find(c => c.currency === currencyCode);
  if (found) return found.usdRate;
  return 1.0;
}

export function getCurrencyMeta(code) {
  return WORLD_CURRENCIES.find(c => c.code === code) || { code, name: code, symbol: code + ' ', usdRate: 1.0 };
}

export function calculateStipendModel({
  country,
  city,
  university,
  citizenshipCode,
  stipendMonthlyInput,
  inputCurrency,
  stipendType,
  durationMonths,
  housingProvided,
  housingType,
  customRentMonthlyUSD,
  utilitiesIncluded,
  foodStyle,
  transitMode,
  includeHealthInsurance,
  customTelecomUSD,
  liveRates
}) {
  const origin = getOriginByCode(citizenshipCode);
  const countryPolicy = COUNTRY_POLICIES[country.code] || {
    lastVerified: '2026-12',
    depositMonths: 1.5,
    depositNote: 'Standard 1–2 months refundable rental security deposit.',
    firstPaydayLagDays: 30,
    hiddenMandatoryMonthlyUSD: 0,
    hiddenFeeSummary: 'Confirm local registration and university student fees.',
    sources: []
  };
  const uniPolicy = university ? (UNIVERSITY_POLICIES[university.id] || null) : null;

  const inputUsdRate = getUsdRate(inputCurrency, country, liveRates);
  const localUsdRate = getUsdRate(country.currency, country, liveRates);

  const grossMonthlyUSD = (Number(stipendMonthlyInput) || 0) * inputUsdRate;
  const grossMonthlyLocal = localUsdRate > 0 ? grossMonthlyUSD / localUsdRate : 0;
  const annualizedLocal = grossMonthlyLocal * 12;

  let effectiveType = stipendType;
  if (effectiveType === 'auto') {
    effectiveType = university?.stipendType || 'scholarship';
  }

  let annualTaxLocal = 0;
  let taxStatusBadge = '';
  let taxExplanation = country.stipendTaxRule;
  let treatyNote = country.treatyExemption?.[origin.code]?.note || null;

  if (effectiveType === 'international_org' || university?.id === 'cern') {
    annualTaxLocal = 0;
    taxStatusBadge = '0% Tax — International Organization Privilege (CERN)';
    taxExplanation = 'CERN and treaty-backed international organizations grant full exemption from Swiss and French national income taxation on subsistence allowances.';
  } else if (country.taxModel === 'zero_tax') {
    annualTaxLocal = 0;
    taxStatusBadge = '0% Tax — Zero Personal Income Tax Jurisdiction';
  } else if (
    effectiveType === 'scholarship' &&
    ['CA', 'CH', 'GB', 'DE', 'FR', 'SE', 'DK', 'NO', 'FI', 'BE', 'AT', 'IE', 'IT', 'ES', 'SG', 'JP', 'KR', 'CN', 'TW', 'AU', 'NZ', 'IN', 'RU'].includes(country.code)
  ) {
    if (country.code === 'FI' && annualizedLocal > 26671) {
      annualTaxLocal = computeProgressive(annualizedLocal - 26671, country.federalBracketsAnnual);
      taxStatusBadge = 'Exempt up to €26,671/yr (Excess Taxed)';
    } else if (country.code === 'FR' && annualizedLocal > 21600) {
      annualTaxLocal = computeProgressive(annualizedLocal - 21600, country.federalBracketsAnnual);
      taxStatusBadge = 'Exempt up to SMIC Cap (Excess Taxed)';
    } else {
      annualTaxLocal = 0;
      taxStatusBadge = '0% Tax — Exempt Academic Scholarship / Fellowship';
    }
  } else {
    let taxableLocal = annualizedLocal;
    const treatyExempt = country.treatyExemption?.[origin.code]?.exemptAnnual || 0;
    if (treatyExempt > 0) {
      taxableLocal = Math.max(0, taxableLocal - treatyExempt);
    }

    if (country.taxModel === 'flat_nonresident') {
      let rate = country.flatRate || 0;
      if (country.code === 'RU' && durationMonths >= 7) {
        rate = 0.13;
        taxStatusBadge = '13% Tax Resident NDFL Rate (≥183 Days)';
      } else if (country.code === 'SG' && durationMonths >= 7) {
        rate = annualizedLocal <= 20000 ? 0 : 0.035;
        taxStatusBadge = 'Resident Progressive Rate (≥183 Days — 0% up to S$20k)';
      } else {
        taxStatusBadge = `${(rate * 100).toFixed(1)}% Flat Non-Resident Withholding`;
      }
      annualTaxLocal = taxableLocal * rate;
    } else {
      const deduction = country.standardDeductionAnnual || 0;
      const netTaxable = Math.max(0, taxableLocal - deduction);
      const fedTax = computeProgressive(netTaxable, country.federalBracketsAnnual || []);
      const stateTax = netTaxable * (city.stateTaxRate || 0);
      annualTaxLocal = fedTax + stateTax;

      if (country.code === 'US' && effectiveType === 'scholarship') {
        const usTaxable = Math.max(0, annualizedLocal - treatyExempt);
        annualTaxLocal = usTaxable * (0.14 + (city.stateTaxRate || 0));
        taxStatusBadge = `14% Fed + ${(city.stateTaxRate * 100).toFixed(1)}% State (US Non-Resident Stipend)`;
      } else {
        const effPct = annualizedLocal > 0 ? (annualTaxLocal / annualizedLocal) * 100 : 0;
        taxStatusBadge = effPct === 0
          ? '0% Effective Tax (Below Tax-Free Threshold)'
          : `${effPct.toFixed(1)}% Effective Progressive Tax`;
      }
    }
  }

  const monthlyTaxLocal = annualTaxLocal / 12;
  const monthlyTaxUSD = monthlyTaxLocal * localUsdRate;
  const effectiveTaxRate = grossMonthlyUSD > 0 ? (monthlyTaxUSD / grossMonthlyUSD) * 100 : 0;
  const netAfterTaxMonthlyUSD = Math.max(0, grossMonthlyUSD - monthlyTaxUSD);

  // 1. Accommodation & Utilities
  const defaultRentUSD = housingType === 'studio' ? city.rentStudioUSD : city.rentSharedUSD;
  const monthlyRentUSD = housingProvided
    ? 0
    : (customRentMonthlyUSD !== '' && customRentMonthlyUSD !== null && !Number.isNaN(Number(customRentMonthlyUSD))
        ? Number(customRentMonthlyUSD)
        : defaultRentUSD);

  const monthlyUtilitiesUSD = (housingProvided || utilitiesIncluded) ? 0 : (city.utilitiesUSD || 0);

  // 2. Fooding
  const foodMultiplier = foodStyle === 'frugal' ? 0.8 : foodStyle === 'dining' ? 1.45 : 1.0;
  const monthlyFoodUSD = Math.round((city.foodUSD || 0) * foodMultiplier);

  // 3. Mobile SIM Recharge
  const defaultTelecomUSD = country.telecom?.usdMonthly || 15;
  const monthlyTelecomUSD = (customTelecomUSD !== '' && customTelecomUSD !== null && !Number.isNaN(Number(customTelecomUSD)))
    ? Number(customTelecomUSD)
    : defaultTelecomUSD;

  // 4. External Public Transport
  const studentTransitUSD = university?.transit?.studentPassMonthlyUSD ?? Math.round((city.transitUSD || 0) * 0.8);
  const standardTransitUSD = city.transitUSD || 0;
  const monthlyTransitUSD = transitMode === 'campus_only'
    ? 0
    : transitMode === 'student_pass'
      ? studentTransitUSD
      : standardTransitUSD;

  // 5. Health Insurance
  const monthlyHealthUSD = includeHealthInsurance ? (city.healthInsUSD || 0) : 0;

  // 6. Mandatory Hidden Local / University Fees (e.g., Germany GEZ €18.36/mo split, NUS MSF, Swiss SERAFE)
  const hiddenLocalMonthlyUSD = housingProvided ? 0 : (countryPolicy.hiddenMandatoryMonthlyUSD || 0);
  const uniMandatoryMonthlyUSD = uniPolicy?.mandatoryUniFeeMonthlyUSD || 0;
  const monthlyMiscAndFeesUSD = hiddenLocalMonthlyUSD + uniMandatoryMonthlyUSD;

  const totalMonthlyLivingExpensesUSD =
    monthlyRentUSD +
    monthlyUtilitiesUSD +
    monthlyFoodUSD +
    monthlyTelecomUSD +
    monthlyTransitUSD +
    monthlyHealthUSD +
    monthlyMiscAndFeesUSD;

  const monthlyNetSavingsUSD = netAfterTaxMonthlyUSD - totalMonthlyLivingExpensesUSD;

  // Daily & Weekly Pocket Budget Breakdown (Real Day-to-Day Feel!)
  const dailyFoodUSD = monthlyFoodUSD / 30;
  const dailyBreakfastUSD = dailyFoodUSD * 0.22;
  const dailyLunchUSD = dailyFoodUSD * 0.38;
  const dailyDinnerUSD = dailyFoodUSD * 0.40;
  const dailyCommuteUSD = monthlyTransitUSD / 30;
  const dailyMiscUSD = (monthlyTelecomUSD + monthlyMiscAndFeesUSD + (city.foodUSD * 0.12)) / 30;
  const totalDailyPocketUSD = dailyFoodUSD + dailyCommuteUSD + dailyMiscUSD;
  const weeklyGroceriesUSD = (monthlyFoodUSD / 4.33);

  // Visa breakdown (All 198 Origins -> 29 Destinations, Duration-Aware!)
  const visaInfo = getVisaBreakdown(origin, country.code, durationMonths, effectiveType, uniPolicy);

  // Upfront "Day-1 Cash Needed Before First Paycheck" Calculator
  const originRegion = origin.region || 'SA';
  const destRegion = DEST_REGION_MAP[country.code] || 'EU';
  const rawFlightUSD = origin.code === country.code ? 80 : (FLIGHT_MATRIX[originRegion]?.[destRegion] || 850);
  const flightsCoveredByUni = Boolean(uniPolicy?.flightsCovered);
  const visaCoveredByUni = Boolean(uniPolicy?.visaCovered);

  const upfrontFlightUSD = flightsCoveredByUni ? 0 : rawFlightUSD;
  const upfrontVisaUSD = visaCoveredByUni ? 0 : visaInfo.totalFeeUSD;
  const depositMonths = housingProvided ? 0 : (countryPolicy.depositMonths || 1.5);
  const upfrontDepositUSD = Math.round(monthlyRentUSD * depositMonths);
  // First-month survival cash before first stipend disbursement (CERN summer gets Day-1 advance)
  const firstMonthBufferUSD = university?.id === 'cern'
    ? Math.round((monthlyFoodUSD + monthlyTransitUSD) * 0.35)
    : Math.round(monthlyFoodUSD + monthlyTransitUSD + monthlyTelecomUSD + (housingProvided ? 0 : monthlyRentUSD));
  const totalDay1CashUSD = upfrontFlightUSD + upfrontVisaUSD + upfrontDepositUSD + firstMonthBufferUSD;

  // Purchasing Power Parity (PPP) Analytics
  const destPpp = country.pppIndex || 80;
  const homePpp = origin.pppIndex || 27;
  const costMultiplierVsHome = destPpp / homePpp;
  const stipendInPppIntlUSD = grossMonthlyUSD * (100 / destPpp);
  const savingsHomeEquivalentUSD = monthlyNetSavingsUSD * (100 / homePpp);
  const stipendAdequacyRatio = totalMonthlyLivingExpensesUSD > 0
    ? netAfterTaxMonthlyUSD / totalMonthlyLivingExpensesUSD
    : 9.99;

  // Totals over Stay Duration
  const totalGrossUSD = grossMonthlyUSD * durationMonths;
  const totalTaxUSD = monthlyTaxUSD * durationMonths;
  const totalRentUSD = monthlyRentUSD * durationMonths;
  const totalUtilitiesUSD = monthlyUtilitiesUSD * durationMonths;
  const totalFoodUSD = monthlyFoodUSD * durationMonths;
  const totalTelecomUSD = monthlyTelecomUSD * durationMonths;
  const totalTransitUSD = monthlyTransitUSD * durationMonths;
  const totalHealthUSD = monthlyHealthUSD * durationMonths;
  const totalMiscFeesUSD = monthlyMiscAndFeesUSD * durationMonths;
  const totalAllExpensesUSD = totalMonthlyLivingExpensesUSD * durationMonths;
  const totalNetAfterEverythingUSD = (monthlyNetSavingsUSD * durationMonths) - upfrontVisaUSD;

  // Assemble Official Sources List (University -> Country -> Global)
  const sources = [];
  if (uniPolicy?.officialUrl) {
    sources.push({
      category: `${university.shortName} Official`,
      title: uniPolicy.officialLabel,
      url: uniPolicy.officialUrl
    });
  }
  if (countryPolicy.sources) {
    sources.push(...countryPolicy.sources);
  }
  sources.push(...GLOBAL_SOURCES);

  return {
    origin,
    inputCurrency,
    localCurrency: country.currency,
    localSymbol: country.symbol,
    localUsdRate,
    grossMonthlyUSD,
    grossMonthlyLocal,
    monthlyTaxUSD,
    monthlyTaxLocal,
    effectiveTaxRate,
    taxStatusBadge,
    taxExplanation,
    treatyNote,
    netAfterTaxMonthlyUSD,
    breakdown: {
      rentUSD: monthlyRentUSD,
      defaultRentUSD,
      utilitiesUSD: monthlyUtilitiesUSD,
      defaultUtilitiesUSD: city.utilitiesUSD || 0,
      foodUSD: monthlyFoodUSD,
      telecomUSD: monthlyTelecomUSD,
      transitUSD: monthlyTransitUSD,
      studentTransitUSD,
      standardTransitUSD,
      healthUSD: monthlyHealthUSD,
      hiddenLocalMonthlyUSD,
      uniMandatoryMonthlyUSD,
      monthlyMiscAndFeesUSD,
      totalMonthlyLivingExpensesUSD
    },
    daily: {
      breakfastUSD: dailyBreakfastUSD,
      lunchUSD: dailyLunchUSD,
      dinnerUSD: dailyDinnerUSD,
      commuteUSD: dailyCommuteUSD,
      miscUSD: dailyMiscUSD,
      totalDailyPocketUSD,
      weeklyGroceriesUSD
    },
    upfront: {
      flightUSD: upfrontFlightUSD,
      rawFlightUSD,
      flightsCoveredByUni,
      visaUSD: upfrontVisaUSD,
      visaCoveredByUni,
      depositMonths,
      depositUSD: upfrontDepositUSD,
      depositNote: countryPolicy.depositNote,
      firstMonthBufferUSD,
      firstPaydayLagDays: countryPolicy.firstPaydayLagDays || 30,
      totalDay1CashUSD
    },
    monthlyNetSavingsUSD,
    ppp: {
      destPpp,
      homePpp,
      homeName: origin.name,
      costMultiplierVsHome,
      stipendInPppIntlUSD,
      savingsHomeEquivalentUSD,
      stipendAdequacyRatio
    },
    visaInfo,
    policyMeta: {
      lastVerified: countryPolicy.lastVerified || '2026-12',
      hiddenFeeSummary: countryPolicy.hiddenFeeSummary,
      insiderAlerts: uniPolicy?.insiderAlerts || []
    },
    sources,
    totals: {
      durationMonths,
      totalGrossUSD,
      totalTaxUSD,
      totalRentUSD,
      totalUtilitiesUSD,
      totalFoodUSD,
      totalTelecomUSD,
      totalTransitUSD,
      totalHealthUSD,
      totalMiscFeesUSD,
      totalAllExpensesUSD,
      totalVisaUSD: upfrontVisaUSD,
      totalNetAfterEverythingUSD
    }
  };
}

function computeProgressive(taxableAmount, brackets) {
  let tax = 0;
  let prevCap = 0;
  for (const b of brackets) {
    if (taxableAmount <= prevCap) break;
    const slice = Math.min(taxableAmount, b.upTo) - prevCap;
    tax += slice * b.rate;
    prevCap = b.upTo;
  }
  return tax;
}

export function getVisaBreakdown(origin, destCountryCode, durationMonths, stipendType = 'scholarship', uniPolicy = null) {
  const citizenshipCode = origin.code;
  const visaGroup = origin.visaGroup || 'standard';

  if (citizenshipCode === destCountryCode) {
    return {
      isExempt: true,
      citizenshipImpact: 'Domestic Citizen — Zero Immigration Cost',
      visaName: 'Domestic Citizen — No Visa Required',
      govFeeUSD: 0,
      extraFeeUSD: 0,
      tbTestUSD: 0,
      extraFeeLabel: 'None',
      totalFeeUSD: 0,
      processingDays: 'Immediate',
      notes: 'You hold citizenship of the destination country; no immigration visa or residence permit fees apply.',
      shortTermMonths: null,
      altTrack: null
    };
  }

  const rule = VISA_RULES[destCountryCode];
  if (!rule) {
    return {
      isExempt: false,
      citizenshipImpact: 'Standard Consular Track',
      visaName: 'Academic / Research Visa',
      govFeeUSD: 100,
      extraFeeUSD: 0,
      tbTestUSD: 0,
      extraFeeLabel: 'Standard consular fee',
      totalFeeUSD: 100,
      processingDays: '15–30 days',
      notes: 'Consult the host university international office.',
      shortTermMonths: 3,
      altTrack: null
    };
  }

  // EU/EEA/CH Freedom of Movement into EU/CH destinations
  const isEuOrigin = visaGroup === 'eu_eea';
  if (
    (isEuOrigin && EU_DESTS.has(destCountryCode)) ||
    (rule.exemptCitizens && rule.exemptCitizens.includes(citizenshipCode))
  ) {
    return {
      isExempt: true,
      citizenshipImpact: 'EU / Bilateral Freedom of Movement',
      visaName: 'Visa-Exempt / Freedom of Movement Entry',
      govFeeUSD: 0,
      extraFeeUSD: 0,
      tbTestUSD: 0,
      extraFeeLabel: 'Local municipality registration only (if >90 days)',
      totalFeeUSD: 0,
      processingDays: 'Immediate',
      notes: `${origin.name} citizens enjoy bilateral or EU/EEA freedom-of-movement entry into ${destCountryCode} with $0 consular visa fees.`,
      shortTermMonths: rule.shortTermMonths,
      altTrack: null
    };
  }

  // Special Bilateral Override (e.g., Canadians entering US on J-1 skip $185 DS-160 stamp)
  if (rule.specialOverrides && rule.specialOverrides[citizenshipCode]) {
    const ov = rule.specialOverrides[citizenshipCode];
    return {
      isExempt: false,
      tierLabel: 'Bilateral Simplified Track',
      citizenshipImpact: 'Citizenship Advantage (Consular Fee Waived)',
      visaName: ov.visaName,
      govFeeUSD: ov.govFeeUSD,
      extraFeeUSD: ov.extraFeeUSD,
      tbTestUSD: 0,
      extraFeeLabel: ov.extraFeeLabel,
      totalFeeUSD: ov.govFeeUSD + ov.extraFeeUSD,
      processingDays: ov.processingDays,
      notes: ov.notes,
      shortTermMonths: rule.shortTermMonths,
      altTrack: null
    };
  }

  const isShort = durationMonths <= rule.shortTermMonths;

  // Check if short-term waiver / ETA applies based on origin's visaGroup (supports all 198 countries!)
  const qualifiesForShortWaiver = (() => {
    if (!isShort || stipendType === 'employment' || !rule.shortWaiverVisa) return false;
    if (rule.shortWaiverVisa.citizens?.includes(citizenshipCode)) return true;
    if (EU_DESTS.has(destCountryCode) && ['five_eyes', 'western_waiver', 'schengen_annex2'].includes(visaGroup)) return true;
    if (destCountryCode === 'GB' && ['five_eyes', 'western_waiver', 'eu_eea', 'uk_eta_only', 'schengen_annex2'].includes(visaGroup)) return true;
    if (destCountryCode === 'CA' && ['five_eyes', 'western_waiver', 'eu_eea'].includes(visaGroup)) return true;
    if (['JP', 'KR', 'TW', 'NZ'].includes(destCountryCode) && ['five_eyes', 'western_waiver', 'eu_eea'].includes(visaGroup)) return true;
    return false;
  })();

  // Always compute the opposite duration track so users can see the exact threshold split (e.g. NUS <=3m TEP vs >3m ICA STP!)
  const altTrackObj = isShort ? rule.longVisa : rule.shortVisa;
  const altTrack = altTrackObj ? {
    label: isShort ? `If staying >${rule.shortTermMonths} months` : `If staying ≤${rule.shortTermMonths} months`,
    name: altTrackObj.name,
    estFeeUSD: altTrackObj.govFeeUSD + altTrackObj.extraFeeUSD
  } : null;

  if (qualifiesForShortWaiver) {
    const w = rule.shortWaiverVisa;
    return {
      isExempt: w.govFeeUSD === 0 && w.extraFeeUSD === 0,
      tierLabel: `Short-Term Visa-Waiver / ETA (≤${rule.shortTermMonths} mo)`,
      citizenshipImpact: 'Citizenship Advantage — Visa Waiver / ETA Eligible',
      visaName: w.name,
      govFeeUSD: w.govFeeUSD,
      extraFeeUSD: w.extraFeeUSD,
      tbTestUSD: 0,
      extraFeeLabel: w.extraFeeLabel,
      totalFeeUSD: w.govFeeUSD + w.extraFeeUSD,
      processingDays: w.processingDays,
      notes: w.notes,
      shortTermMonths: rule.shortTermMonths,
      altTrack
    };
  }

  const tier = isShort ? rule.shortVisa : rule.longVisa;
  let extraFee = tier.extraFeeUSD;
  let extraLabel = tier.extraFeeLabel;
  let tbTestUSD = 0;

  // UK IHS exact 6-month block rounding + TB Test for TB-listed origin countries when >6 months
  if (destCountryCode === 'GB' && !isShort && tier.ihsAnnualUSD) {
    const halfYears = Math.ceil(durationMonths / 6);
    extraFee = Math.round((tier.ihsAnnualUSD / 2) * halfYears);
    extraLabel = `2026 UK IHS (£1,035/yr × ${halfYears * 0.5} yr = ~$${extraFee})`;
    if (origin.tbUkRequired) {
      tbTestUSD = 75;
      extraLabel += ' + Mandatory UK Pre-Entry TB Test (~$75)';
    }
  }

  const impactLabel = uniPolicy?.visaCovered
    ? 'Host University Reimburses / Sponsors Visa Cost'
    : !isShort
      ? 'Citizenship Equalizer — Long-Term Visa Required for Non-Residents'
      : (destCountryCode === 'US' || destCountryCode === 'AU' || destCountryCode === 'SG')
        ? 'Citizenship Equalizer — Formal Research Pass Required Regardless of Tourist Waiver'
        : `Consular Visa Required for ${origin.name} Passport`;

  return {
    isExempt: false,
    tierLabel: isShort ? `Short-Term Track (≤${rule.shortTermMonths} mo)` : `Long-Term Track (>${rule.shortTermMonths} mo)`,
    citizenshipImpact: impactLabel,
    visaName: tier.name,
    govFeeUSD: tier.govFeeUSD,
    extraFeeUSD: extraFee + tbTestUSD,
    tbTestUSD,
    extraFeeLabel: extraLabel,
    totalFeeUSD: tier.govFeeUSD + extraFee + tbTestUSD,
    processingDays: tier.processingDays,
    notes: tier.notes,
    shortTermMonths: rule.shortTermMonths,
    altTrack
  };
}
