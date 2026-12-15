import React from 'react';

export default function PrintDossier({
  activeTitle,
  selectedCountry,
  selectedCity,
  activeOrigin,
  planner,
  result,
  breakEven,
  displayCurrency,
  formatMoney,
  policyVersion
}) {
  if (!result || !selectedCountry || !selectedCity) return null;

  return (
    <div className="hidden print:block bg-white text-[#14221D] p-2 space-y-4 text-[11px] leading-snug">
      {/* Header */}
      <div className="flex items-start justify-between border-b-2 border-[#0F2922] pb-3">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-[#55605A]">
            StipendScope Relocation &amp; Financial Dossier • Policy v{policyVersion}
          </div>
          <h1 className="text-xl font-serif-display font-bold text-[#0F2922] mt-0.5">
            {activeTitle}
          </h1>
          <div className="text-xs text-[#44504A] mt-0.5">
            Corridor: <strong>[{activeOrigin.code}] {activeOrigin.name} → [{selectedCountry.code}] {selectedCity.name}, {selectedCountry.name}</strong> • {planner.durationMonths} months • Arrival: <span className="capitalize">{planner.arrivalSeason}</span> • Household: <strong>{planner.accompanyingSpouse ? 'With Spouse/Partner' : 'Solo'}</strong>
          </div>
        </div>
        <div className="text-right font-mono text-[10px] text-[#55605A]">
          <div>Display Currency: <strong>{displayCurrency}</strong></div>
          <div>Generated: {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</div>
        </div>
      </div>

      {/* Top 4 KPIs */}
      <div className="grid grid-cols-4 gap-2.5">
        <div className="p-2.5 border border-[#DED8CA] rounded-lg bg-[#FAF8F4]">
          <div className="text-[10px] text-[#6B726D]">Monthly After-Tax</div>
          <div className="text-sm font-bold font-mono">{formatMoney(result.netAfterTaxMonthlyUSD)}/mo</div>
          <div className="text-[10px] text-[#6B726D]">Eff. Tax: {result.effectiveTaxRate.toFixed(1)}%</div>
        </div>
        <div className="p-2.5 border border-[#DED8CA] rounded-lg bg-[#FAF8F4]">
          <div className="text-[10px] text-[#6B726D]">Monthly Net Surplus</div>
          <div className="text-sm font-bold font-mono">{formatMoney(result.monthlyNetSavingsUSD)}/mo</div>
          <div className="text-[10px] text-[#6B726D]">PPP Ratio: {result.ppp.stipendAdequacyRatio.toFixed(2)}×</div>
        </div>
        <div className="p-2.5 border border-[#DED8CA] rounded-lg bg-[#FAF8F4]">
          <div className="text-[10px] text-[#6B726D]">Day-1 Cash (Excl. Airfare)</div>
          <div className="text-sm font-bold font-mono">{formatMoney(result.upfront.totalDay1CashUSD)}</div>
          <div className="text-[10px] text-[#6B726D]">Visa + Deposit + M1 + Gear</div>
        </div>
        <div className="p-2.5 border border-[#DED8CA] rounded-lg bg-[#FAF8F4]">
          <div className="text-[10px] text-[#6B726D]">{planner.durationMonths}-Mo Net Total</div>
          <div className="text-sm font-bold font-mono">{formatMoney(result.totals.totalNetAfterEverythingUSD)}</div>
          {result.taxRefund.eligible && (
            <div className="text-[10px] text-[#14533C]">+{formatMoney(result.taxRefund.estimatedRefundUSD)} est. tax refund</div>
          )}
        </div>
      </div>

      {/* Individual Corridor Eligibility & Government Exception Advisory */}
      {result.corridorPolicy && (
        <div className={`p-2.5 border rounded-lg space-y-1 ${
          result.corridorPolicy.tier === 'RESTRICTED'
            ? 'border-[#C97A7A] bg-[#FDF2F2]'
            : result.corridorPolicy.tier === 'SCREENING'
              ? 'border-[#DFB97C] bg-[#FDF6EA]'
              : 'border-[#B8D8C6] bg-[#FAFDFB]'
        }`}>
          <div className="flex items-center justify-between">
            <span className="font-bold uppercase text-[10px] tracking-wider text-[#0F2922]">
              Corridor Eligibility &amp; Exception Advisory — {result.corridorPolicy.badgeLabel}
            </span>
            <span className="font-mono text-[9px] text-[#55605A]">
              {activeOrigin.code} → {selectedCountry.code}
            </span>
          </div>
          <div className="font-semibold text-[11px]">{result.corridorPolicy.headline}</div>
          <div className="text-[10px] text-[#2D3833]">{result.corridorPolicy.normalVsExceptionNote}</div>
        </div>
      )}

            {/* Perks Matrix & Break-Even Summary */}
      <div className="grid grid-cols-2 gap-3">
        <div className="p-3 border border-[#DED8CA] rounded-lg space-y-1">
          <div className="font-bold uppercase text-[10px] tracking-wider text-[#0F2922]">Offer Perks Configured</div>
          <div>Housing: <strong className="capitalize">{planner.housingTier === 'provided' ? 'Free Institute Housing ($0)' : planner.housingTier === 'subsidized' ? 'Subsidized University Dorm' : `Private Market (${planner.housingType})`}</strong></div>
          <div>Health Insurance: <strong>{planner.insuranceCovered ? 'Covered by Host ($0)' : result.breakdown.benchBundlesInsurance ? 'Bundled in Bench Fee' : 'Self-Paid Local Plan'}</strong></div>
          <div>Bench / Visiting Fee: <strong>{planner.benchFeeCovered ? 'Waived / Covered by Lab ($0)' : `${formatMoney(result.breakdown.benchFeeUSD)}/mo`}</strong></div>
          <div>Meals: <strong>{planner.mealPerk === 'included' ? 'Included ($0)' : planner.mealPerk === 'subsidized_mess' ? 'Subsidized Campus Mess' : `Self-Funded (${planner.foodStyle})`}</strong></div>
        </div>

        <div className="p-3 border border-[#DED8CA] rounded-lg space-y-1">
          <div className="font-bold uppercase text-[10px] tracking-wider text-[#0F2922]">Break-Even &amp; Tax Refund</div>
          <div>Min. Break-Even Gross Stipend: <strong className="font-mono">{formatMoney(breakEven.requiredGrossUSD)}/mo ({selectedCountry.symbol}{Math.round(breakEven.requiredGrossLocal).toLocaleString()}/mo)</strong></div>
          <div>Tax Rule: <strong>{result.taxStatusBadge}</strong></div>
          <div>Tax Refund ({planner.durationMonths}m): <strong className="font-mono">{result.taxRefund.eligible ? `${formatMoney(result.taxRefund.estimatedRefundUSD)} via ${result.taxRefund.form}` : result.taxRefund.status}</strong></div>
          <div>Airfare Note: <strong>{result.upfront.flightsCoveredByUni ? 'Covered by Program' : 'Excluded (tentative — check live airline fares)'}</strong></div>
        </div>
      </div>

      {/* Monthly & Full-Stay Cashflow Table */}
      <div className="border border-[#DED8CA] rounded-lg overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#FAF8F4] border-b border-[#DED8CA] text-[10px]">
              <th className="py-1.5 px-3">Ledger Component</th>
              <th className="py-1.5 px-3 text-right">Monthly ({displayCurrency})</th>
              <th className="py-1.5 px-3 text-right">{planner.durationMonths}-Mo Total ({displayCurrency})</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFECE4] font-mono text-[10px]">
            <tr><td className="py-1 px-3 font-sans font-semibold">Gross Stipend</td><td className="py-1 px-3 text-right">{formatMoney(result.grossMonthlyUSD)}</td><td className="py-1 px-3 text-right">{formatMoney(result.totals.totalGrossUSD)}</td></tr>
            <tr><td className="py-1 px-3 font-sans">Withholding / Income Tax</td><td className="py-1 px-3 text-right">-{formatMoney(result.monthlyTaxUSD)}</td><td className="py-1 px-3 text-right">-{formatMoney(result.totals.totalTaxUSD)}</td></tr>
            {result.monthlySocialSecUSD > 0 && (
              <tr><td className="py-1 px-3 font-sans">Employee Social Security ({result.effectiveSocialSecRate.toFixed(1)}%)</td><td className="py-1 px-3 text-right">-{formatMoney(result.monthlySocialSecUSD)}</td><td className="py-1 px-3 text-right">-{formatMoney(result.totals.totalSocialSecUSD)}</td></tr>
            )}
            <tr><td className="py-1 px-3 font-sans">Accommodation</td><td className="py-1 px-3 text-right">-{formatMoney(result.breakdown.rentUSD)}</td><td className="py-1 px-3 text-right">-{formatMoney(result.totals.totalRentUSD)}</td></tr>
            <tr><td className="py-1 px-3 font-sans">Utilities ({result.seasonality.seasonalUtilityLabel})</td><td className="py-1 px-3 text-right">-{formatMoney(result.breakdown.utilitiesUSD)}</td><td className="py-1 px-3 text-right">-{formatMoney(result.totals.totalUtilitiesUSD)}</td></tr>
            <tr><td className="py-1 px-3 font-sans">Fooding &amp; Meals</td><td className="py-1 px-3 text-right">-{formatMoney(result.breakdown.foodUSD)}</td><td className="py-1 px-3 text-right">-{formatMoney(result.totals.totalFoodUSD)}</td></tr>
            <tr><td className="py-1 px-3 font-sans">SIM ({selectedCountry.telecom?.operator}) &amp; Transit</td><td className="py-1 px-3 text-right">-{formatMoney(result.breakdown.telecomUSD + result.breakdown.transitUSD)}</td><td className="py-1 px-3 text-right">-{formatMoney(result.totals.totalTelecomUSD + result.totals.totalTransitUSD)}</td></tr>
            <tr><td className="py-1 px-3 font-sans">Health Insurance &amp; Institutional/Local Fees</td><td className="py-1 px-3 text-right">-{formatMoney(result.breakdown.healthUSD + result.breakdown.benchFeeUSD + result.breakdown.hiddenLocalMonthlyUSD)}</td><td className="py-1 px-3 text-right">-{formatMoney(result.totals.totalHealthUSD + result.totals.totalBenchFeesUSD + result.totals.totalHiddenFeesUSD)}</td></tr>
            <tr><td className="py-1 px-3 font-sans">One-Time Visa &amp; Winter Gear</td><td className="py-1 px-3 text-right">—</td><td className="py-1 px-3 text-right">-{formatMoney(result.upfront.visaUSD + result.upfront.winterGearUSD)}</td></tr>
            <tr className="bg-[#FAF8F4] font-bold"><td className="py-1.5 px-3 font-sans">Net Surplus / Deficit</td><td className="py-1.5 px-3 text-right">{formatMoney(result.monthlyNetSavingsUSD)}/mo</td><td className="py-1.5 px-3 text-right">{formatMoney(result.totals.totalNetAfterEverythingUSD)}</td></tr>
          </tbody>
        </table>
      </div>

      {/* Visa & Proof of Funds */}
      <div className="grid grid-cols-2 gap-3">
        <div className="p-3 border border-[#DED8CA] rounded-lg space-y-1">
          <div className="font-bold uppercase text-[10px] tracking-wider text-[#0F2922]">Visa &amp; Immigration Track</div>
          <div className="font-semibold">{result.visaInfo.visaName}</div>
          <div>Total Visa &amp; Permit Cost: <strong className="font-mono">{result.upfront.visaCoveredByUni ? 'Covered (0)' : formatMoney(result.visaInfo.totalFeeUSD)}</strong> ({result.visaInfo.processingDays})</div>
          <div className="text-[10px] text-[#55605A]">{result.visaInfo.notes}</div>
        </div>

        {result.proofOfFunds && (
          <div className="p-3 border border-[#DED8CA] rounded-lg space-y-1">
            <div className="font-bold uppercase text-[10px] tracking-wider text-[#0F2922]">Embassy Proof-of-Funds / Blocked Account</div>
            <div>Statutory Floor: <strong className="font-mono">{formatMoney(result.proofOfFunds.requiredMonthlyUSD)}/mo</strong> ({result.proofOfFunds.cappedMonths} mo cap: {formatMoney(result.proofOfFunds.requiredTotalUSD)})</div>
            <div>Verdict: <strong>{result.proofOfFunds.passes ? 'PASS — Fully Covered by Offer / Exempt' : `GAP ALERT — Show ${formatMoney(result.proofOfFunds.gapTotalUSD)} in Personal Bank / Blocked Account`}</strong></div>
            <div className="text-[10px] text-[#55605A]">{result.proofOfFunds.mechanism}</div>
          </div>
        )}
      </div>

      {/* Local City Municipal Policy */}
      {result.cityPolicy && (
        <div className="p-2.5 border border-[#DED8CA] rounded-lg space-y-0.5 text-[10px]">
          <div className="font-bold uppercase text-[9px] tracking-wider text-[#0F2922]">
            Local City Policy ({selectedCity.name})
          </div>
          <div><strong>Registration:</strong> {result.cityPolicy.registrationRule}</div>
          <div><strong>Housing Law:</strong> {result.cityPolicy.housingLaw}</div>
        </div>
      )}

            {/* Bilateral Corridor Eligibility, Sovereign Override & City Municipal Policy */}
      {result.bilateral && (
        <div className="p-3 border border-[#DED8CA] rounded-lg bg-[#FAF8F4] space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="font-bold uppercase text-[10px] tracking-wider text-[#0F2922]">
              Bilateral Corridor Policy &amp; Sovereign Override ({activeOrigin.name} → {selectedCountry.name})
            </div>
            <span className="font-mono font-bold text-[10px] text-[#14221D]">
              [{result.bilateral.statusBadge}]
            </span>
          </div>
          <div className="text-[10px] text-[#14221D]"><strong>Corridor Verdict:</strong> {result.bilateral.headline}</div>
          <div className="text-[10px] text-[#44504A]"><strong>Government vs. University Authority:</strong> {result.bilateral.sovereignOverrideRule}</div>
          {result.bilateral.cityMunicipalPolicy && (
            <div className="text-[10px] text-[#44504A]"><strong>City Policy ({selectedCity.name}):</strong> {result.bilateral.cityMunicipalPolicy}</div>
          )}
        </div>
      )}

      {/* Official Sources */}
      <div className="border-t border-[#DED8CA] pt-2 text-[9px] text-[#55605A]">
        <strong className="text-[#14221D]">Verified Official Sources:</strong>{' '}
        {result.sources.slice(0, 5).map(s => `${s.title} (${s.url})`).join(' · ')}
      </div>
    </div>
  );
}
