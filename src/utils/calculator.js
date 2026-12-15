import COUNTRIES from '../data/countries.json';
import VISA_DATA from '../data/visas.json';
import CURRENCY_DATA from '../data/currencies.json';
import ORIGINS_DATA from '../data/origins.json';
import POLICIES_DATA from '../data/policies.json';
import FELLOWSHIPS from '../data/fellowships.json';
import { evaluateBilateralPolicy } from './bilateralEngine';
import { evaluateCorridorPolicy } from './policyEngine';

const VISA_RULES = VISA_DATA.visaRules;
const WORLD_CURRENCIES = CURRENCY_DATA.currencies;
const ORIGINS = ORIGINS_DATA.origins;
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

// Compute annualized tax liability for a given annual local income (reused by both monthly withholding & actual calendar-year refund calculation!)
function computeAnnualTaxLocal({ country, city, university, origin, annualLocal, effectiveType, durationMonths }) {
  let annualTaxLocal = 0;
  let taxStatusBadge = '';
  let taxExplanation = country.stipendTaxRule;

  if (effectiveType === 'international_org' || university?.id === 'cern') {
    annualTaxLocal = 0;
    taxStatusBadge = '0% Tax — International Organization Privilege (CERN)';
    taxExplanation = 'CERN and treaty-backed international organizations grant full exemption from Swiss and French national income taxation on subsistence allowances.';
  } else if (country.taxModel === 'zero_tax') {
    annualTaxLocal = 0;
    taxStatusBadge = '0% Tax — Zero Personal Income Tax Jurisdiction';
  } else if (
    effectiveType === 'scholarship' &&
    ['CA', 'CH', 'GB', 'DE', 'FR', 'SE', 'DK', 'NO', 'FI', 'BE', 'AT', 'IE', 'IT', 'ES', 'SG', 'JP', 'KR', 'CN', 'HK', 'TW', 'AU', 'NZ', 'IN', 'RU'].includes(country.code)
  ) {
    if (country.code === 'FI' && annualLocal > 26671) {
      annualTaxLocal = computeProgressive(annualLocal - 26671, country.federalBracketsAnnual);
      taxStatusBadge = 'Exempt up to €26,671/yr (Excess Taxed)';
    } else if (country.code === 'FR' && annualLocal > 21600) {
      annualTaxLocal = computeProgressive(annualLocal - 21600, country.federalBracketsAnnual);
      taxStatusBadge = 'Exempt up to SMIC Cap (Excess Taxed)';
    } else {
      annualTaxLocal = 0;
      taxStatusBadge = '0% Tax — Exempt Academic Scholarship / Fellowship';
    }
  } else {
    let taxableLocal = annualLocal;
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
        rate = annualLocal <= 20000 ? 0 : 0.035;
        taxStatusBadge = 'Resident Progressive Rate (≥183 Days — 0% up to S$20k)';
      } else {
        taxStatusBadge = `${(rate * 100).toFixed(1)}% Flat Non-Resident Withholding`;
      }
      annualTaxLocal = taxableLocal * rate;
    } else {
      const deduction = country.standardDeductionAnnual || 0;
      const netTaxable = Math.max(0, taxableLocal - deduction);
      let fedTax = computeProgressive(netTaxable, country.federalBracketsAnnual || []);

      // Hong Kong Salaries Tax statutory 15% Standard Rate cap (lower of progressive or 15% of net income)
      if (country.code === 'HK') {
        fedTax = Math.min(fedTax, annualLocal * 0.15);
      }

      // US Non-Conforming State Tax Rule: CA, NJ, PA, CT & MD do NOT honor federal US income tax treaties!
      const isUsNonConformingState = country.code === 'US' && ['-ca', '-nj', '-pa', '-ct', '-md'].some(suf => (city.id || '').endsWith(suf));
      const stateTaxBase = isUsNonConformingState
        ? Math.max(0, annualLocal - deduction)
        : netTaxable;
      const stateTax = stateTaxBase * (city.stateTaxRate || 0);
      annualTaxLocal = fedTax + stateTax;

      if (country.code === 'US' && effectiveType === 'scholarship') {
        const usFedTaxable = Math.max(0, annualLocal - treatyExempt);
        const usStateTaxable = isUsNonConformingState ? annualLocal : usFedTaxable;
        annualTaxLocal = (usFedTaxable * 0.14) + (usStateTaxable * (city.stateTaxRate || 0));
        taxStatusBadge = isUsNonConformingState && treatyExempt > 0
          ? `14% Fed (Treaty Applied) + ${(city.stateTaxRate * 100).toFixed(1)}% Non-Conforming State`
          : `14% Fed + ${(city.stateTaxRate * 100).toFixed(1)}% State (US Non-Resident Stipend)`;
      } else {
        const effPct = annualLocal > 0 ? (annualTaxLocal / annualLocal) * 100 : 0;
        if (isUsNonConformingState && treatyExempt > 0 && city.stateTaxRate > 0) {
          taxStatusBadge = `${effPct.toFixed(1)}% Eff. Tax (Federal Treaty Only — State Non-Conforming)`;
        } else {
          taxStatusBadge = effPct === 0
            ? '0% Effective Tax (Below Tax-Free Threshold)'
            : `${effPct.toFixed(1)}% Effective Progressive Tax`;
        }
      }
    }
  }

  return { annualTaxLocal, taxStatusBadge, taxExplanation };
}

