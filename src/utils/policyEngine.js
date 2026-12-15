import CORRIDOR_POLICIES from '../data/corridorPolicies.json';
import CITY_POLICIES from '../data/cityPolicies.json';

const EU_EEA_DESTS = new Set(['DE', 'FR', 'NL', 'SE', 'DK', 'NO', 'FI', 'BE', 'AT', 'IE', 'IT', 'ES', 'LU']);
const EU_CH_DESTS = new Set([...EU_EEA_DESTS, 'CH']);

export function getCityPolicy(countryCode, cityId) {
  const base = CITY_POLICIES.countryMunicipalDefaults[countryCode] || {
    registrationRule: 'Register your address with local municipal/immigration authorities within 7–14 days of arrival.',
    housingLaw: 'Verify refundable deposit cap and signed rental contract before wiring upfront housing funds.',
    localTip: 'Confirm student transit discounts and local mobile SIM deals on Day 1.'
  };
  const override = CITY_POLICIES.cityOverrides[cityId] || {};
  return {
    registrationRule: override.registrationRule || base.registrationRule,
    housingLaw: override.housingLaw || base.housingLaw,
    localTip: override.localTip || base.localTip,
    hasCitySpecificLaw: Boolean(CITY_POLICIES.cityOverrides[cityId])
  };
}

