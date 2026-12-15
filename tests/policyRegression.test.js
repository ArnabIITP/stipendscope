import { describe, it, expect } from 'vitest';
import COUNTRIES from '../src/data/countries.json';
import UNIVERSITIES from '../src/data/universities.json';
import POLICIES from '../src/data/policies.json';
import BILATERAL from '../src/data/bilateralPolicies.json';
import ORIGINS_DATA from '../src/data/origins.json';
import FELLOWSHIPS from '../src/data/fellowships.json';
import { calculateStipendModel, solveRequiredGrossStipend, getOriginByCode } from '../src/utils/calculator';
import { evaluateBilateralPolicy } from '../src/utils/bilateralEngine';

const getCountry = (code) => COUNTRIES.find(c => c.code === code);
const getUni = (id) => UNIVERSITIES.find(u => u.id === id);
const getCity = (cc, cityId) => getCountry(cc).cities.find(ct => ct.id === cityId);

describe('StipendScope v9.0 Data Completeness & 100% Registry Coverage', () => {
  it('covers 198 passports, 30 economies (incl. standalone Hong Kong SAR), 289 cities, and 380 flagship universities', () => {
    expect(ORIGINS_DATA.origins.length).toBeGreaterThanOrEqual(198);
    expect(COUNTRIES.length).toBe(30);
    expect(getCountry('HK')?.currency).toBe('HKD');
    const totalCities = COUNTRIES.reduce((acc, c) => acc + c.cities.length, 0);
    expect(totalCities).toBe(289);
    expect(UNIVERSITIES.length).toBe(380);
  });

  it('provides 100% 380/380 deep university policies, 289/289 city policies, 30/30 bespoke timelines, and 30/30 fellowships', () => {
    expect(Object.keys(POLICIES.universityPolicies).length).toBe(UNIVERSITIES.length);
    for (const u of UNIVERSITIES) {
      const up = POLICIES.universityPolicies[u.id];
      expect(up, `Missing uni policy ${u.id}`).toBeDefined();
      expect(up.officialUrl.startsWith('https://')).toBe(true);
    }

    const cityIds = COUNTRIES.flatMap(c => c.cities.map(ct => ct.id));
    expect(Object.keys(BILATERAL.cityPolicies).length).toBe(cityIds.length);
    for (const cid of cityIds) {
      expect(BILATERAL.cityPolicies[cid], `Missing city policy ${cid}`).toBeTruthy();
    }

    const uniqueFirstStep = new Set(COUNTRIES.map(c => POLICIES.countryPolicies[c.code].timelineSteps[0].title));
    expect(uniqueFirstStep.size).toBe(30);

    const fDests = new Set(FELLOWSHIPS.flatMap(f => f.destCountries));
    for (const c of COUNTRIES) {
      expect(fDests.has(c.code), `Missing fellowship for ${c.code}`).toBe(true);
    }
  });
});