// Compute mandatory employee Social Security / Payroll deductions (ONLY for salaried 'employment' contracts; 0% on scholarships & CERN)
function computeMonthlySocialSecurityLocal({ country, grossMonthlyLocal, effectiveType }) {
  const ss = country.socialSecurity || { rate: 0, thresholdMonthlyLocal: 0, capAnnualLocal: 0, label: '0% Social Security', note: '' };
  if (effectiveType !== 'employment' || grossMonthlyLocal <= 0) {
    return {
      monthlySocialSecLocal: 0,
      effectiveSocialSecRate: 0,
      label: effectiveType === 'employment'
        ? ss.label
        : '0% Social Security (Academic Scholarship / Exempt)',
      note: ss.note || ''
    };
  }

  let monthlySS = 0;

  // Germany 2026 special statutory rule: €0 <= €603 Minijob, sliding Gleitzone Midijob €603–€2,000, full ~20.5% above €2,000
  if (country.code === 'DE') {
    const mini = ss.minijobMonthlyLocal || 603;
    const midi = ss.midijobCeilingLocal || 2000;
    const capMonthly = (ss.capAnnualLocal || 101400) / 12;
    if (grossMonthlyLocal <= mini) {
      monthlySS = 0;
    } else if (grossMonthlyLocal <= midi) {
      // Smooth Gleitzone progression from ~4% at €604 up to 20.5% at €2,000
      const frac = (grossMonthlyLocal - mini) / (midi - mini);
      const effRate = 0.04 + frac * (ss.rate - 0.04);
      monthlySS = grossMonthlyLocal * effRate;
    } else {
      monthlySS = Math.min(grossMonthlyLocal, capMonthly) * ss.rate;
    }
  } else if (ss.rate > 0) {
    const threshold = ss.thresholdMonthlyLocal || 0;
    const capMonthly = ss.capAnnualLocal > 0 ? ss.capAnnualLocal / 12 : Infinity;
    if (grossMonthlyLocal > threshold) {
      // UK/CA/IE apply above threshold; others apply on full capped salary once above marginal threshold
      const base = ['GB', 'CA', 'IE'].includes(country.code)
        ? Math.max(0, Math.min(grossMonthlyLocal, capMonthly) - threshold)
        : Math.min(grossMonthlyLocal, capMonthly);
      monthlySS = base * ss.rate;
    }
  }

  return {
    monthlySocialSecLocal: monthlySS,
    effectiveSocialSecRate: grossMonthlyLocal > 0 ? (monthlySS / grossMonthlyLocal) * 100 : 0,
    label: ss.label,
    note: ss.note || ''
  };
}


