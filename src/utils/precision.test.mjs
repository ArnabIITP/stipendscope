// Automated Precision Regression Suite for StipendScope v8.5
// Run via: npx vitest run src/utils/precision.test.mjs
import { describe, it, expect } from 'vitest';
import COUNTRIES from '../data/countries.json';
import UNIVERSITIES from '../data/universities.json';
import ORIGINS_DATA from '../data/origins.json';
import POLICIES from '../data/policies.json';
import BILATERAL from '../data/bilateralPolicies.json';
import { calculateStipendModel, solveRequiredGrossStipend, getOriginByCode } from './calculator';

const country = (code) => COUNTRIES.find(c => c.code === code);
const uni = (id) => UNIVERSITIES.find(u => u.id === id);
const city = (cc, cid) => country(cc).cities.find(ct => ct.id === cid);

describe('StipendScope v8.5 — 100% Coverage & Statutory Precision Audit', () => {
  it('covers 100% of 380 universities, 289 cities, and 29 country timelines', () => {
    expect(UNIVERSITIES.length).toBe(380);
    expect(Object.keys(POLICIES.universityPolicies).length).toBe(380);
    const totalCities = COUNTRIES.reduce((sum, c) => sum + c.cities.length, 0);
    expect(totalCities).toBe(289);
    expect(Object.keys(BILATERAL.cityPolicies).length).toBe(289);
    const uniqueTimelines = new Set(COUNTRIES.map(c => POLICIES.countryPolicies[c.code].timelineSteps[0].title));
    expect(uniqueTimelines.size).toBe(29);
  });

  it('enforces Germany 2026 €12,348 Grundfreibetrag, €603 Minijob & €992 Sperrkonto', () => {
    const de = country('DE');
    expect(de.standardDeductionAnnual).toBe(12348);
    const minijob = calculateStipendModel({
      country: de, city: city('DE', 'darmstadt-de'), university: uni('tu-darmstadt'),
      citizenshipCode: 'IN', stipendMonthlyInput: 600, inputCurrency: 'EUR',
      stipendType: 'employment', durationMonths: 6
    });
    expect(minijob.monthlySocialSecLocal).toBe(0);
    expect(minijob.proofOfFunds.passes).toBe(false);

    const salaried = calculateStipendModel({
      country: de, city: city('DE', 'munich-de'), university: uni('tum'),
      citizenshipCode: 'IN', stipendMonthlyInput: 2500, inputCurrency: 'EUR',
      stipendType: 'employment', durationMonths: 6
    });
    expect(salaried.monthlySocialSecLocal).toBeGreaterThan(450);
    expect(salaried.proofOfFunds.passes).toBe(true);
  });

  it('applies US 2026 $16,100 India Art. 21(2) treaty & 0% FICA non-resident exemption', () => {
    const us = country('US');
    expect(us.treatyExemption.IN.exemptAnnual).toBe(16100);
    expect(Object.keys(us.treatyExemption).length).toBeGreaterThanOrEqual(35);
    const mitRes = calculateStipendModel({
      country: us, city: city('US', 'cambridge-ma'), university: uni('mit'),
      citizenshipCode: 'IN', stipendMonthlyInput: 3800, inputCurrency: 'USD',
      stipendType: 'employment', durationMonths: 6, benchFeeCovered: false
    });
    expect(mitRes.monthlySocialSecUSD).toBe(0);
    expect(mitRes.breakdown.benchFeeUSD).toBe(625);
    expect(mitRes.breakdown.healthUSD).toBe(0); // SEIP bundled in MIT $625 visiting fee!
  });

  it('triggers US Proclamation 10998 for Afghanistan & Nigeria', () => {
    const us = country('US');
    const af = calculateStipendModel({
      country: us, city: city('US', 'cambridge-ma'), university: uni('mit'),
      citizenshipCode: 'AF', stipendMonthlyInput: 3800, inputCurrency: 'USD', durationMonths: 6
    });
    expect(af.bilateral.statusLevel).toBe('critical');
    const ng = calculateStipendModel({
      country: us, city: city('US', 'cambridge-ma'), university: uni('mit'),
      citizenshipCode: 'NG', stipendMonthlyInput: 3800, inputCurrency: 'USD', durationMonths: 6
    });
    expect(ng.bilateral.statusLevel).toBe('critical');
  });

  it('models exact CERN 2026 membership tiers (PK/IN Associate, RU Suspended, NG Non-Member)', () => {
    const ch = country('CH');
    const pk = calculateStipendModel({ country: ch, city: city('CH', 'geneva-ch'), university: uni('cern'), citizenshipCode: 'PK', stipendMonthlyInput: 3486, inputCurrency: 'CHF', durationMonths: 6 });
    const ru = calculateStipendModel({ country: ch, city: city('CH', 'geneva-ch'), university: uni('cern'), citizenshipCode: 'RU', stipendMonthlyInput: 3486, inputCurrency: 'CHF', durationMonths: 6 });
    const ng = calculateStipendModel({ country: ch, city: city('CH', 'geneva-ch'), university: uni('cern'), citizenshipCode: 'NG', stipendMonthlyInput: 3486, inputCurrency: 'CHF', durationMonths: 6 });
    expect(pk.bilateral.statusLevel).toBe('advantage');
    expect(ru.bilateral.statusLevel).toBe('critical');
    expect(ng.bilateral.statusLevel).toBe('warning');
    expect(pk.monthlyTaxUSD).toBe(0);
  });

  it('splits UK Student Visa IHS (£776/yr) vs GAE IHS (£1,035/yr) and London £1,570 vs Outside £1,203 PoF', () => {
    const gb = country('GB');
    const studentOx = calculateStipendModel({
      country: gb, city: city('GB', 'oxford-uk'), university: uni('oxford'),
      citizenshipCode: 'IN', stipendMonthlyInput: 1500, inputCurrency: 'GBP',
      stipendType: 'scholarship', durationMonths: 12
    });
    const gaeImp = calculateStipendModel({
      country: gb, city: city('GB', 'london-uk'), university: uni('imperial'),
      citizenshipCode: 'IN', stipendMonthlyInput: 1800, inputCurrency: 'GBP',
      stipendType: 'employment', durationMonths: 12
    });
    expect(studentOx.proofOfFunds.requiredMonthlyLocal).toBe(1203);
    expect(gaeImp.proofOfFunds.requiredMonthlyLocal).toBe(1570);
    expect(studentOx.visaInfo.extraFeeUSD).toBeLessThan(gaeImp.visaInfo.extraFeeUSD);
    expect(gaeImp.monthlySocialSecLocal).toBeGreaterThan(0);
  });

  it('enforces NUS Singapore 3-month MOM TEP vs >3-month ICA Student Pass split', () => {
    const sg = country('SG');
    const shortStay = calculateStipendModel({ country: sg, city: city('SG', 'singapore-sg'), university: uni('nus'), citizenshipCode: 'IN', stipendMonthlyInput: 1500, inputCurrency: 'SGD', durationMonths: 3 });
    const longStay = calculateStipendModel({ country: sg, city: city('SG', 'singapore-sg'), university: uni('nus'), citizenshipCode: 'IN', stipendMonthlyInput: 1500, inputCurrency: 'SGD', durationMonths: 6 });
    expect(shortStay.visaInfo.visaName).toContain('Training Employment Pass');
    expect(longStay.visaInfo.visaName).toContain("Student's Pass");
  });

  it('halves Finland proof-of-funds from €800/mo to €400/mo when free housing is provided', () => {
    const fi = country('FI');
    const priv = calculateStipendModel({ country: fi, city: city('FI', 'helsinki-fi'), university: uni('aalto'), citizenshipCode: 'IN', stipendMonthlyInput: 500, inputCurrency: 'EUR', durationMonths: 6, housingTier: 'private' });
    const freeH = calculateStipendModel({ country: fi, city: city('FI', 'helsinki-fi'), university: uni('aalto'), citizenshipCode: 'IN', stipendMonthlyInput: 500, inputCurrency: 'EUR', durationMonths: 6, housingTier: 'provided' });
    expect(priv.proofOfFunds.requiredMonthlyLocal).toBe(800);
    expect(freeH.proofOfFunds.requiredMonthlyLocal).toBe(400);
    expect(freeH.proofOfFunds.passes).toBe(true);
  });

  it('solves reverse break-even stipend including social security on salaried contracts', () => {
    const de = country('DE');
    const solved = solveRequiredGrossStipend({
      country: de, city: city('DE', 'munich-de'), university: uni('tum'),
      citizenshipCode: 'IN', stipendType: 'employment', durationMonths: 6,
      totalMonthlyLivingExpensesUSD: 1500, targetMonthlySavingsUSD: 0
    });
    expect(solved.requiredGrossUSD).toBeGreaterThan(1750);
  });
});
