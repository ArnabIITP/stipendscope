import BILATERAL from '../data/bilateralPolicies.json';

const EU_EEA_SET = new Set(BILATERAL.euEea);
const ERASMUS_SET = new Set(BILATERAL.erasmusProgramCountries);
const ERASMUS_G1_SET = new Set(BILATERAL.erasmusGroup1);
const US_FULL_BAN = new Set(BILATERAL.usProclamation10998.fullBan);
const US_PARTIAL_BAN = new Set(BILATERAL.usProclamation10998.partialBanFJ);
const US_SKILLS_REMOVED = new Set(BILATERAL.usProclamation10998.skillsListRemovedDec2024);
const CERN_FULL = new Set(BILATERAL.cern.fullMembers);
const CERN_ASSOC = new Set(BILATERAL.cern.associateMembers);
const CERN_SUSPENDED = new Set(BILATERAL.cern.suspended);
const UK_ATAS_EXEMPT = new Set(BILATERAL.ukAtas.exempt);
const UK_ATAS_HIGH = new Set(BILATERAL.ukAtas.highScrutiny);
const DE_APS_REQ = new Set(BILATERAL.germanyAps.required);
const IN_PRC_SET = new Set(BILATERAL.indiaMhaPrc.countries);
const WEST_DESTS = new Set(BILATERAL.westernSanctions.dests);
const SEVERE_SANCTIONED = new Set(BILATERAL.westernSanctions.severe);
const RU_BY_SET = new Set(BILATERAL.westernSanctions.ruBy);