export function calculateStipendModel({
  country,
  city,
  university,
  citizenshipCode,
  stipendMonthlyInput,
  inputCurrency,
  stipendType = 'auto',
  durationMonths = 6,
  // 3-Tier Housing: 'provided' | 'subsidized' | 'private'
  housingTier = 'private',
  housingType = 'shared', // 'shared' | 'studio' (when housingTier === 'private')
  customRentMonthlyUSD = '',
  utilitiesIncluded = false,
  // Offer Perks Matrix
  insuranceCovered = false,
  benchFeeCovered = true,
  customBenchFeeUSD = '',
  mealPerk = 'self_funded', // 'included' | 'subsidized_mess' | 'self_funded'
  foodStyle = 'balanced', // 'frugal' | 'balanced' | 'dining'
  transitMode = 'student_pass', // 'student_pass' | 'standard' | 'campus_only'
  includeHealthInsurance = true,
  customTelecomUSD = '',
  // Seasonality & Winter Gear
  arrivalSeason = 'summer', // 'winter' | 'spring' | 'summer' | 'autumn'
  ownsWinterGear = false,
  accompanyingSpouse = false,
  liveRates = null
}) {
  const origin = getOriginByCode(citizenshipCode);
  const countryPolicy = COUNTRY_POLICIES[country.code] || {
    lastVerified: '2026-12',
    depositMonths: 1.5,
    depositNote: 'Standard 1–2 months refundable rental security deposit.',
    firstPaydayLagDays: 30,
    hiddenMandatoryMonthlyUSD: 0,
    hiddenFeeSummary: 'Confirm local registration and university student fees.',
    proofOfFunds: null,
    taxRefundRule: { eligible: false, form: 'N/A', note: 'Consult local tax office.' },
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

  // Monthly Payroll Withholding Tax (based on annualized 12-month payroll rate)
  const { annualTaxLocal, taxStatusBadge, taxExplanation } = computeAnnualTaxLocal({
    country, city, university, origin, annualLocal: annualizedLocal, effectiveType, durationMonths
  });
  const rawTreatyNote = country.treatyExemption?.[origin.code]?.note || null;
  const isUsNonConforming = country.code === 'US' && ['-ca', '-nj', '-pa', '-ct', '-md'].some(suf => (city.id || '').endsWith(suf));
  const treatyNote = rawTreatyNote && isUsNonConforming && (city.stateTaxRate || 0) > 0
    ? `${rawTreatyNote} Note: ${city.name}'s state does NOT conform to federal tax treaties — state income tax (${(city.stateTaxRate * 100).toFixed(2)}%) still applies to treaty-exempt federal income.`
    : rawTreatyNote;

  const monthlyTaxLocal = annualTaxLocal / 12;
  const monthlyTaxUSD = monthlyTaxLocal * localUsdRate;
  const effectiveTaxRate = grossMonthlyUSD > 0 ? (monthlyTaxUSD / grossMonthlyUSD) * 100 : 0;

  // Mandatory Employee Social Security (Salaried contracts only; 0% on scholarships & US J-1/F-1 FICA exempt!)
  const ssResult = computeMonthlySocialSecurityLocal({ country, grossMonthlyLocal, effectiveType });
  const monthlySocialSecLocal = ssResult.monthlySocialSecLocal;
  const monthlySocialSecUSD = monthlySocialSecLocal * localUsdRate;
  const effectiveSocialSecRate = ssResult.effectiveSocialSecRate;
  const totalDeductionRate = effectiveTaxRate + effectiveSocialSecRate;
  const netAfterTaxMonthlyUSD = Math.max(0, grossMonthlyUSD - monthlyTaxUSD - monthlySocialSecUSD);

  // Country-Specific End-of-Year Tax Refund Estimator (<12 month stays in progressive allowance countries)
  const refundRule = countryPolicy.taxRefundRule || { eligible: false, form: 'N/A', note: '' };
  const totalWithheldLocal = monthlyTaxLocal * durationMonths;
  const totalWithheldUSD = monthlyTaxUSD * durationMonths;
  let estimatedTaxRefundLocal = 0;
  let taxRefundStatus = 'None';

  if (totalWithheldLocal <= 0) {
    taxRefundStatus = 'No tax withheld (0% tax)';
  } else if (!refundRule.eligible) {
    taxRefundStatus = 'Non-refundable final withholding';
  } else if (country.code === 'US' && effectiveType === 'scholarship') {
    taxRefundStatus = '14% scholarship withholding generally non-refundable unless treaty applies';
  } else if (durationMonths < 12) {
    // Actual calendar-year income earned in host country (capped to max 12 months)
    const actualStayLocal = grossMonthlyLocal * Math.min(12, durationMonths);
    const { annualTaxLocal: actualAnnualTaxLocal } = computeAnnualTaxLocal({
      country, city, university, origin, annualLocal: actualStayLocal, effectiveType, durationMonths
    });
    estimatedTaxRefundLocal = Math.max(0, totalWithheldLocal - actualAnnualTaxLocal);
    taxRefundStatus = estimatedTaxRefundLocal > 0
      ? `Likely recoverable via ${refundRule.form}`
      : 'Withholding matches actual annual tax liability';
  } else {
    taxRefundStatus = 'Full 12-month stay — withholding aligns with annual liability';
  }
  const estimatedTaxRefundUSD = estimatedTaxRefundLocal * localUsdRate;

  // 1. 3-Tier Accommodation
  const dormRentUSD = city.rentDormUSD || Math.round(city.rentSharedUSD * 0.6);
  const privateDefaultRentUSD = housingType === 'studio' ? city.rentStudioUSD : city.rentSharedUSD;
  const effectivePrivateRentUSD = accompanyingSpouse ? city.rentStudioUSD : privateDefaultRentUSD;
  const effectiveDormRentUSD = accompanyingSpouse ? Math.round(dormRentUSD * 1.55) : dormRentUSD;
  const defaultRentUSD = housingTier === 'provided'
    ? 0
    : housingTier === 'subsidized'
      ? effectiveDormRentUSD
      : effectivePrivateRentUSD;

  const monthlyRentUSD = housingTier === 'provided'
    ? 0
    : (customRentMonthlyUSD !== '' && customRentMonthlyUSD !== null && !Number.isNaN(Number(customRentMonthlyUSD))
        ? Number(customRentMonthlyUSD)
        : defaultRentUSD);

  // 2. City-Specific Seasonality: Utilities + One-Time Winter Gear
  const climateZone = city.climateZone || 'cold_winter';
  let seasonalUtilityMultiplier = 1.0;
  let seasonalUtilityLabel = 'Standard seasonal utilities';
  if ((arrivalSeason === 'winter' || arrivalSeason === 'autumn') && climateZone === 'severe_winter') {
    seasonalUtilityMultiplier = 1.35;
    seasonalUtilityLabel = '+35% severe winter heating surge';
  } else if (arrivalSeason === 'winter' && climateZone === 'cold_winter') {
    seasonalUtilityMultiplier = 1.20;
    seasonalUtilityLabel = '+20% winter heating surge';
  } else if (arrivalSeason === 'summer' && climateZone === 'hot_tropical') {
    seasonalUtilityMultiplier = 1.20;
    seasonalUtilityLabel = '+20% summer air-conditioning surge';
  }

  const baseUtilitiesUSD = Math.round((city.utilitiesUSD || 0) * seasonalUtilityMultiplier * (accompanyingSpouse ? 1.25 : 1.0));
  const monthlyUtilitiesUSD = (housingTier === 'provided' || housingTier === 'subsidized' || utilitiesIncluded)
    ? 0
    : baseUtilitiesUSD;

  // Winter Gear One-Time Kit (ONLY when arriving in autumn/winter to severe_winter or cold_winter city, unless user already owns winter gear)
  let recommendedWinterGearUSD = 0;
  let winterGearItems = [];
  if (arrivalSeason === 'winter' || arrivalSeason === 'autumn') {
    if (climateZone === 'severe_winter') {
      recommendedWinterGearUSD = 360;
      winterGearItems = [
        { item: 'Down / Insulated Sub-Zero Parka (-15°C)', usd: 155 },
        { item: 'Waterproof Insulated Snow Boots', usd: 105 },
        { item: 'Thermal Base Layers (2 Sets) & Wool Socks', usd: 65 },
        { item: 'Insulated Gloves, Scarf & Beanie', usd: 35 }
      ];
    } else if (climateZone === 'cold_winter') {
      recommendedWinterGearUSD = 210;
      winterGearItems = [
        { item: 'Warm Waterproof Winter Coat', usd: 105 },
        { item: 'Water-Resistant Winter Boots', usd: 60 },
        { item: 'Thermal Layers, Gloves & Beanie', usd: 45 }
      ];
    }
  }
  const winterGearOutOfPocketUSD = ownsWinterGear ? 0 : Math.round(recommendedWinterGearUSD * (accompanyingSpouse ? 1.85 : 1.0));

  // 3. Institutional Bench / Visiting Student Fees (Verified MIT $625/mo, Oxford £1,243/mo, Cambridge £345/mo, NUS $40/mo)
  const defaultBenchFeeUSD = uniPolicy?.benchFeeMonthlyUSD || 0;
  const resolvedBenchFeeUSD = (customBenchFeeUSD !== '' && customBenchFeeUSD !== null && !Number.isNaN(Number(customBenchFeeUSD)))
    ? Number(customBenchFeeUSD)
    : defaultBenchFeeUSD;
  const monthlyBenchFeeUSD = benchFeeCovered ? 0 : resolvedBenchFeeUSD;
  const benchBundlesInsurance = Boolean(!benchFeeCovered && monthlyBenchFeeUSD > 0 && uniPolicy?.benchFeeBundlesHealthIns);

  // 4. Meals / Fooding Perk Matrix
  const foodMultiplier = foodStyle === 'frugal' ? 0.8 : foodStyle === 'dining' ? 1.45 : 1.0;
  const mealSubsidyFactor = country.mealSubsidyFactor || 0.78;
  const spouseFoodScale = accompanyingSpouse ? 1.75 : 1.0;
  const monthlyFoodUSD = mealPerk === 'included'
    ? (accompanyingSpouse ? Math.round((city.foodUSD || 0) * 0.75) : 0)
    : mealPerk === 'subsidized_mess'
      ? Math.round((city.foodUSD || 0) * mealSubsidyFactor * spouseFoodScale)
      : Math.round((city.foodUSD || 0) * foodMultiplier * spouseFoodScale);

  // 5. Mobile SIM Recharge
  const defaultTelecomUSD = country.telecom?.usdMonthly || 15;
  const singleTelecomUSD = (customTelecomUSD !== '' && customTelecomUSD !== null && !Number.isNaN(Number(customTelecomUSD)))
    ? Number(customTelecomUSD)
    : defaultTelecomUSD;
  const monthlyTelecomUSD = accompanyingSpouse ? Math.round(singleTelecomUSD * 2) : singleTelecomUSD;

  // 6. External Public Transport
  const studentTransitUSD = university?.transit?.studentPassMonthlyUSD ?? Math.round((city.transitUSD || 0) * 0.8);
  const standardTransitUSD = city.transitUSD || 0;
  const singleTransitUSD = transitMode === 'campus_only'
    ? 0
    : transitMode === 'student_pass'
      ? studentTransitUSD
      : standardTransitUSD;
  const monthlyTransitUSD = accompanyingSpouse ? Math.round(singleTransitUSD * 2) : singleTransitUSD;

  // 7. Health Insurance (Prevent double-counting if bundled in MIT Visiting Fee or Covered by Host!)
  const singleHealthUSD = (insuranceCovered || benchBundlesInsurance || !includeHealthInsurance)
    ? 0
    : (city.healthInsUSD || 0);
  const spouseExtraHealthUSD = (accompanyingSpouse && includeHealthInsurance) ? (city.healthInsUSD || 0) : 0;
  const monthlyHealthUSD = singleHealthUSD + spouseExtraHealthUSD;

  // 8. Mandatory Hidden Local Fees (e.g., Germany GEZ, Swiss SERAFE — $0 if in free/dorm housing)
  const hiddenLocalMonthlyUSD = (housingTier === 'provided' || housingTier === 'subsidized')
    ? 0
    : (countryPolicy.hiddenMandatoryMonthlyUSD || 0);

  const totalMonthlyLivingExpensesUSD =
    monthlyRentUSD +
    monthlyUtilitiesUSD +
    monthlyFoodUSD +
    monthlyTelecomUSD +
    monthlyTransitUSD +
    monthlyHealthUSD +
    monthlyBenchFeeUSD +
    hiddenLocalMonthlyUSD;

  const monthlyNetSavingsUSD = netAfterTaxMonthlyUSD - totalMonthlyLivingExpensesUSD;

  // Daily & Weekly Pocket Budget Breakdown
  const dailyFoodUSD = monthlyFoodUSD / 30;
  const dailyBreakfastUSD = dailyFoodUSD * 0.22;
  const dailyLunchUSD = dailyFoodUSD * 0.38;
  const dailyDinnerUSD = dailyFoodUSD * 0.40;
  const dailyCommuteUSD = monthlyTransitUSD / 30;
  const dailyMiscUSD = (monthlyTelecomUSD + hiddenLocalMonthlyUSD + (mealPerk === 'included' ? 0 : (city.foodUSD * 0.10))) / 30;
  const totalDailyPocketUSD = dailyFoodUSD + dailyCommuteUSD + dailyMiscUSD;
  const weeklyGroceriesUSD = monthlyFoodUSD / 4.33;

  // Visa breakdown (198 Origins -> 29 Destinations)
  const visaInfo = getVisaBreakdown(origin, country.code, durationMonths, effectiveType, uniPolicy);

  // Deep Corridor, Geopolitical, Institutional & City Municipal Policy Evaluation
  const corridorPolicy = evaluateCorridorPolicy({ origin, country, city, university, durationMonths, visaInfo });

  // Upfront "Day-1 Cash Needed Before First Paycheck" — NO TENTATIVE AIRFARE GUESS!
  const flightsCoveredByUni = Boolean(uniPolicy?.flightsCovered);
  const visaCoveredByUni = Boolean(uniPolicy?.visaCovered);
  const spousePolicy = countryPolicy.spousePolicy || { pofExtraMonthlyLocal: 0, visaExtraFeeUSD: 0, notes: '' };
  const spouseVisaExtraUSD = (accompanyingSpouse && !visaInfo.isExempt) ? (spousePolicy.visaExtraFeeUSD || 0) : 0;
  const upfrontVisaUSD = (visaCoveredByUni ? 0 : visaInfo.totalFeeUSD) + spouseVisaExtraUSD;

  const depositMonths = housingTier === 'provided'
    ? 0
    : housingTier === 'subsidized'
      ? Math.min(0.5, countryPolicy.depositMonths || 0.5)
      : (countryPolicy.depositMonths || 1.5);
  const upfrontDepositUSD = Math.round(monthlyRentUSD * depositMonths);

  const firstMonthBufferUSD = university?.id === 'cern'
    ? Math.round((monthlyFoodUSD + monthlyTransitUSD) * 0.35)
    : Math.round(monthlyFoodUSD + monthlyTransitUSD + monthlyTelecomUSD + monthlyRentUSD + monthlyBenchFeeUSD);

  const totalDay1CashUSD = upfrontVisaUSD + upfrontDepositUSD + firstMonthBufferUSD + winterGearOutOfPocketUSD;

  // Embassy Proof-of-Funds / Blocked Account Gap Checker (Verified Late-2026 Rules)
  const pof = countryPolicy.proofOfFunds;
  let proofOfFunds = null;
  if (pof) {
    const pofUsdRate = getUsdRate(pof.currency, country, liveRates);
    const isLondon = city.id === 'london-uk';
    let requiredMonthlyLocal = (isLondon && pof.londonMonthlyLocal) ? pof.londonMonthlyLocal : pof.monthlyLocal;
    if (housingTier === 'provided' && pof.housingReductionPct > 0) {
      requiredMonthlyLocal = requiredMonthlyLocal * (1 - pof.housingReductionPct);
    }
    if (accompanyingSpouse && spousePolicy.pofExtraMonthlyLocal > 0) {
      requiredMonthlyLocal += spousePolicy.pofExtraMonthlyLocal;
    }
    const cappedMonths = Math.min(durationMonths, pof.maxMonths || 12);
    // Ireland special rule: €833/mo for <=8 mo (max €6,665), or €10,000 flat for >8 mo
    let requiredTotalLocal = requiredMonthlyLocal * cappedMonths;
    if (country.code === 'IE') {
      requiredTotalLocal = durationMonths > 8 ? 10000 : Math.min(6665, 833 * durationMonths);
    }
    const requiredMonthlyUSD = requiredMonthlyLocal * pofUsdRate;
    const requiredTotalUSD = requiredTotalLocal * pofUsdRate;
    const isVisaExemptCitizen = visaInfo.isExempt;

    // Immigration authorities evaluate disposable net income (after tax & social security) on salaried contracts!
    const pofMonthlyAvailableUSD = effectiveType === 'employment' ? netAfterTaxMonthlyUSD : grossMonthlyUSD;
    const stipendTotalForPofUSD = pofMonthlyAvailableUSD * cappedMonths;
    const gapMonthlyUSD = isVisaExemptCitizen ? 0 : Math.max(0, requiredMonthlyUSD - pofMonthlyAvailableUSD);
    const gapTotalUSD = isVisaExemptCitizen ? 0 : Math.max(0, requiredTotalUSD - stipendTotalForPofUSD);

    proofOfFunds = {
      isExempt: isVisaExemptCitizen,
      evaluatedBasis: effectiveType === 'employment' ? 'net take-home (after tax & social security)' : 'stipend award',
      currency: pof.currency,
      mechanism: pof.mechanism,
      notes: pof.notes,
      cappedMonths,
      requiredMonthlyLocal,
      requiredTotalLocal,
      requiredMonthlyUSD,
      requiredTotalUSD,
      stipendCoversPct: requiredTotalUSD > 0 ? Math.min(100, (stipendTotalForPofUSD / requiredTotalUSD) * 100) : 100,
      gapMonthlyUSD,
      gapTotalUSD,
      passes: isVisaExemptCitizen || gapTotalUSD <= 1,
      housingDiscountApplied: housingTier === 'provided' && pof.housingReductionPct > 0
    };
  }

  // Purchasing Power Parity (PPP)
  const destPpp = country.pppIndex || 80;
  const homePpp = origin.pppIndex || 27;
  const costMultiplierVsHome = destPpp / homePpp;
  const stipendInPppIntlUSD = grossMonthlyUSD * (100 / destPpp);
  const savingsHomeEquivalentUSD = monthlyNetSavingsUSD * (100 / homePpp);
  const stipendAdequacyRatio = totalMonthlyLivingExpensesUSD > 0
    ? netAfterTaxMonthlyUSD / totalMonthlyLivingExpensesUSD
    : 9.99;

  // Stay Totals
  const totalGrossUSD = grossMonthlyUSD * durationMonths;
  const totalTaxUSD = monthlyTaxUSD * durationMonths;
  const totalSocialSecUSD = monthlySocialSecUSD * durationMonths;
  const totalRentUSD = monthlyRentUSD * durationMonths;
  const totalUtilitiesUSD = monthlyUtilitiesUSD * durationMonths;
  const totalFoodUSD = monthlyFoodUSD * durationMonths;
  const totalTelecomUSD = monthlyTelecomUSD * durationMonths;
  const totalTransitUSD = monthlyTransitUSD * durationMonths;
  const totalHealthUSD = monthlyHealthUSD * durationMonths;
  const totalBenchFeesUSD = monthlyBenchFeeUSD * durationMonths;
  const totalHiddenFeesUSD = hiddenLocalMonthlyUSD * durationMonths;
  const totalAllExpensesUSD = totalMonthlyLivingExpensesUSD * durationMonths;
  const totalNetAfterEverythingUSD = (monthlyNetSavingsUSD * durationMonths) - upfrontVisaUSD - winterGearOutOfPocketUSD;
  const totalNetIncludingRefundUSD = totalNetAfterEverythingUSD + estimatedTaxRefundUSD;

  // Evaluate 198-Passport x 29-Country x 289-City x 380-University Bilateral & Sovereign Policy
  const bilateral = evaluateBilateralPolicy({
    origin,
    country,
    city,
    university,
    durationMonths,
    stipendType: effectiveType
  });

  // Assemble Clickable Official Sources (deduplicated by URL)
  const sources = [];
  const seenUrls = new Set();
  const pushSource = (s) => {
    if (!s || !s.url || seenUrls.has(s.url)) return;
    seenUrls.add(s.url);
    sources.push(s);
  };
  if (uniPolicy?.officialUrl) {
    pushSource({
      category: `${university.shortName} Official`,
      title: uniPolicy.officialLabel,
      url: uniPolicy.officialUrl
    });
  }
  if (bilateral.extraSources) bilateral.extraSources.forEach(pushSource);
  if (countryPolicy.sources) countryPolicy.sources.forEach(pushSource);
  GLOBAL_SOURCES.forEach(pushSource);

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
    monthlySocialSecUSD,
    monthlySocialSecLocal,
    effectiveSocialSecRate,
    totalDeductionRate,
    socialSecLabel: ssResult.label,
    socialSecNote: ssResult.note,
    taxStatusBadge,
    taxExplanation,
    treatyNote,
    netAfterTaxMonthlyUSD,
    taxRefund: {
      eligible: refundRule.eligible && estimatedTaxRefundUSD > 5,
      form: refundRule.form,
      note: refundRule.note,
      status: taxRefundStatus,
      totalWithheldUSD,
      estimatedRefundUSD: estimatedTaxRefundUSD,
      estimatedRefundLocal: estimatedTaxRefundLocal
    },
    breakdown: {
      rentUSD: monthlyRentUSD,
      dormRentUSD,
      privateDefaultRentUSD,
      defaultRentUSD,
      utilitiesUSD: monthlyUtilitiesUSD,
      baseUtilitiesUSD,
      seasonalUtilityLabel,
      foodUSD: monthlyFoodUSD,
      telecomUSD: monthlyTelecomUSD,
      transitUSD: monthlyTransitUSD,
      studentTransitUSD,
      standardTransitUSD,
      healthUSD: monthlyHealthUSD,
      benchFeeUSD: monthlyBenchFeeUSD,
      defaultBenchFeeUSD,
      benchBundlesInsurance,
      benchFeeNote: uniPolicy?.benchFeeNote || null,
      hiddenLocalMonthlyUSD,
      totalMonthlyLivingExpensesUSD
    },
    seasonality: {
      climateZone,
      arrivalSeason,
      seasonalUtilityMultiplier,
      seasonalUtilityLabel,
      recommendedWinterGearUSD,
      winterGearOutOfPocketUSD,
      winterGearItems,
      warmOriginToColdDest: origin.originClimate === 'warm_tropical' && (climateZone === 'severe_winter' || climateZone === 'cold_winter')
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
      flightsCoveredByUni,
      visaUSD: upfrontVisaUSD,
      visaCoveredByUni,
      depositMonths,
      depositUSD: upfrontDepositUSD,
      depositNote: countryPolicy.depositNote,
      firstMonthBufferUSD,
      firstPaydayLagDays: countryPolicy.firstPaydayLagDays || 30,
      winterGearUSD: winterGearOutOfPocketUSD,
      totalDay1CashUSD
    },
    proofOfFunds,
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
    bilateral,
    corridorPolicy,
    cityPolicy: corridorPolicy.cityPolicy,
    workRights: countryPolicy.workRights || {
      shortTerm: 'Restricted to host university research internship.',
      longTerm: 'Check host country student/researcher permit limits.',
      spouseRights: 'Verify dependent work eligibility with local immigration.'
    },
    spousePolicy: {
      ...spousePolicy,
      active: accompanyingSpouse,
      extraVisaUSD: spouseVisaExtraUSD
    },
    timelineSteps: countryPolicy.timelineSteps || [],
    policyMeta: {
      lastVerified: countryPolicy.lastVerified || '2026-12',
      hasHandResearchedPack: Boolean(uniPolicy),
      hiddenFeeSummary: countryPolicy.hiddenFeeSummary,
      insiderAlerts: uniPolicy?.insiderAlerts?.length > 0
        ? uniPolicy.insiderAlerts
        : [
            `${university ? university.shortName : city.name} follows ${country.name}'s national visiting-researcher framework (${visaInfo.visaName}).`,
            `Campus Mobility: ${university?.transit?.internalShuttle || 'Verify internal university shuttles.'}`,
            `Typical Housing Deposit in ${country.name}: ${countryPolicy.depositMonths}× monthly rent (${countryPolicy.depositNote})`
          ]
    },
    sources,
    totals: {
      durationMonths,
      totalGrossUSD,
      totalTaxUSD,
      totalSocialSecUSD,
      totalRentUSD,
      totalUtilitiesUSD,
      totalFoodUSD,
      totalTelecomUSD,
      totalTransitUSD,
      totalHealthUSD,
      totalBenchFeesUSD,
      totalHiddenFeesUSD,
      totalAllExpensesUSD,
      totalVisaUSD: upfrontVisaUSD,
      totalWinterGearUSD: winterGearOutOfPocketUSD,
      totalNetAfterEverythingUSD,
      totalNetIncludingRefundUSD
    }
  };
}