describe('Verified Late-2026 Taxes, State Treaty Conformity, Social Security & Net-Pay PoF', () => {
  it('evaluates Embassy Proof-of-Funds on NET take-home pay for salaried German contracts (exposing hidden blocked-account gaps)', () => {
    const de = getCountry('DE');
    const uni = getUni('tu-darmstadt');
    const city = getCity('DE', uni.cityId);
    expect(de.standardDeductionAnnual).toBe(12348);

    // €1,100/mo salaried contract pays German Midijob social security -> net drops below €992 Sperrkonto!
    const salaried = calculateStipendModel({
      country: de, city, university: uni, citizenshipCode: 'IN',
      stipendMonthlyInput: 1100, inputCurrency: 'EUR', stipendType: 'employment', durationMonths: 6
    });
    expect(salaried.monthlySocialSecLocal).toBeGreaterThan(50);
    expect(salaried.proofOfFunds.passes).toBe(false);
    expect(salaried.proofOfFunds.gapTotalUSD).toBeGreaterThan(0);

    // Same €1,100/mo as tax-free Stipendium -> 0% tax, 0% SS -> passes €992 Sperrkonto cleanly!
    const schol = calculateStipendModel({
      country: de, city, university: uni, citizenshipCode: 'IN',
      stipendMonthlyInput: 1100, inputCurrency: 'EUR', stipendType: 'scholarship', durationMonths: 6
    });
    expect(schol.monthlySocialSecLocal).toBe(0);
    expect(schol.proofOfFunds.passes).toBe(true);
  });

  it('enforces US non-conforming state tax treaties (California taxes federal treaty-exempt income; Massachusetts conforms)', () => {
    const us = getCountry('US');
    const stanford = getUni('stanford');
    const caCity = getCity('US', stanford.cityId);
    const mit = getUni('mit');
    const maCity = getCity('US', mit.cityId);

    // $1,300/mo = $15,600/yr (< $16,100 India Art. 21(2) federal treaty deduction!)
    // In California (non-conforming), state tax STILL applies!
    const caRes = calculateStipendModel({
      country: us, city: caCity, university: stanford, citizenshipCode: 'IN',
      stipendMonthlyInput: 1300, inputCurrency: 'USD', stipendType: 'employment', durationMonths: 6
    });
    // In Massachusetts (conforming), $15,600 < $16,100 -> $0 federal AND $0 state tax!
    const maRes = calculateStipendModel({
      country: us, city: maCity, university: mit, citizenshipCode: 'IN',
      stipendMonthlyInput: 1300, inputCurrency: 'USD', stipendType: 'employment', durationMonths: 6
    });
    expect(caRes.monthlyTaxUSD).toBeGreaterThan(50);
    expect(maRes.monthlyTaxUSD).toBe(0);
    expect(caRes.monthlySocialSecUSD).toBe(0); // 0% FICA for J-1/F-1!
  });

  it('models standalone Hong Kong SAR (HKD, HK$145,000 2026/27 allowance, 0% MPF, ImmD e-Visa)', () => {
    const hk = getCountry('HK');
    const hku = getUni('hku');
    const hkCity = getCity('HK', hku.cityId);
    expect(hk.standardDeductionAnnual).toBe(145000);
    expect(hku.countryCode).toBe('HK');
    expect(hku.defaultCurrency).toBe('HKD');

    const res = calculateStipendModel({
      country: hk, city: hkCity, university: hku, citizenshipCode: 'IN',
      stipendMonthlyInput: 15500, inputCurrency: 'HKD', stipendType: 'employment', durationMonths: 6
    });
    expect(res.monthlySocialSecUSD).toBe(0); // 0% MPF <=13m!
    expect(res.visaInfo.govFeeUSD).toBe(30); // ImmD HK$230 e-Visa!
    expect(res.bilateral.statusLevel).toBe('advantage');
  });

  it('solves Reverse Break-Even Gross Stipend accurately including Social Security', () => {
    const de = getCountry('DE');
    const uni = getUni('tum');
    const city = getCity('DE', uni.cityId);
    const solved = solveRequiredGrossStipend({
      country: de, city, university: uni, citizenshipCode: 'IN',
      stipendType: 'employment', durationMonths: 6,
      totalMonthlyLivingExpensesUSD: 1400, targetMonthlySavingsUSD: 300
    });
    expect(solved.requiredGrossUSD).toBeGreaterThan(2000);
  });
});

describe('Bilateral Sovereign Policy Engine (PP 10998, CERN, UK ATAS, EU Erasmus+, India PRC)', () => {
  it('flags US Proclamation 10998 bans and models all CERN Council tiers accurately', () => {
    const us = getCountry('US');
    const mit = getUni('mit');
    const af = evaluateBilateralPolicy({ origin: getOriginByCode('AF'), country: us, city: getCity('US', mit.cityId), university: mit, durationMonths: 6, stipendType: 'scholarship' });
    expect(af.statusLevel).toBe('critical');

    const ch = getCountry('CH');
    const cern = getUni('cern');
    const geneva = getCity('CH', cern.cityId);
    expect(evaluateBilateralPolicy({ origin: getOriginByCode('PK'), country: ch, city: geneva, university: cern, durationMonths: 6, stipendType: 'international_org' }).statusLevel).toBe('advantage');
    expect(evaluateBilateralPolicy({ origin: getOriginByCode('RU'), country: ch, city: geneva, university: cern, durationMonths: 6, stipendType: 'international_org' }).statusLevel).toBe('critical');
    expect(evaluateBilateralPolicy({ origin: getOriginByCode('NG'), country: ch, city: geneva, university: cern, durationMonths: 6, stipendType: 'international_org' }).statusLevel).toBe('warning');
  });
});
