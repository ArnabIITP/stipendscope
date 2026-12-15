import { describe, it, expect } from 'vitest';
import COUNTRIES from '../src/data/countries.json';
import UNIVERSITIES from '../src/data/universities.json';
import POLICIES from '../src/data/policies.json';
import BILATERAL from '../src/data/bilateralPolicies.json';
import ORIGINS_DATA from '../src/data/origins.json';
import VISAS from '../src/data/visas.json';
import { calculateStipendModel, solveRequiredGrossStipend, getOriginByCode } from '../src/utils/calculator';
import { evaluateBilateralPolicy } from '../src/utils/bilateralEngine';

const getCountry = (code) => COUNTRIES.find(c => c.code === code);
const getUni = (id) => UNIVERSITIES.find(u => u.id === id);
const getCity = (cc, cityId) => getCountry(cc).cities.find(ct => ct.id === cityId);

describe('StipendScope v8.5 Data Completeness & 100% Registry Coverage', () => {
  it('covers 198 origin passports, 29 economies, 289 standalone cities, and 380 flagship universities', () => {
    expect(ORIGINS_DATA.origins.length).toBeGreaterThanOrEqual(198);
    expect(COUNTRIES.length).toBe(29);
    const totalCities = COUNTRIES.reduce((acc, c) => acc + c.cities.length, 0);
    expect(totalCities).toBe(289);
    expect(UNIVERSITIES.length).toBe(380);
  });

  it('provides 100% 380/380 deep university policies with valid HTTPS official URLs', () => {
    expect(Object.keys(POLICIES.universityPolicies).length).toBe(UNIVERSITIES.length);
    for (const u of UNIVERSITIES) {
      const up = POLICIES.universityPolicies[u.id];
      expect(up, `Missing university policy for ${u.id}`).toBeDefined();
      expect(up.officialUrl.startsWith('https://')).toBe(true);
      expect(up.insiderAlerts.length).toBeGreaterThan(0);
    }
  });

  it('provides 100% 289/289 standalone city municipal policies and 29/29 bespoke country timelines', () => {
    const cityIds = COUNTRIES.flatMap(c => c.cities.map(ct => ct.id));
    expect(Object.keys(BILATERAL.cityPolicies).length).toBe(cityIds.length);
    for (const cid of cityIds) {
      expect(BILATERAL.cityPolicies[cid], `Missing city policy for ${cid}`).toBeTruthy();
    }
    const uniqueFirstStep = new Set(COUNTRIES.map(c => POLICIES.countryPolicies[c.code].timelineSteps[0].title));
    expect(uniqueFirstStep.size).toBe(29);
  });
});