// Reverse Break-Even Stipend Solver:
// Given current living expenses + desired monthly net savings target (USD), binary-search exact gross monthly stipend needed AFTER tax!
export function solveRequiredGrossStipend({
  country,
  city,
  university,
  citizenshipCode,
  stipendType,
  durationMonths,
  totalMonthlyLivingExpensesUSD,
  targetMonthlySavingsUSD = 0,
  amortizeVisaUSD = 0,
  liveRates = null
}) {
  const origin = getOriginByCode(citizenshipCode);
  const localUsdRate = getUsdRate(country.currency, country, liveRates);
  const requiredNetMonthlyUSD = Math.max(0, totalMonthlyLivingExpensesUSD + targetMonthlySavingsUSD + (amortizeVisaUSD / Math.max(1, durationMonths)));

  if (requiredNetMonthlyUSD <= 0) {
    return { requiredGrossUSD: 0, requiredGrossLocal: 0, effectiveTaxRateAtTarget: 0, requiredNetMonthlyUSD: 0 };
  }

  let effectiveType = stipendType;
  if (effectiveType === 'auto') {
    effectiveType = university?.stipendType || 'scholarship';
  }

  let lo = requiredNetMonthlyUSD;
  let hi = requiredNetMonthlyUSD * 2.5 + 500;

  for (let i = 0; i < 36; i++) {
    const midUSD = (lo + hi) / 2;
    const midAnnualLocal = (midUSD / localUsdRate) * 12;
    const midMonthlyLocal = midUSD / localUsdRate;
    const { annualTaxLocal } = computeAnnualTaxLocal({
      country, city, university, origin, annualLocal: midAnnualLocal, effectiveType, durationMonths
    });
    const { monthlySocialSecLocal } = computeMonthlySocialSecurityLocal({
      country, grossMonthlyLocal: midMonthlyLocal, effectiveType
    });
    const netUSD = midUSD - ((annualTaxLocal / 12) + monthlySocialSecLocal) * localUsdRate;
    if (netUSD < requiredNetMonthlyUSD) {
      lo = midUSD;
    } else {
      hi = midUSD;
    }
  }

  const requiredGrossUSD = hi;
  const requiredGrossLocal = localUsdRate > 0 ? requiredGrossUSD / localUsdRate : requiredGrossUSD;
  const effectiveTaxRateAtTarget = requiredGrossUSD > 0
    ? Math.max(0, ((requiredGrossUSD - requiredNetMonthlyUSD) / requiredGrossUSD) * 100)
    : 0;

  return {
    requiredGrossUSD,
    requiredGrossLocal,
    requiredNetMonthlyUSD,
    effectiveTaxRateAtTarget
  };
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

  const qualifiesForShortWaiver = (() => {
    if (!isShort || stipendType === 'employment' || !rule.shortWaiverVisa) return false;
    if (rule.shortWaiverVisa.citizens?.includes(citizenshipCode)) return true;
    if (EU_DESTS.has(destCountryCode) && ['five_eyes', 'western_waiver', 'schengen_annex2'].includes(visaGroup)) return true;
    if (destCountryCode === 'GB' && ['five_eyes', 'western_waiver', 'eu_eea', 'uk_eta_only', 'schengen_annex2'].includes(visaGroup)) return true;
    if (destCountryCode === 'CA' && ['five_eyes', 'western_waiver', 'eu_eea'].includes(visaGroup)) return true;
    if (['JP', 'KR', 'TW', 'NZ'].includes(destCountryCode) && ['five_eyes', 'western_waiver', 'eu_eea'].includes(visaGroup)) return true;
    return false;
  })();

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

  let govFeeOverride = tier.govFeeUSD;
  let visaNameOverride = tier.name;
  if (destCountryCode === 'GB' && !isShort && tier.ihsAnnualUSD) {
    const halfYears = Math.ceil(durationMonths / 6);
    const isStudentTrack = stipendType === 'scholarship' && Boolean(tier.ihsStudentAnnualUSD);
    const annualIhsUSD = isStudentTrack ? tier.ihsStudentAnnualUSD : tier.ihsAnnualUSD;
    const annualIhsGbpLabel = isStudentTrack ? '£776/yr Student Rate' : '£1,035/yr GAE Rate';
    if (isStudentTrack && tier.studentVisaFeeUSD) {
      govFeeOverride = tier.studentVisaFeeUSD;
      visaNameOverride = 'UK Student Visa — Visiting Research Student (>6 Mo)';
    }
    extraFee = Math.round((annualIhsUSD / 2) * halfYears);
    extraLabel = `2026 UK IHS (${annualIhsGbpLabel} × ${halfYears * 0.5} yr = ~$${extraFee})`;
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
    visaName: visaNameOverride,
    govFeeUSD: govFeeOverride,
    extraFeeUSD: extraFee + tbTestUSD,
    tbTestUSD,
    extraFeeLabel: extraLabel,
    totalFeeUSD: govFeeOverride + extraFee + tbTestUSD,
    processingDays: tier.processingDays,
    notes: tier.notes,
    shortTermMonths: rule.shortTermMonths,
    altTrack
  };
}

