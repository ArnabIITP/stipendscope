# StipendScope — Global Research Stipend, Tax, Housing & Visa Intelligence

An interactive financial, tax, housing, and immigration calculator built for visiting research interns, exchange students, and graduate scholars across major global academic hubs.

## Features
- **Dual Discovery Modes**:
  1. **Search by University**: Instant autocomplete across 100+ QS-ranked universities and premier labs (MIT, Stanford, Harvard, ETH Zurich, CERN, Imperial, Oxford, Cambridge, TUM, TU Darmstadt, NUS, NTU, UTokyo, OIST, KAIST, Tsinghua, KAUST, MBZUAI, IISc, MIPT, Skoltech, and more).
  2. **Country → City Drilldown**: Filter strictly across major economic & academic destinations (USA, Canada, UK, Switzerland, Germany, France, Netherlands, Sweden, Denmark, Norway, Finland, Belgium, Austria, Ireland, Italy, Spain, Luxembourg, Singapore, Japan, South Korea, China, Taiwan, Australia, New Zealand, Saudi Arabia, UAE, Qatar, India, and Russia).
- **2026 Tax & Treaty Engine**: Models 0% tax jurisdictions (Saudi Arabia, UAE, Qatar), international organization exemptions (CERN), statutory student scholarship exemptions (UK, Germany, France, Canada, Japan, etc.), and non-resident withholding rules (US J-1/F-1, Singapore, Australia, Russia).
- **Accommodation & Living Cost Toggle**: Toggle whether housing is provided by the host institute or deduct city-specific shared/studio rent, food, transit, and health insurance.
- **Duration-Aware Visa & Permit Calculator**: Computes visa category, consular fees, SEVIS/biometrics/residence card surcharges, and processing timelines based on passport citizenship and stay duration.
- **Live Exchange Rates**: Powered by a Vercel serverless endpoint (`/api/live-rates`) with multi-currency display (`USD`, `INR`, `EUR`, `GBP`, `CHF`, `CAD`, `SGD`, `AED`, `SAR`).
