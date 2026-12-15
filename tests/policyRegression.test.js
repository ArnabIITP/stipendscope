import { describe, it, expect } from 'vitest';
import COUNTRIES from '../src/data/countries.json';
import UNIVERSITIES from '../src/data/universities.json';
import POLICIES from '../src/data/policies.json';
import BILATERAL from '../src/data/bilateralPolicies.json';
import ORIGINS_DATA from '../src/data/origins.json';
import FELLOWSHIPS from '../src/data/fellowships.json';
import { calculateStipendModel, solveRequiredGrossStipend } from '../src/utils/calculator';

const getCountry = (code) => COUNTRIES.find(c => c.code === code);
const getUni = (id) => UNIVERSITIES.find(u => u.id === id);
const getCity = (cc, cityId) => getCountry(cc).cities.find(ct => ct.id === cityId);

describe('StipendScope v9.1 — 100% Data Completeness & Registry Coverage', () => {
  it('covers 198+ passports, 30 economies (incl. standalone Hong Kong SAR), 289 cities, and 380 flagship universities', () => {
    expect(ORIGINS_DATA.origins.length).toBeGreaterThanOrEqual(198);
    expect(COUNTRIES.length).toBe(30);
    expect(getCountry('HK')?.currency).toBe('HKD');
    const totalCities = COUNTRIES.reduce((acc, c) => acc + c.cities.length, 0);
    expect(totalCities).toBe(289);
    expect(UNIVERSITIES.length).toBe(380);
  });

  it('provides 100% 380/380 deep university policies, 289/289 city policies, 30/30 bespoke timelines, and 30/30 fellowships', () => {
    expect(Object.keys(POLICIES.universityPolicies).length).toBe(380);
    for (const u of UNIVERSITIES) {
      const up = POLICIES.universityPolicies[u.id];
      expect(up, `Missing uni policy ${u.id}`).toBeDefined();
      expect(up.officialUrl.startsWith('https://')).toBe(true);
    }

    const cityIds = COUNTRIES.flatMap(c => c.cities.map(ct => ct.id));
    expect(Object.keys(BILATERAL.cityPolicies).length).toBe(289);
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
  it('applies Germany 2026 €12,348 Grundfreibetrag, €603 Minijob, sliding Midijob SS & net-pay €992 Sperrkonto', () => {
    const de = getCountry('DE');
    const uni = getUni('tu-darmstadt');
    const city = getCity('DE', uni.cityId);
    expect(de.standardDeductionAnnual).toBe(12348);

    // Minijob €600/mo -> €0 social security
    const minijob = calculateStipendModel({
      country: de, city, university: uni, citizenshipCode: 'IN',
      stipendMonthlyInput: 600, inputCurrency: 'EUR', stipendType: 'employment', durationMonths: 6
    });
    expect(minijob.monthlySocialSecLocal).toBe(0);
    expect(minijob.proofOfFunds.passes).toBe(false);

    // €1,100/mo salaried contract pays German Midijob social security -> net dips below €992 Sperrkonto!
    const salariedMid = calculateStipendModel({
      country: de, city, university: uni, citizenshipCode: 'IN',
      stipendMonthlyInput: 1100, inputCurrency: 'EUR', stipendType: 'employment', durationMonths: 6
    });
    expect(salariedMid.monthlySocialSecLocal).toBeGreaterThan(50);
    expect(salariedMid.proofOfFunds.passes).toBe(false);
    expect(salariedMid.proofOfFunds.gapTotalUSD).toBeGreaterThan(0);

    // Same €1,100/mo as tax-free Stipendium -> 0% tax, 0% SS -> passes €992 Sperrkonto!
    const schol = calculateStipendModel({
      country: de, city, university: uni, citizenshipCode: 'IN',
      stipendMonthlyInput: 1100, inputCurrency: 'EUR', stipendType: 'scholarship', durationMonths: 6
    });
    expect(schol.monthlySocialSecLocal).toBe(0);
    expect(schol.proofOfFunds.passes).toBe(true);

    // €2,500/mo salaried -> full ~20.5% SS, passes Sperrkonto
    const salariedHigh = calculateStipendModel({
      country: de, city: getCity('DE', 'munich-de'), university: getUni('tum'), citizenshipCode: 'IN',
      stipendMonthlyInput: 2500, inputCurrency: 'EUR', stipendType: 'employment', durationMonths: 6
    });
    expect(salariedHigh.monthlySocialSecLocal).toBeGreaterThan(450);
    expect(salariedHigh.proofOfFunds.passes).toBe(true);
  });

  it('enforces US 2026 $16,100 India treaty, non-conforming state tax (CA vs MA), 0% FICA & MIT SEIP bundling', () => {
    const us = getCountry('US');
    const stanford = getUni('stanford');
    const caCity = getCity('US', stanford.cityId);
    const mit = getUni('mit');
    const maCity = getCity('US', mit.cityId);

    expect(us.treatyExemption.IN.exemptAnnual).toBe(16100);
    expect(Object.keys(us.treatyExemption).length).toBeGreaterThanOrEqual(35);

    // $1,300/mo = $15,600/yr (< $16,100 federal treaty): California (non-conforming) still taxes state income; Massachusetts conforms ($0)
    const caRes = calculateStipendModel({
      country: us, city: caCity, university: stanford, citizenshipCode: 'IN',
      stipendMonthlyInput: 1300, inputCurrency: 'USD', stipendType: 'employment', durationMonths: 6
    });
    const maRes = calculateStipendModel({
      country: us, city: maCity, university: mit, citizenshipCode: 'IN',
      stipendMonthlyInput: 1300, inputCurrency: 'USD', stipendType: 'employment', durationMonths: 6
    });
    expect(caRes.monthlyTaxUSD).toBeGreaterThan(50);
    expect(maRes.monthlyTaxUSD).toBe(0);
    expect(caRes.monthlySocialSecUSD).toBe(0); // 0% FICA!

    // MIT $625/mo SEIP bundles health insurance (no double-charging!)
    const mitBench = calculateStipendModel({
      country: us, city: maCity, university: mit, citizenshipCode: 'IN',
      stipendMonthlyInput: 3800, inputCurrency: 'USD', stipendType: 'employment',
      durationMonths: 6, benchFeeCovered: false
    });
    expect(mitBench.breakdown.benchFeeUSD).toBe(625);
    expect(mitBench.breakdown.healthUSD).toBe(0);
  });

  it('models standalone Hong Kong SAR (HKD, HK$145,000 2026/27 allowance, 0% MPF, ImmD e-Visa, bilateral advantage)', () => {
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
    expect(res.monthlySocialSecUSD).toBe(0);
    expect(res.visaInfo.govFeeUSD).toBe(30);
    expect(res.bilateral).toBeDefined();
    expect(res.bilateral.statusLevel).toBe('advantage');
  });

  it('splits UK Student IHS (£776/yr) vs GAE IHS (£1,035/yr) and London £1,570 vs Outside £1,203 PoF', () => {
    const gb = getCountry('GB');
    const studentOx = calculateStipendModel({
      country: gb, city: getCity('GB', 'oxford-uk'), university: getUni('oxford'),
      citizenshipCode: 'IN', stipendMonthlyInput: 1500, inputCurrency: 'GBP',
      stipendType: 'scholarship', durationMonths: 12
    });
    const gaeImp = calculateStipendModel({
      country: gb, city: getCity('GB', 'london-uk'), university: getUni('imperial'),
      citizenshipCode: 'IN', stipendMonthlyInput: 1800, inputCurrency: 'GBP',
      stipendType: 'employment', durationMonths: 12
    });
    expect(studentOx.proofOfFunds.requiredMonthlyLocal).toBe(1203);
    expect(gaeImp.proofOfFunds.requiredMonthlyLocal).toBe(1570);
    expect(studentOx.visaInfo.extraFeeUSD).toBeLessThan(gaeImp.visaInfo.extraFeeUSD);
    expect(gaeImp.monthlySocialSecLocal).toBeGreaterThan(0);
  });

  it('enforces NUS Singapore 3-month MOM TEP vs >3-month ICA Student Pass split & Finland €800 -> €400 housing discount', () => {
    const sg = getCountry('SG');
    const shortStay = calculateStipendModel({ country: sg, city: getCity('SG', 'singapore-sg'), university: getUni('nus'), citizenshipCode: 'IN', stipendMonthlyInput: 1500, inputCurrency: 'SGD', durationMonths: 3 });
    const longStay = calculateStipendModel({ country: sg, city: getCity('SG', 'singapore-sg'), university: getUni('nus'), citizenshipCode: 'IN', stipendMonthlyInput: 1500, inputCurrency: 'SGD', durationMonths: 6 });
    expect(shortStay.visaInfo.visaName).toContain('Training Employment Pass');
    expect(longStay.visaInfo.visaName).toContain("Student's Pass");

    const fi = getCountry('FI');
    const priv = calculateStipendModel({ country: fi, city: getCity('FI', 'helsinki-fi'), university: getUni('aalto'), citizenshipCode: 'IN', stipendMonthlyInput: 500, inputCurrency: 'EUR', durationMonths: 6, housingTier: 'private' });
    const freeH = calculateStipendModel({ country: fi, city: getCity('FI', 'helsinki-fi'), university: getUni('aalto'), citizenshipCode: 'IN', stipendMonthlyInput: 500, inputCurrency: 'EUR', durationMonths: 6, housingTier: 'provided' });
    expect(priv.proofOfFunds.requiredMonthlyLocal).toBe(800);
    expect(freeH.proofOfFunds.requiredMonthlyLocal).toBe(400);
    expect(freeH.proofOfFunds.passes).toBe(true);
  });

  it('solves Reverse Break-Even Gross Stipend accurately including Social Security', () => {
    const de = getCountry('DE');
    const solved = solveRequiredGrossStipend({
      country: de, city: getCity('DE', 'munich-de'), university: getUni('tum'),
      citizenshipCode: 'IN', stipendType: 'employment', durationMonths: 6,
      totalMonthlyLivingExpensesUSD: 1400, targetMonthlySavingsUSD: 300
    });
    expect(solved.requiredGrossUSD).toBeGreaterThan(2000);
  });
});

describe('End-to-End Bilateral Sovereign Policy Engine (returned via calculateStipendModel().bilateral)', () => {
  it('flags US Proclamation 10998 bans (AF & NG -> MIT)', () => {
    const us = getCountry('US');
    const mit = getUni('mit');
    const city = getCity('US', mit.cityId);

    const af = calculateStipendModel({ country: us, city, university: mit, citizenshipCode: 'AF', stipendMonthlyInput: 3800, inputCurrency: 'USD', durationMonths: 6 });
    const ng = calculateStipendModel({ country: us, city, university: mit, citizenshipCode: 'NG', stipendMonthlyInput: 3800, inputCurrency: 'USD', durationMonths: 6 });
    expect(af.bilateral.statusLevel).toBe('critical');
    expect(ng.bilateral.statusLevel).toBe('critical');
  });

  it('models all CERN 2026 Council tiers (PK Associate Eligible, RU Terminated, NG Non-Member)', () => {
    const ch = getCountry('CH');
    const cern = getUni('cern');
    const geneva = getCity('CH', cern.cityId);

    const pk = calculateStipendModel({ country: ch, city: geneva, university: cern, citizenshipCode: 'PK', stipendMonthlyInput: 3486, inputCurrency: 'CHF', durationMonths: 6 });
    const ru = calculateStipendModel({ country: ch, city: geneva, university: cern, citizenshipCode: 'RU', stipendMonthlyInput: 3486, inputCurrency: 'CHF', durationMonths: 6 });
    const ng = calculateStipendModel({ country: ch, city: geneva, university: cern, citizenshipCode: 'NG', stipendMonthlyInput: 3486, inputCurrency: 'CHF', durationMonths: 6 });

    expect(pk.bilateral.statusLevel).toBe('advantage');
    expect(pk.monthlyTaxUSD).toBe(0);
    expect(ru.bilateral.statusLevel).toBe('critical');
    expect(ng.bilateral.statusLevel).toBe('warning');
  });

  it('activates EU Erasmus+ KA131 mobility (DE -> FR) and India MHA PRC restriction (PK -> IIT Bombay)', () => {
    const fr = getCountry('FR');
    const psl = getUni('psl');
    const eu = calculateStipendModel({ country: fr, city: getCity('FR', psl.cityId), university: psl, citizenshipCode: 'DE', stipendMonthlyInput: 750, inputCurrency: 'EUR', durationMonths: 6 });
    expect(eu.bilateral.erasmusEligibility?.eligible).toBe(true);
    expect(eu.bilateral.statusLevel).toBe('advantage');

    const ind = getCountry('IN');
    const iitb = getUni('iitb');
    const pkIn = calculateStipendModel({ country: ind, city: getCity('IN', iitb.cityId), university: iitb, citizenshipCode: 'PK', stipendMonthlyInput: 15000, inputCurrency: 'INR', durationMonths: 6 });
    expect(pkIn.bilateral.statusLevel).toBe('critical');
  });
});