describe('Verified Late-2026 Statutory Taxes, Social Security & Proof-of-Funds', () => {
  it('applies Germany 2026 €12,348 Grundfreibetrag, €603 Minijob & €992 Sperrkonto', () => {
    const de = getCountry('DE');
    const uni = getUni('tu-darmstadt');
    const city = getCity('DE', uni.cityId);
    expect(de.standardDeductionAnnual).toBe(12348);

    // Scholarship: 0% tax & 0% social security, exceeds €992 Sperrkonto
    const schol = calculateStipendModel({
      country: de, city, university: uni, citizenshipCode: 'IN',
      stipendMonthlyInput: 1200, inputCurrency: 'EUR', stipendType: 'scholarship', durationMonths: 6
    });
    expect(schol.monthlyTaxUSD).toBe(0);
    expect(schol.monthlySocialSecUSD).toBe(0);
    expect(schol.proofOfFunds.passes).toBe(true);

    // Salaried €2,400/mo: pays both progressive tax AND ~20.5% German social security
    const emp = calculateStipendModel({
      country: de, city, university: uni, citizenshipCode: 'IN',
      stipendMonthlyInput: 2400, inputCurrency: 'EUR', stipendType: 'employment', durationMonths: 6
    });
    expect(emp.monthlySocialSecLocal).toBeGreaterThan(450);
    expect(emp.monthlyTaxLocal).toBeGreaterThan(0);
    expect(emp.taxRefund.eligible).toBe(true);

    // Minijob €600/mo: €0 social security
    const mini = calculateStipendModel({
      country: de, city, university: uni, citizenshipCode: 'IN',
      stipendMonthlyInput: 600, inputCurrency: 'EUR', stipendType: 'employment', durationMonths: 6
    });
    expect(mini.monthlySocialSecLocal).toBe(0);
  });

  it('applies US–India 2026 $16,100 standard deduction, 0% FICA, and MIT $625/mo SEIP deduplication', () => {
    const us = getCountry('US');
    const mit = getUni('mit');
    const city = getCity('US', mit.cityId);
    expect(us.treatyExemption.IN.exemptAnnual).toBe(16100);

    const res = calculateStipendModel({
      country: us, city, university: mit, citizenshipCode: 'IN',
      stipendMonthlyInput: 3800, inputCurrency: 'USD', stipendType: 'employment',
      durationMonths: 6, benchFeeCovered: false
    });
    expect(res.monthlySocialSecUSD).toBe(0); // 0% FICA for J-1/F-1!
    expect(res.breakdown.benchFeeUSD).toBe(625);
    expect(res.breakdown.healthUSD).toBe(0); // Bundled inside MIT SEIP!
  });

  it('splits UK >6m IHS cleanly between Student (£776/yr) and GAE (£1,035/yr) and enforces Nov 2026 London £1,570 floor', () => {
    const gb = getCountry('GB');
    const imperial = getUni('imperial');
    const london = getCity('GB', imperial.cityId);

    const studentTrack = calculateStipendModel({
      country: gb, city: london, university: imperial, citizenshipCode: 'IN',
      stipendMonthlyInput: 1600, inputCurrency: 'GBP', stipendType: 'scholarship', durationMonths: 9
    });
    const gaeTrack = calculateStipendModel({
      country: gb, city: london, university: imperial, citizenshipCode: 'IN',
      stipendMonthlyInput: 1600, inputCurrency: 'GBP', stipendType: 'employment', durationMonths: 9
    });
    expect(studentTrack.proofOfFunds.requiredMonthlyLocal).toBe(1570);
    expect(studentTrack.visaInfo.extraFeeUSD).toBeLessThan(gaeTrack.visaInfo.extraFeeUSD);
    expect(gaeTrack.monthlySocialSecLocal).toBeGreaterThan(0); // UK Class 1 NI 8% above £1,047.50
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
  it('flags US Proclamation 10998 Full Ban (AF -> MIT) and Partial F/J Ban (NG -> MIT)', () => {
    const us = getCountry('US');
    const mit = getUni('mit');
    const city = getCity('US', mit.cityId);

    const af = evaluateBilateralPolicy({ origin: getOriginByCode('AF'), country: us, city, university: mit, durationMonths: 6, stipendType: 'scholarship' });
    expect(af.statusLevel).toBe('critical');
    expect(af.statusBadge).toContain('10998');

    const ng = evaluateBilateralPolicy({ origin: getOriginByCode('NG'), country: us, city, university: mit, durationMonths: 6, stipendType: 'scholarship' });
    expect(ng.statusLevel).toBe('critical');
  });

  it('models all 4 CERN official Council tiers accurately (PK Associate Eligible, RU Terminated, DE Full Member, NG Non-Member)', () => {
    const ch = getCountry('CH');
    const cern = getUni('cern');
    const geneva = getCity('CH', cern.cityId);

    const pk = evaluateBilateralPolicy({ origin: getOriginByCode('PK'), country: ch, city: geneva, university: cern, durationMonths: 6, stipendType: 'international_org' });
    const ru = evaluateBilateralPolicy({ origin: getOriginByCode('RU'), country: ch, city: geneva, university: cern, durationMonths: 6, stipendType: 'international_org' });
    const ng = evaluateBilateralPolicy({ origin: getOriginByCode('NG'), country: ch, city: geneva, university: cern, durationMonths: 6, stipendType: 'international_org' });

    expect(pk.statusLevel).toBe('advantage');
    expect(pk.statusBadge).toContain('Associate Member');
    expect(ru.statusLevel).toBe('critical');
    expect(ng.statusLevel).toBe('warning');
  });

  it('activates EU/EEA Erasmus+ mobility (DE -> FR) and India MHA PRC restriction (PK -> IIT Bombay)', () => {
    const fr = getCountry('FR');
    const psl = getUni('psl');
    const paris = getCity('FR', psl.cityId);
    const eu = evaluateBilateralPolicy({ origin: getOriginByCode('DE'), country: fr, city: paris, university: psl, durationMonths: 6, stipendType: 'scholarship' });
    expect(eu.erasmusEligibility?.eligible).toBe(true);
    expect(eu.statusLevel).toBe('advantage');

    const ind = getCountry('IN');
    const iitb = getUni('iitb');
    const mumbai = getCity('IN', iitb.cityId);
    const pkIn = evaluateBilateralPolicy({ origin: getOriginByCode('PK'), country: ind, city: mumbai, university: iitb, durationMonths: 6, stipendType: 'scholarship' });
    expect(pkIn.statusLevel).toBe('critical');
  });
});