// Shareable Offer URL Helpers
export function buildShareableUrl(planner, displayCurrency) {
  const params = new URLSearchParams();
  if (planner.citizenshipCode) params.set('from', planner.citizenshipCode);
  if (planner.selectedUniId) {
    params.set('to', planner.selectedUniId);
  } else if (planner.selectedCountryCode && planner.selectedCityId) {
    params.set('cc', planner.selectedCountryCode);
    params.set('city', planner.selectedCityId);
    if (planner.customInstituteName) params.set('lab', planner.customInstituteName);
  }
  params.set('s', String(planner.stipendAmount));
  params.set('c', planner.inputCurrency);
  params.set('m', String(planner.durationMonths));
  params.set('ht', planner.housingTier);
  if (planner.housingTier === 'private') params.set('htype', planner.housingType);
  if (planner.customRentUSD !== '') params.set('rent', String(planner.customRentUSD));
  params.set('ins', planner.insuranceCovered ? '1' : '0');
  params.set('bench', planner.benchFeeCovered ? '1' : '0');
  if (planner.customBenchFeeUSD !== '') params.set('bfee', String(planner.customBenchFeeUSD));
  params.set('meal', planner.mealPerk);
  params.set('season', planner.arrivalSeason);
  if (planner.ownsWinterGear) params.set('gear', '1');
  if (planner.accompanyingSpouse) params.set('sp', '1');
  if (planner.stipendType && planner.stipendType !== 'auto') params.set('stype', planner.stipendType);
  if (displayCurrency) params.set('vc', displayCurrency);
  return `${window.location.origin}${window.location.pathname}?${params.toString()}`;
}