export function evaluateBilateralPolicy({ origin, country, city, university, durationMonths, stipendType }) {
  const oCode = origin.code;
  const dCode = country.code;
  const uId = university?.id || '';
  const alerts = [];
  const extraSources = [];

  let statusLevel = 'clear'; // 'critical' | 'warning' | 'advantage' | 'info' | 'clear'
  let statusBadge = 'Standard Academic Corridor';
  let headline = `${origin.name} passport holders follow standard visiting-researcher immigration rules for ${country.name}.`;

  const elevateLevel = (lvl) => {
    const rank = { clear: 0, info: 1, advantage: 2, warning: 3, critical: 4 };
    if (rank[lvl] > rank[statusLevel]) statusLevel = lvl;
  };

  // 0. Domestic Citizen Case
  if (oCode === dCode) {
    statusLevel = 'advantage';
    statusBadge = 'Domestic Citizen — Full Access';
    headline = `As a ${country.name} citizen, you face zero immigration restrictions, visa bans, or foreign export-control barriers.`;
    return {
      statusLevel,
      statusBadge,
      headline,
      sovereignOverrideRule: `Domestic citizens bypass foreign visa vetting; standard institutional lab onboarding and domestic tax rules apply at ${university ? university.shortName : city.name}.`,
      alerts: [],
      cityMunicipalPolicy: BILATERAL.cityPolicies[city.id] || BILATERAL.countryMunicipalDefaults[dCode] || '',
      universityGovernanceNote: buildUniversalUniGovernance(university, country, city, false),
      erasmusEligibility: null,
      extraSources: []
    };
  }

  // 1. CERN-Specific Institutional Nationality Matrix (Official 2026 Council Status)
  if (uId === 'cern') {
    extraSources.push({
      category: 'CERN Eligibility (2026)',
      title: BILATERAL.cern.sourceTitle,
      url: BILATERAL.cern.sourceUrl
    });

    if (CERN_SUSPENDED.has(oCode)) {
      elevateLevel('critical');
      statusBadge = 'CERN Cooperation Terminated (RU/BY)';
      headline = `CERN terminated International Cooperation Agreements with ${origin.name} institutions in 2024.`;
      alerts.push({
        severity: 'critical',
        title: `CERN Institutional Restriction for ${origin.name}`,
        detail: `CERN Council terminated its International Cooperation Agreements with Belarus (June 2024) and the Russian Federation (Nov 30, 2024). Applicants affiliated with ${origin.name} institutions are generally ineligible for CERN studentships; limited exceptions exist ONLY for individual researchers affiliated with an accredited non-Russian/non-Belarusian host institute (e.g., JINR or a Western university).`
      });
    } else if (CERN_FULL.has(oCode)) {
      elevateLevel('advantage');
      statusBadge = 'CERN Full Member State — Fully Eligible';
      headline = `${origin.name} is a CERN Full Member State with full access to all Technical, Doctoral, Administrative & Summer Studentships.`;
      alerts.push({
        severity: 'advantage',
        title: `Full CERN Member State (${origin.name})`,
        detail: `Eligible for all CERN Member-State Technical Studentships (CHF 3,486/mo tax-free), Doctoral Studentships (CHF 3,907/mo), and Summer Student Programme.`
      });
    } else if (CERN_ASSOC.has(oCode)) {
      elevateLevel('advantage');
      statusBadge = 'CERN Associate Member State — Eligible';
      headline = `${origin.name} IS an official CERN Associate Member State (eligible for CERN Member/Associate Studentships).`;
      alerts.push({
        severity: 'advantage',
        title: `CERN Associate Member State (${origin.name})`,
        detail: `${origin.name} holds official CERN Associate Member State status (e.g., Pakistan since 2015, India since 2017, Brazil 2024, Ireland 2025). Citizens of Associate Member States ARE eligible to apply for CERN Technical, Doctoral, Administrative, and Summer Studentships (subject to country quota limits).`
      });
    } else {
      elevateLevel('warning');
      statusBadge = 'CERN Non-Member State — Restricted Tracks';
      headline = `${origin.name} is NOT a CERN Member or Associate Member State — Technical & Doctoral Studentships are normally closed.`;
      alerts.push({
        severity: 'warning',
        title: `Non-Member State Eligibility Limit at CERN (${origin.name})`,
        detail: `CERN's flagship Technical and Doctoral Studentships are restricted strictly to nationals of the 25 Member States and 11 Associate Member States. ${origin.name} nationals generally cannot apply for those tracks, though a small number of Non-Member-State Summer Student and CERN Openlab seats may be open in specific years.`
      });
    }
  }

  // 2. United States — Presidential Proclamation 10998 (Effective Jan 1, 2026) + PP 10043 + 2024 Skills List
  if (dCode === 'US') {
    extraSources.push({
      category: 'US Travel Policy (2026)',
      title: BILATERAL.usProclamation10998.sourceTitle,
      url: BILATERAL.usProclamation10998.sourceUrl
    });

    if (US_FULL_BAN.has(oCode)) {
      elevateLevel('critical');
      statusBadge = 'US Full Visa Suspension (PP 10998)';
      headline = `Under US Presidential Proclamation 10998 (effective Jan 1, 2026), entry and new F/J visa issuance for ${origin.name} nationals are generally SUSPENDED.`;
      alerts.push({
        severity: 'critical',
        title: `Sovereign US Full Visa Suspension — ${origin.name} (Proclamation 10998)`,
        detail: `Even if ${university ? university.shortName : 'a US university'} formally accepts you and issues a DS-2019 or waives visiting fees, the U.S. Department of State currently suspends new immigrant and nonimmigrant visas (including J-1 and F-1) for ${origin.name} nationals located outside the US without a pre-existing valid visa as of Jan 1, 2026. Narrow exceptions may still allow entry if you hold dual citizenship on an unrestricted passport, already possess a valid unexpired visa issued before Jan 1, 2026, or obtain a rare National Interest waiver.`
      });
    } else if (US_PARTIAL_BAN.has(oCode)) {
      elevateLevel('critical');
      statusBadge = 'US F/J Visa Suspension (PP 10998)';
      headline = `Under US Presidential Proclamation 10998 (effective Jan 1, 2026), B, F, M & J student/researcher visas for ${origin.name} nationals are generally SUSPENDED.`;
      alerts.push({
        severity: 'critical',
        title: `Sovereign US Partial Suspension Blocking F-1 & J-1 Visas — ${origin.name}`,
        detail: `Effective Jan 1, 2026, Proclamation 10998 suspends issuance of B-1/B-2, F, M, and J visas for ${origin.name} nationals outside the US without a valid pre-Jan-2026 visa. University admission or DS-2019 issuance does NOT override this federal suspension, though dual nationals using a non-listed passport or holders of valid pre-existing visas may still be admitted.`
      });
    } else if (oCode === 'TM') {
      elevateLevel('info');
      alerts.push({
        severity: 'info',
        title: 'Turkmenistan — Nonimmigrant F/J Restrictions Lifted (Jan 2026)',
        detail: 'While immigrant visas remain suspended under PP 10998, earlier B/F/M/J nonimmigrant restrictions for Turkmenistan were lifted effective Jan 1, 2026.'
      });
    } else if (oCode === 'KP') {
      elevateLevel('critical');
      statusBadge = 'US Comprehensive Sanctions & Visa Ban';
      headline = 'North Korean nationals face comprehensive US entry suspension and OFAC sanctions.';
      alerts.push({
        severity: 'critical',
        title: 'Comprehensive US Sanctions & Entry Ban (DPRK)',
        detail: 'US universities cannot lawfully host or pay North Korean nationals without rare OFAC/Department of State authorizations.'
      });
    }

    if (US_SKILLS_REMOVED.has(oCode) && !US_FULL_BAN.has(oCode) && !US_PARTIAL_BAN.has(oCode)) {
      alerts.push({
        severity: 'advantage',
        title: `2-Year J-1 Skills List Removed for ${origin.name} (Dec 2024 Update)`,
        detail: `Effective Dec 9, 2024 (retroactive), ${origin.name} was removed from the US Exchange Visitor Skills List. University-funded J-1 research interns are NO LONGER subject to INA 212(e) two-year home residency based on the Skills List (only direct US/home government funding triggers 212(e)).`
      });
    }
  }

  // 3. United Kingdom — ATAS Clearance Scheme
  if (dCode === 'GB') {
    extraSources.push({
      category: 'UK ATAS Clearance',
      title: BILATERAL.ukAtas.sourceTitle,
      url: BILATERAL.ukAtas.sourceUrl
    });

    if (!UK_ATAS_EXEMPT.has(oCode)) {
      const isHigh = UK_ATAS_HIGH.has(oCode);
      elevateLevel(isHigh ? 'critical' : 'warning');
      if (isHigh) {
        statusBadge = 'UK ATAS High-Scrutiny Clearance';
        headline = `${origin.name} nationals face mandatory UK ATAS security vetting with elevated refusal/delay risk for STEM research.`;
      } else if (statusLevel === 'warning') {
        statusBadge = 'UK ATAS Clearance Required (STEM)';
        headline = `${origin.name} nationals conducting sensitive STEM/AI/Robotics research in the UK require free ATAS clearance before starting.`;
      }
      alerts.push({
        severity: isHigh ? 'critical' : 'warning',
        title: `UK ATAS Certificate Mandatory for STEM Research (${origin.name})`,
        detail: `Because ${origin.name} is not on the UK ATAS exempt list (EU/EEA/CH/US/CA/AU/NZ/JP/KR/SG), visiting researchers in sensitive CAH3 STEM subjects (AI, robotics, aerospace, materials, physics, electrical engineering) MUST obtain free UK Foreign Office ATAS clearance (10–30+ working days) — EVEN on a ≤6-month Standard Visitor visa!${isHigh ? ' Note: Nationals of sanctioned or high-scrutiny states face prolonged vetting or refusal regardless of university admission.' : ''}`
      });
    } else {
      alerts.push({
        severity: 'advantage',
        title: `UK ATAS Exempt Nationality (${origin.name})`,
        detail: `${origin.name} citizens are exempt from UK Academic Technology Approval Scheme (ATAS) security clearance regardless of research field.`
      });
    }
  }

  // 4. Germany — APS Certificate (IN, CN, VN, MN)
  if (dCode === 'DE' && DE_APS_REQ.has(oCode)) {
    const fee = BILATERAL.germanyAps.fees[oCode] || 'Standard APS fee';
    alerts.push({
      severity: 'info',
      title: `Germany APS Certificate Rule (${origin.name} Credentials — ${fee})`,
      detail: `APS applies based on where your degree/transcripts were issued (${origin.name}). Good news for research interns: stays under 90 days, DAAD/EU public scholarship holders, and PhD/Postdoc tracks are generally EXEMPT from APS — but non-scholarship >90-day visiting enrollments typically require APS verification (allow 4–8 weeks).`
    });
  }

  // 5. India — Ministry of Home Affairs (MHA) Prior Reference Category (PRC)
  if (dCode === 'IN' && IN_PRC_SET.has(oCode)) {
    extraSources.push({
      category: 'India MHA PRC Rule',
      title: BILATERAL.indiaMhaPrc.sourceTitle,
      url: BILATERAL.indiaMhaPrc.sourceUrl
    });
    const isPk = oCode === 'PK';
    elevateLevel(isPk ? 'critical' : 'warning');
    statusBadge = isPk ? 'India MHA PRC — Severe Restriction' : 'India MHA Security Clearance (PRC)';
    headline = isPk
      ? 'Pakistani nationals require Government of India MHA security clearance and face severe restrictions even with an IIT/IISc invitation.'
      : `${origin.name} nationals fall under India's MHA Prior Reference Category (PRC), requiring ≥30–60 days pre-arrival security clearance.`;
    alerts.push({
      severity: isPk ? 'critical' : 'warning',
      title: `India MHA Prior Reference Category (${origin.name})`,
      detail: `Under Ministry of Home Affairs (Foreigners Division) guidelines, nationals of Afghanistan, China, Iran, Iraq, Pakistan, and Sudan require mandatory MHA security clearance filed by the host Indian institution before visa issuance. University acceptance does not guarantee clearance.`
    });
  }

  // 6. EU / EEA Intra-European Freedom of Movement & Erasmus+ KA131 Grants (2026)
  let erasmusEligibility = null;
  if (EU_EEA_SET.has(oCode) && EU_EEA_SET.has(dCode)) {
    elevateLevel('advantage');
    statusBadge = 'EU/EEA Freedom of Movement + Erasmus+';
    headline = `Zero visa, zero blocked account, EHIC public healthcare, and Erasmus+ KA131 Traineeship grant eligibility!`;
    const isGroup1 = ERASMUS_G1_SET.has(dCode);
    const estMonthlyEur = isGroup1 ? '€674–€824/mo + €150 traineeship top-up' : '€600–€720/mo + €150 traineeship top-up';
    erasmusEligibility = {
      eligible: true,
      group: isGroup1 ? 'Group 1 (High Cost)' : 'Group 2 (Medium Cost)',
      grantRange: estMonthlyEur,
      notes: 'EU/EEA students enrolled at an ECHE university doing a 2–12 month research traineeship qualify for Erasmus+ KA131 funding (+€150/mo traineeship top-up + green-travel lump sum) and free EHIC emergency healthcare.'
    };
    alerts.push({
      severity: 'advantage',
      title: `Intra-EU/EEA Mobility & Erasmus+ KA131 (${erasmusEligibility.group})`,
      detail: `As an EU/EEA citizen moving to ${country.name}, you bypass embassy visas and blocked accounts completely. Enrolled students can claim Erasmus+ Traineeship funding (${estMonthlyEur}) through their home International Office plus free EHIC public medical cover.`
    });
  } else if (ERASMUS_SET.has(oCode) && dCode === 'CH') {
    alerts.push({
      severity: 'info',
      title: 'Swiss-European Mobility Programme (SEMP)',
      detail: 'Switzerland is outside EU Erasmus+ Group 1, but Swiss universities (ETH, EPFL, UZH, UNIGE) fund incoming European exchange trainees directly via the Swiss SEMP national grant (~CHF 440/mo).'
    });
  }

  // 7. Western Sanctions, Export Controls & SWIFT Banking Friction (RU, BY, IR, KP, SY, CU -> Western Destinations)
  if (WEST_DESTS.has(dCode)) {
    if (RU_BY_SET.has(oCode)) {
      elevateLevel('warning');
      if (statusLevel === 'warning') {
        statusBadge = 'Sanctions & SWIFT Banking Friction';
        headline = `${origin.name} nationals face EU/Western institutional sanctions screening, Horizon/DAAD exclusions, and SWIFT payment barriers in ${country.name}.`;
      }
      alerts.push({
        severity: 'warning',
        title: `Western Sanctions & Banking Impact (${origin.name} → ${country.name})`,
        detail: `While individual academic admission may still be possible at many universities in ${country.name}, public research grants (e.g., Horizon Europe, certain national funds) restrict institutional ties with ${origin.name}, and SWIFT sanctions block direct transfers from Russian/Belarusian banks (plan non-sanctioned intermediary banking for blocked accounts or deposits).`
      });
    } else if (SEVERE_SANCTIONED.has(oCode) && dCode !== 'US') {
      elevateLevel('warning');
      if (statusLevel === 'warning') {
        statusBadge = 'Export-Control & Banking Sanctions';
        headline = `${origin.name} nationals face strict STEM export-control vetting and international SWIFT banking restrictions in ${country.name}.`;
      }
      alerts.push({
        severity: 'warning',
        title: `Export Control & Banking Sanctions (${origin.name} → ${country.name})`,
        detail: `Universities in ${country.name} may require additional dual-use export-control clearance for AI/cyber/nuclear/aerospace labs, and direct bank transfers from ${origin.name} are blocked on SWIFT networks (plan approved third-country banking for rent deposits or proof-of-funds).`
      });
    }
  }

  // 8. Named Strategic / Special Bilateral Corridor Profiles (e.g., IN->RU, IN->DE, IN->FR, IN->US, CN->US, PK->IN, etc.)
  const corridorKey = `${oCode}->${dCode}`;
  const named = BILATERAL.corridorNotes[corridorKey];
  if (named) {
    elevateLevel(named.level);
    if (statusLevel !== 'critical' || named.level === 'critical') {
      statusBadge = named.badge;
      headline = named.summary;
    }
    alerts.push({
      severity: named.level,
      title: named.title,
      detail: `${named.summary} ${named.caveat}`
    });
  }

  // 9. Sovereign Government Override Disclaimer (Always explicit, clear & honest!)
  const instName = university ? university.shortName : `a host institution in ${country.name}`;
  const sovereignOverrideRule = statusLevel === 'critical'
    ? `Sovereign Government Override: Even if ${instName} accepts you or grants an institutional fee waiver, ${country.name}'s national immigration/foreign-affairs authority currently restricts or suspends this visa track in normal cases. Entry is only possible if you qualify for a legal exemption (e.g., dual passport, existing valid visa, or formal government waiver).`
    : statusLevel === 'warning'
      ? `Sovereign Government Override: Admission or a fee waiver from ${instName} does NOT override national government security vetting (such as US 221(g) TAL, UK ATAS, India MHA PRC, or export-control rules). Clearance is granted independently by ${country.name} authorities — do not book non-refundable travel until written visa/security clearance is issued.`
      : `Sovereign Independence Notice: While ${origin.name} → ${country.name} is an open academic corridor, ${instName}'s admission or fee exemption is always legally separate from national visa issuance and port-of-entry admission by ${country.name} immigration authorities.`;

  const cityMunicipalPolicy = BILATERAL.cityPolicies[city.id] || BILATERAL.countryMunicipalDefaults[dCode] || '';
  const universityGovernanceNote = buildUniversalUniGovernance(university, country, city, true);

  return {
    statusLevel,
    statusBadge,
    headline,
    sovereignOverrideRule,
    alerts,
    cityMunicipalPolicy,
    universityGovernanceNote,
    erasmusEligibility,
    extraSources
  };
}

function buildUniversalUniGovernance(university, country, city, isInternational) {
  if (!university) {
    return `City-level visiting researcher model for ${city.name}, ${country.name}. Confirm institutional visiting fees, lab insurance sponsorship, and hosting paperwork directly with your host department.`;
  }
  const badge = university.nationalBadge || country.name;
  const housingStr = university.housingIncludedDefault
    ? 'typically provides or bundles on-campus housing for visiting programs'
    : 'generally expects visiting interns to arrange subsidized dorms or off-campus rooms';
  const taxStr = university.stipendType === 'international_org'
    ? 'treaty-exempt international organization subsistence'
    : university.stipendType === 'employment'
      ? 'salaried research/payroll contract taxation'
      : 'academic scholarship/fellowship classification';
  return `${university.name} (${badge}) ${housingStr} and typically classifies visiting researcher funding under ${taxStr}.${isInternational ? ' Confirm written bench/visiting fee waivers and immigration sponsorship (DS-2019 / CoE / Hosting Agreement / CoS) before committing.' : ''}`;
}
