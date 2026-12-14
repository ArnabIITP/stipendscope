import COUNTRIES from '../data/countries.json';
import VISA_DATA from '../data/visas.json';

export function getUsdRate(currencyCode, countryObj, liveRates) {
  if (currencyCode === 'USD') return 1.0;
  if (liveRates && liveRates[currencyCode]) return liveRates[currencyCode];
  if (countryObj && countryObj.currency === currencyCode) return countryObj.usdRate;
  const found = COUNTRIES.find(c => c.currency === currencyCode);
  return found ? found.usdRate : 1.0;
}

export function calculateTaxAndNet({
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
  includeLivingCosts,
  liveRates
}) {
  const inputUsdRate = getUsdRate(inputCurrency, country, liveRates);
  const localUsdRate = getUsdRate(country.currency, country, liveRates);

  const grossMonthlyUSD = stipendMonthlyInput * inputUsdRate;
  const grossMonthlyLocal = grossMonthlyUSD / localUsdRate;
  const annualizedLocal = grossMonthlyLocal * 12;

  // Determine effective stipend tax classification
  let effectiveType = stipendType;
  if (effectiveType === 'auto') {
    effectiveType = university?.stipendType || 'scholarship';
  }

  let annualTaxLocal = 0;
  let taxStatusBadge = '';
  let taxExplanation = country.stipendTaxRule;

  // International organizations (e.g., CERN) & Zero-tax jurisdictions (Saudi Arabia, UAE, Qatar)
  if (effectiveType === 'international_org' || university?.id === 'cern') {
    annualTaxLocal = 0;
    taxStatusBadge = '0% Tax — International Organization Privilege';
    taxExplanation = 'CERN and treaty-backed international organizations grant full exemption from Swiss federal, cantonal, and municipal income tax on subsistence allowances.';
  } else if (country.taxModel === 'zero_tax') {
    annualTaxLocal = 0;
    taxStatusBadge = '0% Tax — Tax-Free Jurisdiction';
  } else if (
    effectiveType === 'scholarship' &&
    ['CA', 'CH', 'GB', 'DE', 'FR', 'SE', 'DK', 'NO', 'FI', 'BE', 'AT', 'IE', 'IT', 'ES', 'SG', 'JP', 'KR', 'CN', 'TW', 'AU', 'NZ', 'IN', 'RU'].includes(country.code)
  ) {
    // Check country-specific scholarship caps (e.g. Finland €26,671/yr, France SMIC ~€21,600/yr)
    if (country.code === 'FI' && annualizedLocal > 26671) {
      const taxable = annualizedLocal - 26671;
      annualTaxLocal = computeProgressive(taxable, country.federalBracketsAnnual);
      taxStatusBadge = 'Exempt up to €26,671/yr (Excess Taxed)';
    } else if (country.code === 'FR' && annualizedLocal > 21600) {
      const taxable = annualizedLocal - 21600;
      annualTaxLocal = computeProgressive(taxable, country.federalBracketsAnnual);
      taxStatusBadge = 'Exempt up to SMIC Cap (Excess Taxed)';
    } else {
      annualTaxLocal = 0;
      taxStatusBadge = '0% Tax — Exempt Academic Scholarship/Fellowship';
    }
  } else {
    // Taxable stipend / paid research internship / US non-exempt stipend
    let taxableLocal = annualizedLocal;

    // Apply tax treaty exemption if applicable (e.g. US)
    if (country.treatyExemption && country.treatyExemption[citizenshipCode]) {
      const treaty = country.treatyExemption[citizenshipCode];
      if (treaty.exemptAnnual > 0) {
        taxableLocal = Math.max(0, taxableLocal - treaty.exemptAnnual);
      }
    }

    if (country.taxModel === 'flat_nonresident') {
      annualTaxLocal = taxableLocal * (country.flatRate || 0);
      taxStatusBadge = `${((country.flatRate || 0) * 100).toFixed(1)}% Flat Non-Resident Withholding`;
    } else {
      const deduction = country.standardDeductionAnnual || 0;
      const netTaxable = Math.max(0, taxableLocal - deduction);
      const fedTax = computeProgressive(netTaxable, country.federalBracketsAnnual || []);
      const stateTax = netTaxable * (city.stateTaxRate || 0);
      annualTaxLocal = fedTax + stateTax;

      // US non-resident scholarship/fellowship floor (14% federal withholding on non-treaty J-1/F-1 living stipends)
      if (country.code === 'US' && effectiveType === 'scholarship') {
        const treatyExempt = country.treatyExemption?.[citizenshipCode]?.exemptAnnual || 0;
        const usTaxable = Math.max(0, annualizedLocal - treatyExempt);
        const usWithholding = usTaxable * (0.14 + (city.stateTaxRate || 0));
        annualTaxLocal = usWithholding;
        taxStatusBadge = `14% Fed + ${(city.stateTaxRate * 100).toFixed(1)}% State (Non-Resident Stipend)`;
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

  // Housing & Cost of Living
  const defaultRentUSD = housingType === 'studio' ? city.rentStudioMonthlyUSD : city.rentSharedMonthlyUSD;
  const monthlyRentUSD = housingProvided
    ? 0
    : (customRentMonthlyUSD !== null && customRentMonthlyUSD !== '' && !Number.isNaN(Number(customRentMonthlyUSD))
        ? Number(customRentMonthlyUSD)
        : defaultRentUSD);

  const monthlyLivingUSD = includeLivingCosts
    ? (city.livingMonthlyUSD + city.transitMonthlyUSD + city.healthInsMonthlyUSD)
    : 0;

  const monthlyNetSavingsUSD = netAfterTaxMonthlyUSD - monthlyRentUSD - monthlyLivingUSD;

  // Visa calculation based on citizenship + destination + duration
  const visaInfo = getVisaBreakdown(citizenshipCode, country.code, durationMonths);

  // Total Duration Projections
  const totalGrossUSD = grossMonthlyUSD * durationMonths;
  const totalTaxUSD = monthlyTaxUSD * durationMonths;
  const totalRentUSD = monthlyRentUSD * durationMonths;
  const totalLivingUSD = monthlyLivingUSD * durationMonths;
  const totalOutOfPocketNetUSD = (monthlyNetSavingsUSD * durationMonths) - visaInfo.totalFeeUSD;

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
    netAfterTaxMonthlyUSD,
    monthlyRentUSD,
    defaultRentUSD,
    monthlyLivingUSD,
    livingBreakdown: {
      foodAndEssentials: city.livingMonthlyUSD,
      transit: city.transitMonthlyUSD,
      healthInsurance: city.healthInsMonthlyUSD
    },
    monthlyNetSavingsUSD,
    visaInfo,
    totals: {
      durationMonths,
      totalGrossUSD,
      totalTaxUSD,
      totalRentUSD,
      totalLivingUSD,
      totalVisaUSD: visaInfo.totalFeeUSD,
      totalNetAfterEverythingUSD: totalOutOfPocketNetUSD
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

export function getVisaBreakdown(citizenshipCode, destCountryCode, durationMonths) {
  if (citizenshipCode === destCountryCode) {
    return {
      isExempt: true,
      visaName: 'Domestic Citizen — No Visa Required',
      govFeeUSD: 0,
      extraFeeUSD: 0,
      extraFeeLabel: 'None',
      totalFeeUSD: 0,
      processingDays: 'Immediate',
      notes: 'You hold citizenship of the destination country; no immigration visa or permit fees apply.'
    };
  }

  const rule = VISA_RULES[destCountryCode];
  if (!rule) {
    return {
      isExempt: false,
      visaName: 'Academic / Research Visa',
      govFeeUSD: 100,
      extraFeeUSD: 0,
      extraFeeLabel: 'Standard consular fee',
      totalFeeUSD: 100,
      processingDays: '15–30 days',
      notes: 'Consult host university international office.'
    };
  }

  if (rule.exemptCitizens && rule.exemptCitizens.includes(citizenshipCode)) {
    return {
      isExempt: true,
      visaName: 'Visa-Exempt / Freedom of Movement Entry',
      govFeeUSD: 0,
      extraFeeUSD: 0,
      extraFeeLabel: 'Local municipality registration only (if >90 days)',
      totalFeeUSD: 0,
      processingDays: 'Immediate',
      notes: `Citizens of ${citizenshipCode} enjoy visa-free entry/residence rights in ${destCountryCode} for academic research.`
    };
  }

  const isShort = durationMonths <= rule.shortTermMonths;
  const tier = isShort ? rule.shortVisa : rule.longVisa;

  return {
    isExempt: false,
    tierLabel: isShort ? `Short-Term Track (≤${rule.shortTermMonths} mo)` : `Long-Term Track (>${rule.shortTermMonths} mo)`,
    visaName: tier.name,
    govFeeUSD: tier.govFeeUSD,
    extraFeeUSD: tier.extraFeeUSD,
    extraFeeLabel: tier.extraFeeLabel,
    totalFeeUSD: tier.govFeeUSD + tier.extraFeeUSD,
    processingDays: tier.processingDays,
    notes: tier.notes
  };
}