export function parseShareableUrl(searchString, universities, countries) {
  const params = new URLSearchParams(searchString || '');
  const toId = params.get('to');
  const cc = params.get('cc');
  const cityId = params.get('city');
  if (!toId && (!cc || !cityId)) return null;

  let countryCode = cc || '';
  let resolvedCityId = cityId || '';
  let uniId = '';

  if (toId) {
    const uni = universities.find(u => u.id === toId);
    if (!uni) return null;
    uniId = uni.id;
    countryCode = uni.countryCode;
    resolvedCityId = uni.cityId;
  } else {
    const country = countries.find(c => c.code === cc);
    if (!country || !country.cities.some(ct => ct.id === cityId)) return null;
  }

  return {
    patch: {
      selectedCountryCode: countryCode,
      selectedCityId: resolvedCityId,
      selectedUniId: uniId,
      customInstituteName: params.get('lab') || '',
      citizenshipCode: params.get('from') || 'IN',
      stipendAmount: params.get('s') !== null ? Number(params.get('s')) : 1000,
      inputCurrency: params.get('c') || 'USD',
      durationMonths: params.get('m') ? Math.max(1, Number(params.get('m'))) : 6,
      housingTier: ['provided', 'subsidized', 'private'].includes(params.get('ht')) ? params.get('ht') : 'private',
      housingType: params.get('htype') === 'studio' ? 'studio' : 'shared',
      customRentUSD: params.get('rent') || '',
      insuranceCovered: params.get('ins') === '1',
      benchFeeCovered: params.get('bench') !== '0',
      customBenchFeeUSD: params.get('bfee') || '',
      mealPerk: ['included', 'subsidized_mess', 'self_funded'].includes(params.get('meal')) ? params.get('meal') : 'self_funded',
      arrivalSeason: ['winter', 'spring', 'summer', 'autumn'].includes(params.get('season')) ? params.get('season') : 'summer',
      ownsWinterGear: params.get('gear') === '1',
      accompanyingSpouse: params.get('sp') === '1',
      stipendType: params.get('stype') || 'auto'
    },
    viewCurrency: params.get('vc') || null
  };
}