export function evaluateCorridorPolicy({ origin, country, city, university, durationMonths, visaInfo }) {
  const orig = origin.code;
  const dest = country.code;
  const uniId = university?.id || '';
  const uniName = university ? university.shortName : `${city.name} (${country.name})`;
  const pairKey = `${orig}->${dest}`;

  const gateChecks = [];
  let tier = 'STANDARD'; // 'FAST_TRACK' | 'STANDARD' | 'SCREENING' | 'RESTRICTED'
  let headline = `Eligible — Standard ${country.name} Academic Research Corridor`;
  let normalVsExceptionNote = `${origin.name} passport holders are normally eligible to apply for research stays at ${uniName} under ${country.name}'s standard visa framework (${visaInfo.visaName}). Final entry always rests with ${country.name}'s sovereign immigration authority, even after receiving a university invitation.`;

  const upgradeTier = (candidate) => {
    const rank = { FAST_TRACK: 1, STANDARD: 2, SCREENING: 3, RESTRICTED: 4 };
    if (rank[candidate] > rank[tier] || (tier === 'STANDARD' && candidate === 'FAST_TRACK')) {
      tier = candidate;
    }
  };

  // 0. Domestic Citizen Short-Circuit
  if (orig === dest) {
    return {
      tier: 'FAST_TRACK',
      badgeLabel: 'Domestic Citizen',
      headline: `Domestic Mobility — Full Eligibility in ${country.name}`,
      normalVsExceptionNote: `As a citizen of ${country.name}, you require zero immigration visas, zero blocked accounts, and face zero nationality-based government entry restrictions at ${uniName}.`,
      gateChecks: [
        {
          gate: 'Sovereignty & Visa',
          status: 'PASS',
          title: 'Domestic Citizenship Advantage',
          detail: 'Zero visa fees, zero embassy proof-of-funds, and unrestricted campus/off-campus work eligibility.'
        }
      ],
      cityPolicy: getCityPolicy(dest, city.id)
    };
  }

  // ==================== GATE 1: SOVEREIGNTY & GOVERNMENT TRAVEL / SANCTION RESTRICTIONS ====================
  // 1A. US Proclamation 10998 (Effective January 1, 2026 — 19 Full Ban + PA + 19 Partial F/J Ban + KP)
  if (dest === 'US') {
    const us = CORRIDOR_POLICIES.usProclamation10998;
    if (us.fullBan.includes(orig)) {
      upgradeTier('RESTRICTED');
      headline = `Normally Suspended — U.S. Proclamation 10998 Full Travel Ban (${origin.name})`;
      normalVsExceptionNote = `NOT NORMALLY PERMITTED: Even if ${uniName} accepts you and issues a Form DS-2019, U.S. Presidential Proclamation 10998 (effective Jan 1, 2026) suspends ALL new nonimmigrant (J-1/F-1/B) and immigrant visa issuance for ${origin.name} nationals outside the U.S. Narrow exceptions MAY allow entry ONLY if you already hold a valid U.S. visa issued before Jan 1, 2026, travel on a second non-restricted dual passport, or qualify for a rare case-by-case National Interest Exception (NIE).`;
      gateChecks.push({
        gate: 'U.S. Federal Law',
        status: 'RESTRICTED',
        title: 'Proclamation 10998 — Full Visa & Entry Suspension (Effective Jan 1, 2026)',
        detail: normalVsExceptionNote
      });
    } else if (us.partialBanFJ.includes(orig)) {
      upgradeTier('RESTRICTED');
      headline = `F-1 / J-1 Visas Normally Suspended — U.S. Proclamation 10998 (${origin.name})`;
      normalVsExceptionNote = `NOT NORMALLY PERMITTED ON F/J VISAS: Even if ${uniName} offers you a funded visiting internship and DS-2019, U.S. Proclamation 10998 (effective Jan 1, 2026) suspends new B-1/B-2, F, M, and J visa issuance for ${origin.name} nationals outside the U.S. Narrow exceptions MAY allow entry if you hold a valid U.S. visa issued before Jan 1, 2026, travel using a second non-restricted passport, or obtain a discretionary National Interest Exception (NIE).`;
      gateChecks.push({
        gate: 'U.S. Federal Law',
        status: 'RESTRICTED',
        title: 'Proclamation 10998 — F & J Visa Issuance Suspended (Effective Jan 1, 2026)',
        detail: normalVsExceptionNote
      });
    } else if (us.immigrantOnly.includes(orig)) {
      upgradeTier('SCREENING');
      headline = `J-1 / F-1 Permitted with Shortened Validity — U.S. Proclamation 10998 (${origin.name})`;
      normalVsExceptionNote = `${origin.name} is restricted for U.S. immigrant visas only; J-1 and F-1 research visas remain eligible, though consular officers apply heightened vetting and shortened validity.`;
      gateChecks.push({
        gate: 'U.S. Federal Law',
        status: 'CAUTION',
        title: 'Nonimmigrant F/J Eligible (Shortened Validity)',
        detail: normalVsExceptionNote
      });
    } else if (orig === 'CN') {
      upgradeTier('SCREENING');
      headline = `Eligible with Heightened U.S. Security Vetting (Proc. 10043 & 221(g) TAL)`;
      normalVsExceptionNote = `Normally allowed for most Chinese students, EXCEPT U.S. Presidential Proclamation 10043 normally bars F/J visas for graduate/visiting researchers affiliated with designated Chinese Military-Civil Fusion universities (e.g., "Seven Sons of National Defense" such as Beihang, HIT, etc.). Even when eligible, AI/Robotics/Semiconductor/Aerospace researchers at ${uniName} frequently undergo 221(g) administrative processing (4–12 weeks extra).`;
      gateChecks.push({
        gate: 'U.S. Security Vetting',
        status: 'CAUTION',
        title: 'Proclamation 10043 & 221(g) Technology Alert List (TAL)',
        detail: normalVsExceptionNote
      });
    } else if (us.talElevated.includes(orig)) {
      upgradeTier('SCREENING');
      headline = `Eligible — Plan Buffer for U.S. 221(g) STEM Administrative Processing`;
      normalVsExceptionNote = `${origin.name} passport holders are normally eligible for J-1/F-1 research visits at ${uniName}. However, sensitive STEM fields (AI, Robotics, Aerospace, Semiconductors, Quantum, Biotech) can trigger 221(g) Technology Alert List (TAL) administrative processing (adding 3–8 weeks) and U.S. EAR/ITAR export-control compliance checks on restricted defense projects.`;
      gateChecks.push({
        gate: 'U.S. Security & Export Control',
        status: 'CAUTION',
        title: '221(g) TAL Screening & Export-Control (EAR/ITAR) Notice',
        detail: `Apply 90–120 days early. Fundamental published academic research at ${uniName} is generally exempt from ITAR, though defense-funded lab sub-projects may restrict non-U.S. persons.`
      });
    }
  }

  // 1B. India Prior Reference Category (PRC — MHA Security Clearance)
  if (dest === 'IN' && CORRIDOR_POLICIES.indiaPrc.priorReferenceCountries.includes(orig)) {
    upgradeTier('RESTRICTED');
    headline = `Prior Reference Category (PRC) — Strict MHA Security Clearance (${origin.name} → India)`;
    normalVsExceptionNote = `NOT NORMALLY APPROVED WITHOUT MHA CLEARANCE: ${origin.name} falls under India's Prior Reference Category (PRC). Even if ${uniName} issues an academic invitation, Indian Research/Student visas require prior security clearance from the Ministry of Home Affairs (MHA) in New Delhi — resulting in multi-month delays or frequent non-approval in normal cases (exceptions may be approved only after explicit MHA/MEA vetting).`;
    gateChecks.push({
      gate: 'India MHA Security',
      status: 'RESTRICTED',
      title: 'Prior Reference Category (PRC) Mandatory Clearance',
      detail: normalVsExceptionNote
    });
  }

  // 1C. Russia & Belarus into EU / UK / Western Labs (Sanctions & Institutional Freezes)
  if (CORRIDOR_POLICIES.euSanctionsExportControlOrigins.includes(orig) && (EU_CH_DESTS.has(dest) || ['GB', 'CA', 'AU', 'NZ', 'JP'].includes(dest))) {
    upgradeTier('SCREENING');
    const isRuBy = orig === 'RU' || orig === 'BY';
    if (tier !== 'RESTRICTED') {
      headline = isRuBy
        ? `Case-by-Case Admission — Sanctions, Export-Control & Banking Restrictions`
        : `Heightened Export-Control & Sanctions Screening (${origin.name} → ${country.name})`;
      normalVsExceptionNote = isRuBy
        ? `MIXED POLICY (Normally Restricted at Institutional Level, Case-by-Case for Individuals): Many European and Western national funding agencies (e.g., German DFG/DAAD institutional cooperation, EU Horizon) suspend joint projects with Russian/Belarusian state institutions. Individual researchers may still be admitted case-by-case at ${uniName} after strict dual-use export-control vetting, though Schengen/UK visa processing is slower and SWIFT transfers from Russian banks are blocked.`
        : `Heightened dual-use knowledge security and sanctions screening applies for ${origin.name} nationals in STEM research at ${uniName}. Consular processing and bank-account onboarding can take substantially longer or face refusal on sensitive dual-use topics.`;
    }
    gateChecks.push({
      gate: 'Sanctions & Knowledge Security',
      status: 'CAUTION',
      title: isRuBy ? 'EU/Western Dual-Use Vetting & SWIFT Banking Block' : 'Export-Control & Dual-Use Research Vetting',
      detail: normalVsExceptionNote
    });
  }

  // ==================== GATE 2: INSTITUTION-SPECIFIC ELIGIBILITY (e.g. CERN!) ====================
  if (uniId === 'cern') {
    const cern = CORRIDOR_POLICIES.cernEligibility;
    if (cern.cooperationSuspended.includes(orig)) {
      upgradeTier('RESTRICTED');
      headline = `CERN Cooperation Suspended — ${origin.name} Institutional Affiliations Restricted`;
      normalVsExceptionNote = `NOT NORMALLY PERMITTED: CERN Council suspended cooperation with Russian and Belarusian institutions (Observer status suspended Mar 2022; institutional ICA expired 2024). Applicants affiliated with Russian/Belarusian institutes are normally ineligible for CERN appointments; narrow exceptions may exist only for researchers legally affiliated with non-sanctioned international institutions (e.g., JINR/non-RU universities) under strict CERN eligibility review.`;
      gateChecks.push({
        gate: 'CERN Council Policy',
        status: 'RESTRICTED',
        title: 'CERN Institutional Cooperation Suspended (Russia / Belarus)',
        detail: normalVsExceptionNote
      });
    } else if (cern.associateCeilingReached.includes(orig)) {
      upgradeTier('RESTRICTED');
      headline = `CERN Article II.5 Ceiling Reached — ${origin.name} Applications Currently Paused`;
      normalVsExceptionNote = `NOT NORMALLY CONSIDERED RIGHT NOW: Although ${origin.name} is a CERN Associate Member State, CERN Careers officially states it CANNOT currently consider standard appointment/contract applications from Pakistani, Lithuanian, Cypriot, Latvian, Croatian, and Turkish nationals because the annual financial contribution ceiling under Article II.5 of the Associate Membership Agreement has been reached. Narrow exceptions MAY still exist for externally funded Marie-Curie Fellowships, select Non-Member/special programmes, or Director-General approval.`;
      gateChecks.push({
        gate: 'CERN Article II.5 Ceiling',
        status: 'RESTRICTED',
        title: `Associate Membership Contribution Ceiling Reached (${origin.name})`,
        detail: normalVsExceptionNote
      });
    } else if (cern.memberStates.includes(orig) || cern.associateActive.includes(orig)) {
      const statusType = cern.memberStates.includes(orig) ? 'CERN Full Member State' : 'CERN Active Associate Member State';
      if (tier === 'STANDARD') {
        upgradeTier('FAST_TRACK');
        headline = `Eligible — ${origin.name} is a ${statusType}`;
        normalVsExceptionNote = `${origin.name} citizens are directly eligible to apply for CERN Technical, Administrative, Doctoral, and Member-State Summer Studentships (CHF 3,486/mo Tech / CHF 3,907/mo PhD, 100% tax-exempt) plus CERN Carte de Légitimation permit support.`;
      }
      gateChecks.push({
        gate: 'CERN Eligibility',
        status: 'PASS',
        title: `${statusType} — Full Programme Access`,
        detail: `Eligible for CERN Technical, Doctoral, and Summer Studentships with Swiss Carte de Légitimation.`
      });
    } else {
      upgradeTier('RESTRICTED');
      headline = `CERN Non-Member State — Standard Technical/Doctoral Contracts Ineligible`;
      normalVsExceptionNote = `NOT NORMALLY ELIGIBLE FOR STANDARD CERN CONTRACTS: ${origin.name} is neither a CERN Member State nor an Associate Member State, so standard CERN Technical/Doctoral/Staff appointments are normally closed to ${origin.name} passports. Exceptions MAY allow participation ONLY through the limited CERN Non-Member State Summer Student Programme, CERN Openlab, Marie-Curie Fellowships, or Director-General exception.`;
      gateChecks.push({
        gate: 'CERN Nationality Rule',
        status: 'RESTRICTED',
        title: `Non-Member State Restriction (${origin.name})`,
        detail: normalVsExceptionNote
      });
    }
  }

  // ==================== GATE 3: UK ATAS MANDATORY SECURITY CLEARANCE ====================
  if (dest === 'GB') {
    const isAtasExempt = CORRIDOR_POLICIES.ukAtas.exemptNationalities.includes(orig);
    if (!isAtasExempt) {
      upgradeTier('SCREENING');
      if (tier === 'SCREENING') {
        headline = `Eligible — Mandatory UK ATAS Security Certificate Required (${origin.name})`;
        normalVsExceptionNote = `${origin.name} is NOT on the UK's 37-country ATAS exemption list. Even if ${uniName} accepts you — and even on a ≤6 month Standard Visitor visa — you MUST obtain a FREE UK Foreign Office (FCDO) ATAS Certificate (takes up to 30 working days) BEFORE applying for your UK visa or starting STEM research in AI, CS, Physics, Materials, or Engineering. Important GOV.UK warning: do NOT use a Gmail address on the ATAS portal.`;
      }
      gateChecks.push({
        gate: 'UK FCDO ATAS Clearance',
        status: 'CAUTION',
        title: 'Mandatory Free ATAS Certificate (~30 Working Days, Avoid Gmail)',
        detail: `Required before visa submission or lab start for STEM visiting researchers from ${origin.name}. Valid for 6 months; free of charge; non-appealable if refused (90-day reapply wait).`
      });
    } else {
      gateChecks.push({
        gate: 'UK FCDO ATAS Clearance',
        status: 'PASS',
        title: `ATAS-Exempt Nationality (${origin.name})`,
        detail: `${origin.name} is exempt from the UK Academic Technology Approval Scheme (ATAS) — saving 4–6 weeks of security clearance wait time.`
      });
    }
  }

  // ==================== GATE 4: BILATERAL CORRIDORS, ERASMUS+ 2026 & REGIONAL BLOCS ====================
  const bilateral = CORRIDOR_POLICIES.bilateralHighlights[pairKey];
  if (bilateral) {
    upgradeTier(bilateral.tier);
    if (bilateral.tier === 'RESTRICTED' || (tier !== 'RESTRICTED' && tier !== 'SCREENING')) {
      headline = bilateral.title;
      normalVsExceptionNote = bilateral.detail;
    }
    gateChecks.push({
      gate: 'Bilateral Corridor Rule',
      status: bilateral.tier === 'RESTRICTED' ? 'RESTRICTED' : bilateral.tier === 'FAST_TRACK' ? 'PASS' : 'INFO',
      title: bilateral.title,
      detail: bilateral.detail
    });
  }

  // 4A. Intra-Europe Erasmus+ KA131 (2026) & Switzerland SEMP!
  const isOriginErasmus = CORRIDOR_POLICIES.erasmusPlus2026.euEeaProgrammeCountries.includes(orig);
  if (isOriginErasmus && EU_EEA_DESTS.has(dest)) {
    if (tier === 'STANDARD') {
      upgradeTier('FAST_TRACK');
      headline = `EU/EEA Freedom of Movement + Erasmus+ 2026 Traineeship Eligible`;
      normalVsExceptionNote = `As an ${origin.name} citizen/student moving to ${uniName} (${country.name}), you have full visa-free EU/EEA mobility ($0 visa, $0 blocked account, free EHIC health card) AND if enrolled at an ECHE university, you can claim an Erasmus+ KA131 Traineeship grant (€524–€674/mo base + €150/mo traineeship top-up = ~€674–€824/mo + distance travel grant) for stays ≥2 months!`;
    }
    const groupLabel = CORRIDOR_POLICIES.erasmusPlus2026.group1HighCost.includes(dest)
      ? 'Group 1 High-Cost (~€600–€674/mo + €150 traineeship top-up)'
      : 'Group 2 Medium-Cost (~€524–€600/mo + €150 traineeship top-up)';
    gateChecks.push({
      gate: 'Erasmus+ 2026 & EU Mobility',
      status: 'PASS',
      title: `Erasmus+ KA131 Eligible (${groupLabel}) + Free EHIC`,
      detail: `Zero visa or embassy proof-of-funds required. Minimum 2 months (60 days) for Erasmus+ traineeship grant; includes distance-band travel grant (doubled for green rail travel).`
    });
  } else if (isOriginErasmus && dest === 'CH' && uniId !== 'cern') {
    if (tier === 'STANDARD') {
      upgradeTier('FAST_TRACK');
      headline = `EU/EEA → Switzerland Freedom of Movement + SEMP Grant`;
      normalVsExceptionNote = `EU/EEA citizens enjoy visa-free entry into Switzerland (register at municipality within 14 days). Switzerland is outside Erasmus+ but funds European visiting students directly via the Swiss-European Mobility Programme (SEMP: ~CHF 440/mo).`;
    }
    gateChecks.push({
      gate: 'Swiss–EU Mobility',
      status: 'PASS',
      title: 'Visa-Free Entry + Swiss SEMP Grant (~CHF 440/mo)',
      detail: 'No embassy visa needed; register locally within 14 days and check home-university SEMP agreement.'
    });
  }

  // 4B. GCC Freedom of Movement
  if (CORRIDOR_POLICIES.gccStates.includes(orig) && CORRIDOR_POLICIES.gccStates.includes(dest)) {
    if (tier === 'STANDARD') {
      upgradeTier('FAST_TRACK');
      headline = `GCC Freedom of Movement (${origin.name} → ${country.name})`;
      normalVsExceptionNote = `GCC nationals enjoy visa-free entry, residence, and academic mobility across Saudi Arabia, UAE, and Qatar with zero consular fees or sponsorship friction.`;
    }
    gateChecks.push({
      gate: 'GCC Mobility',
      status: 'PASS',
      title: 'Zero-Visa GCC Citizen Entry',
      detail: 'Enter with national ID or passport — zero visa fees or embassy proof-of-funds.'
    });
  }

  // 4C. Germany APS Nuance for India, China & Vietnam
  if (dest === 'DE' && CORRIDOR_POLICIES.germanyApsCountries.includes(orig) && pairKey !== 'IN->DE') {
    gateChecks.push({
      gate: 'Germany APS Check',
      status: 'INFO',
      title: `APS Certificate Verification (${origin.name} → Germany)`,
      detail: `Degree-seeking students from ${origin.name} require an APS certificate, whereas short-term non-degree research interns on ZAV internship approval or §18d Researcher Hosting Agreements are typically exempt — confirm your exact German Mission checklist.`
    });
  }

  // 4D. Institutional Specific Gate (MIT 51%, Stanford VSR, NUS TEP/STP, Oxford/Cambridge Bench)
  if (uniId === 'mit') {
    gateChecks.push({
      gate: 'MIT ISO Rule',
      status: 'INFO',
      title: 'J-1 Only + 51% Non-Personal Funding Mandate',
      detail: 'MIT does NOT sponsor F-1 for visiting students — only J-1 Exchange Visitor (requires ≥51% funding from non-personal/non-family grants or MIT lab).'
    });
  } else if (uniId === 'nus' || uniId === 'ntu-sg') {
    gateChecks.push({
      gate: 'Singapore Duration Gate',
      status: 'INFO',
      title: durationMonths <= 3 ? '≤3 Mo Track: MOM TEP (Strictly Non-Renewable)' : '>3 Mo Track: Mandatory ICA Student Pass (NG Research)',
      detail: 'MOM Training Employment Pass (TEP) cannot exceed 3 months and cannot be renewed. Longer stays MUST enroll as Non-Graduating Research under ICA SOLAR Student Pass.'
    });
  }

  // Ensure at least one gate check is always shown for clean UI consistency
  if (gateChecks.length === 0) {
    gateChecks.push({
      gate: 'Corridor Clearance',
      status: 'PASS',
      title: `Standard Bilateral Eligibility (${origin.name} → ${country.name})`,
      detail: `No extraordinary nationality travel bans or institutional prohibitions apply to ${origin.name} passport holders targeting ${uniName}. Standard ${country.name} visa & proof-of-funds rules govern entry.`
    });
  }

  const badgeMap = {
    FAST_TRACK: 'Fast-Track / Advantage',
    STANDARD: 'Eligible · Standard Track',
    SCREENING: 'Security Vetting Required',
    RESTRICTED: 'Restricted · Exceptions Rare'
  };

  return {
    tier,
    badgeLabel: badgeMap[tier],
    headline,
    normalVsExceptionNote,
    gateChecks,
    cityPolicy: getCityPolicy(dest, city.id)
  };
}
