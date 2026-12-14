import COUNTRIES from '../data/countries.json';
import VISA_DATA from '../data/visas.json';
import CURRENCY_DATA from '../data/currencies.json';

const VISA_RULES = VISA_DATA.visaRules;
const CITIZENSHIPS = VISA_DATA.citizenships;
const WORLD_CURRENCIES = CURRENCY_DATA.currencies;

export function getUsdRate(currencyCode, countryObj, liveRates) {
  if (currencyCode === 'USD') return 1.0;
  if (liveRates && liveRates[currencyCode]) return liveRates[currencyCode];
  const worldCurr = WORLD_CURRENCIES.find(c => c.code === currencyCode);
  if (worldCurr) return worldCurr.usdRate;
  if (countryObj && countryObj.currency === currencyCode) return countryObj.usdRate;
  const found = COUNTRIES.find(c => c.currency === currencyCode);
  if (found) return found.usdRate;
  const cit = CITIZENSHIPS.find(c => c.currency === currencyCode);
  return cit ? cit.usdRate : 1.0;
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
  stipendType, // 'auto' | 'scholarship' | 'employment' | 'international_org'
  durationMonths,
  housingProvided,
  housingType, // 'shared' | 'studio'
  customRentMonthlyUSD,
  utilitiesIncluded,
  foodStyle, // 'frugal' | 'balanced' | 'dining'
  transitMode, // 'student_pass' | 'standard' | 'campus_only'
  includeHealthInsurance,
  customTelecomUSD,
  liveRates
}) {
  const inputUsdRate = getUsdRate(inputCurrency, country, liveRates);
  const localUsdRate = getUsdRate(country.currency, country, liveRates);

  const grossMonthlyUSD = (Number(stipendMonthlyInput) || 0) * inputUsdRate;
  const grossMonthlyLocal = localUsdRate > 0 ? grossMonthlyUSD / localUsdRate : 0;
  const annualizedLocal = grossMonthlyLocal * 12;

  // Resolve effective stipend tax classification
  let effectiveType = stipendType;
  if (effectiveType === 'auto') {
    effectiveType = university?.stipendType || 'scholarship';
  }

  let annualTaxLocal = 0;
  let taxStatusBadge = '';
  let taxExplanation = country.stipendTaxRule;
  let treatyNote = country.treatyExemption?.[citizenshipCode]?.note || null;

  if (effectiveType === 'international_org' || university?.id === 'cern') {
    annualTaxLocal = 0;
    taxStatusBadge = '0% Tax — International Organization Privilege';
    taxExplanation = 'CERN and treaty-backed international organizations grant full exemption from Swiss federal, cantonal, and municipal income tax on subsistence allowances.';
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
    const treatyExempt = country.treatyExemption?.[citizenshipCode]?.exemptAnnual || 0;
    if (treatyExempt > 0) {
      taxableLocal = Math.max(0, taxableLocal - treatyExempt);
    }

    if (country.taxModel === 'flat_nonresident') {
      // Russia drops from 30% to 13% if staying >= 6 months (183 days); Taiwan/Singapore similar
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

  // 1. Accommodation
  const defaultRentUSD = housingType === 'studio' ? city.rentStudioUSD : city.rentSharedUSD;
  const monthlyRentUSD = housingProvided
    ? 0
    : (customRentMonthlyUSD !== '' && customRentMonthlyUSD !== null && !Number.isNaN(Number(customRentMonthlyUSD))
        ? Number(customRentMonthlyUSD)
        : defaultRentUSD);

  // 2. Utilities (Electricity, Water, Heating/Cooling, Wi-Fi)
  const monthlyUtilitiesUSD = (housingProvided || utilitiesIncluded) ? 0 : (city.utilitiesUSD || 0);

  // 3. Fooding (Frugal self-cooking 0.8x, Balanced campus canteen + cooking 1.0x, Dining out 1.45x)
  const foodMultiplier = foodStyle === 'frugal' ? 0.8 : foodStyle === 'dining' ? 1.45 : 1.0;
  const monthlyFoodUSD = Math.round((city.foodUSD || 0) * foodMultiplier);

  // 4. Mobile Recharge / Telecom SIM (Country default best-value budget carrier)
  const defaultTelecomUSD = country.telecom?.usdMonthly || 15;
  const monthlyTelecomUSD = (customTelecomUSD !== '' && customTelecomUSD !== null && !Number.isNaN(Number(customTelecomUSD)))
    ? Number(customTelecomUSD)
    : defaultTelecomUSD;

  // 5. Public Transport (Institute-aware: Student Pass vs Standard External vs Campus Shuttle/Walk Only)
  const studentTransitUSD = university?.transit?.studentPassMonthlyUSD ?? Math.round((city.transitUSD || 0) * 0.8);
  const standardTransitUSD = city.transitUSD || 0;
  const monthlyTransitUSD = transitMode === 'campus_only'
    ? 0
    : transitMode === 'student_pass'
      ? studentTransitUSD
      : standardTransitUSD;

  // 6. Health Insurance
  const monthlyHealthUSD = includeHealthInsurance ? (city.healthInsUSD || 0) : 0;

  const totalMonthlyLivingExpensesUSD =
    monthlyRentUSD +
    monthlyUtilitiesUSD +
    monthlyFoodUSD +
    monthlyTelecomUSD +
    monthlyTransitUSD +
    monthlyHealthUSD;

  const monthlyNetSavingsUSD = netAfterTaxMonthlyUSD - totalMonthlyLivingExpensesUSD;

  // Purchasing Power Parity (PPP) Analytics
  const homeCitizen = CITIZENSHIPS.find(c => c.code === citizenshipCode) || CITIZENSHIPS[0];
  const destPpp = country.pppIndex || 80;
  const homePpp = homeCitizen.pppIndex || 27;
  // How expensive destination is relative to home country (e.g. Zurich 135 / India 27 = 5.0x)
  const costMultiplierVsHome = destPpp / homePpp;
  // Real local purchasing power of the gross stipend expressed in US International Dollars (PPP-$)
  const stipendInPppIntlUSD = grossMonthlyUSD * (100 / destPpp);
  // What your net monthly savings (if remitted/spent at home) feels like in local home lifestyle terms
  const savingsHomeEquivalentUSD = monthlyNetSavingsUSD * (100 / homePpp);
  const stipendAdequacyRatio = totalMonthlyLivingExpensesUSD > 0
    ? netAfterTaxMonthlyUSD / totalMonthlyLivingExpensesUSD
    : 9.99;

  // Visa breakdown (Citizenship + Destination + Duration)
  const visaInfo = getVisaBreakdown(citizenshipCode, country.code, durationMonths, effectiveType);

  // Total Duration Projections
  const totalGrossUSD = grossMonthlyUSD * durationMonths;
  const totalTaxUSD = monthlyTaxUSD * durationMonths;
  const totalRentUSD = monthlyRentUSD * durationMonths;
  const totalUtilitiesUSD = monthlyUtilitiesUSD * durationMonths;
  const totalFoodUSD = monthlyFoodUSD * durationMonths;
  const totalTelecomUSD = monthlyTelecomUSD * durationMonths;
  const totalTransitUSD = monthlyTransitUSD * durationMonths;
  const totalHealthUSD = monthlyHealthUSD * durationMonths;
  const totalAllExpensesUSD = totalMonthlyLivingExpensesUSD * durationMonths;
  const totalNetAfterEverythingUSD = (monthlyNetSavingsUSD * durationMonths) - visaInfo.totalFeeUSD;

  return {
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
      totalMonthlyLivingExpensesUSD
    },
    monthlyNetSavingsUSD,
    ppp: {
      destPpp,
      homePpp,
      homeName: homeCitizen.name,
      costMultiplierVsHome,
      stipendInPppIntlUSD,
      savingsHomeEquivalentUSD,
      stipendAdequacyRatio
    },
    visaInfo,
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
      totalAllExpensesUSD,
      totalVisaUSD: visaInfo.totalFeeUSD,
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

export function getVisaBreakdown(citizenshipCode, destCountryCode, durationMonths, stipendType = 'scholarship') {
  if (citizenshipCode === destCountryCode) {
    return {
      isExempt: true,
      citizenshipImpact: 'Domestic Citizen — Zero Immigration Cost',
      visaName: 'Domestic Citizen — No Visa Required',
      govFeeUSD: 0,
      extraFeeUSD: 0,
      extraFeeLabel: 'None',
      totalFeeUSD: 0,
      processingDays: 'Immediate',
      notes: 'You hold citizenship of the destination country; no immigration visa or residence permit fees apply.'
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
      extraFeeLabel: 'Standard consular fee',
      totalFeeUSD: 100,
      processingDays: '15–30 days',
      notes: 'Consult the host university international office.'
    };
  }

  // Bilateral / Freedom of Movement exemptions (e.g., EU inside EU/CH, US->CA, AU<->NZ, IE<->UK)
  if (rule.exemptCitizens && rule.exemptCitizens.includes(citizenshipCode)) {
    return {
      isExempt: true,
      citizenshipImpact: 'Freedom of Movement / Bilateral Exemption',
      visaName: 'Visa-Exempt / Freedom of Movement Entry',
      govFeeUSD: 0,
      extraFeeUSD: 0,
      extraFeeLabel: 'Local municipality registration only (if >90 days)',
      totalFeeUSD: 0,
      processingDays: 'Immediate',
      notes: `Citizens of ${citizenshipCode} enjoy bilateral / EU freedom-of-movement rights in ${destCountryCode} with $0 consular visa fee.`
    };
  }

  // Special citizenship overrides (e.g., Canadians entering US on J-1 skip DS-160 $185)
  if (rule.specialOverrides && rule.specialOverrides[citizenshipCode]) {
    const ov = rule.specialOverrides[citizenshipCode];
    return {
      isExempt: false,
      tierLabel: 'Bilateral Simplified Track',
      citizenshipImpact: 'Citizenship Advantage (Consular Fee Waived)',
      visaName: ov.visaName,
      govFeeUSD: ov.govFeeUSD,
      extraFeeUSD: ov.extraFeeUSD,
      extraFeeLabel: ov.extraFeeLabel,
      totalFeeUSD: ov.govFeeUSD + ov.extraFeeUSD,
      processingDays: ov.processingDays,
      notes: ov.notes
    };
  }

  const isShort = durationMonths <= rule.shortTermMonths;

  // Check if short-term waiver / ETA applies to this passport (only for non-employment short visits)
  if (
    isShort &&
    stipendType !== 'employment' &&
    rule.shortWaiverVisa &&
    rule.shortWaiverVisa.citizens.includes(citizenshipCode)
  ) {
    const w = rule.shortWaiverVisa;
    return {
      isExempt: w.govFeeUSD === 0 && w.extraFeeUSD === 0,
      tierLabel: `Short-Term Visa-Waiver / ETA (≤${rule.shortTermMonths} mo)`,
      citizenshipImpact: 'Citizenship Advantage — Visa Waiver / ETA Eligible',
      visaName: w.name,
      govFeeUSD: w.govFeeUSD,
      extraFeeUSD: w.extraFeeUSD,
      extraFeeLabel: w.extraFeeLabel,
      totalFeeUSD: w.govFeeUSD + w.extraFeeUSD,
      processingDays: w.processingDays,
      notes: w.notes
    };
  }

  const tier = isShort ? rule.shortVisa : rule.longVisa;
  let extraFee = tier.extraFeeUSD;
  let extraLabel = tier.extraFeeLabel;

  // Pro-rate UK IHS accurately based on stay duration (>6 months -> 6-month increments at £1,035/yr)
  if (destCountryCode === 'GB' && !isShort && tier.ihsAnnualUSD) {
    const halfYears = Math.ceil(durationMonths / 6);
    extraFee = Math.round((tier.ihsAnnualUSD / 2) * halfYears);
    extraLabel = `2026 UK IHS (£1,035/yr × ${halfYears * 0.5} yr = ~$${extraFee}) for NHS coverage`;
  }

  const impactLabel = !isShort
    ? 'Citizenship Equalizer — Long-Term Visa Required for Almost All Non-Residents'
    : (destCountryCode === 'US' || destCountryCode === 'AU' || destCountryCode === 'SG')
      ? 'Citizenship Equalizer — Academic Research Visa Mandatory Regardless of Tourist Waiver'
      : 'Consular Visa Required for Selected Passport';

  return {
    isExempt: false,
    tierLabel: isShort ? `Short-Term Track (≤${rule.shortTermMonths} mo)` : `Long-Term Track (>${rule.shortTermMonths} mo)`,
    citizenshipImpact: impactLabel,
    visaName: tier.name,
    govFeeUSD: tier.govFeeUSD,
    extraFeeUSD: extraFee,
    extraFeeLabel: extraLabel,
    totalFeeUSD: tier.govFeeUSD + extraFee,
    processingDays: tier.processingDays,
    notes: tier.notes
  };
}