export function getMatchedFellowships(originCode, destCountryCode) {
  const matched = FELLOWSHIPS.filter(f => {
    const destOk = f.destCountries.includes(destCountryCode);
    const origOk = f.originCountries.includes('ALL') || f.originCountries.includes(originCode);
    return destOk && origOk;
  });
  return matched.sort((a, b) => {
    const aExact = !a.originCountries.includes('ALL') ? 0 : 1;
    const bExact = !b.originCountries.includes('ALL') ? 0 : 1;
    return aExact - bExact;
  });
}

export function buildPreDepartureTimeline(steps, startDateStr) {
  const base = startDateStr ? new Date(startDateStr + 'T00:00:00') : new Date(Date.now() + 120 * 86400000);
  const validBase = Number.isNaN(base.getTime()) ? new Date(Date.now() + 120 * 86400000) : base;
  return (steps || []).map(step => {
    const d = new Date(validBase.getTime() + step.offsetDays * 86400000);
    const label = step.offsetDays < 0
      ? `T${step.offsetDays}d`
      : step.offsetDays === 0
        ? 'Day 1'
        : `T+${step.offsetDays}d`;
    return {
      ...step,
      marker: label,
      dateFormatted: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      isPast: d.getTime() < Date.now()
    };
  });
}

export function buildPolicyReportUrl({ university, country, city, origin, durationMonths, visaName, policyVersion }) {
  const target = university ? `${university.name} (${country.name})` : `${city.name}, ${country.name}`;
  const title = `[Policy Update] ${target} — ${country.code} (v${policyVersion})`;
  const body = [
    '### Policy / Data Correction Report',
    `- **Corridor:** ${origin.name} (${origin.code}) -> ${target}`,
    `- **Duration Checked:** ${durationMonths} months`,
    `- **Displayed Visa Track:** ${visaName}`,
    `- **Policy Registry Version:** v${policyVersion}`,
    '',
    '### What changed or needs updating?',
    '(Describe the updated visa fee, proof-of-funds floor, bench fee, semester ticket, or tax rule and paste the official link/PDF below.)',
    '',
    '- **Official Source URL / PDF:** '
  ].join('\n');
  const base = ['https:', '', 'github.com', 'ArnabIITP', 'stipendscope', 'issues', 'new'].join('/');
  return `${base}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}&labels=policy-update`;
}
