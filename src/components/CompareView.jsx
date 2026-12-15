import React from 'react';
import { Trash2, ArrowLeft, Scale, CheckCircle2, X } from 'lucide-react';

export default function CompareView({
  pinnedOffers,
  formatMoney,
  displayCurrency,
  onRemove,
  onClearAll,
  onLoadOffer,
  onClose
}) {
  const bestNetTotal = pinnedOffers.length > 0
    ? Math.max(...pinnedOffers.map(p => p.totalNetAfterEverythingUSD))
    : null;
  const bestMonthlySavings = pinnedOffers.length > 0
    ? Math.max(...pinnedOffers.map(p => p.monthlyNetSavingsUSD))
    : null;

  return (
    <div className="max-w-7xl w-full mx-auto px-3.5 sm:px-6 py-6 sm:py-8 space-y-5 sm:space-y-6 relative z-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DED8CA] pb-4 sm:pb-5">
        <div>
          <button
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#55605A] hover:text-[#0F2922] mb-2 transition-colors py-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Planner
          </button>
          <h1 className="text-xl sm:text-3xl font-serif-display text-[#14221D] tracking-tight flex flex-wrap items-center gap-2.5">
            Side-by-Side Offer Comparison
            <span className="text-xs font-sans font-semibold px-2.5 py-0.5 rounded-full bg-[#E8E2D5] text-[#44504A]">
              {pinnedOffers.length} pinned
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-[#5A655F] mt-1">
            Compare after-tax income, real living costs, visa expenses, and PPP adequacy in <span className="font-mono font-bold text-[#0F2922]">{displayCurrency}</span>.
          </p>
        </div>

        {pinnedOffers.length > 0 && (
          <button
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DED8CA] bg-white hover:bg-[#FDF2F2] hover:text-[#9F2B2B] hover:border-[#E7B8B8] text-xs font-semibold text-[#55605A] transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear All Offers
          </button>
        )}
      </div>

      {pinnedOffers.length === 0 ? (
        <div className="bg-white border border-[#DED8CA] rounded-2xl p-8 sm:p-12 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-[#FAF8F4] border border-[#E4DFD3] mx-auto flex items-center justify-center">
            <Scale className="w-5 h-5 text-[#14533C]" />
          </div>
          <h2 className="text-base font-bold text-[#14221D]">No offers pinned yet</h2>
          <p className="text-sm text-[#5A655F] max-w-md mx-auto">
            Select any university or city in the planner, adjust your stipend and perks, and click <strong>Pin to Compare</strong> to stack up to 5 offers side by side.
          </p>
          <button
            onClick={onClose}
            className="mt-2 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2922] text-[#F4F1EA] text-xs font-semibold hover:bg-[#173D33] transition-colors"
          >
            Explore Universities &amp; Cities
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="sm:hidden text-[11px] font-medium text-[#6B726D] flex items-center justify-between px-1">
            <span>Metric labels stay anchored on left</span>
            <span className="font-mono">Swipe →</span>
          </div>

          <div className="bg-white border border-[#DED8CA] rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto touch-scroll">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4DFD3] bg-[#FAF8F4]">
                    <th className="sticky left-0 z-10 bg-[#FAF8F4] shadow-[2px_0_6px_rgba(20,34,29,0.06)] py-3.5 sm:py-4 px-3 sm:px-5 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#6B726D] w-32 sm:w-52 min-w-[128px] sm:min-w-[208px]">
                      Metric ({displayCurrency})
                    </th>
                    {pinnedOffers.map(offer => (
                      <th key={offer.id} className="py-3.5 sm:py-4 px-3.5 sm:px-5 min-w-[185px] sm:min-w-[215px] align-top border-l border-[#EFECE4]">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-[#14221D] truncate">{offer.title}</div>
                            <div className="text-[11px] sm:text-xs text-[#6B726D] font-normal mt-0.5 truncate">
                              {offer.cityName}, {offer.countryName}
                            </div>
                            <div className="text-[10px] sm:text-[11px] font-mono text-[#7A756A] mt-1">
                              {offer.durationMonths} mo • {offer.housingProvided ? 'Housing Incl.' : 'Self Rent'}{offer.accompanyingSpouse ? ' • Couple' : ''}
                            </div>
                          </div>
                          <button
                            onClick={() => onRemove(offer.id)}
                            title="Remove from comparison"
                            aria-label="Remove offer"
                            className="p-1.5 text-[#8A8478] hover:text-[#9F2B2B] rounded transition-colors shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <button
                          onClick={() => onLoadOffer(offer)}
                          className="mt-2 text-[11px] font-semibold text-[#14533C] underline underline-offset-2 hover:text-[#0F2922]"
                        >
                          Restore in Planner
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE2] text-[11px] sm:text-xs">
                  <tr>
                    <td className="sticky left-0 z-10 bg-white shadow-[2px_0_6px_rgba(20,34,29,0.05)] py-3 sm:py-3.5 px-3 sm:px-5 font-medium text-[#5A655F]">Gross Monthly</td>
                    {pinnedOffers.map(o => (
                      <td key={o.id} className="py-3 sm:py-3.5 px-3.5 sm:px-5 font-mono font-semibold text-[#14221D] border-l border-[#F0ECE2]">
                        {formatMoney(o.grossMonthlyUSD)}/mo
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="sticky left-0 z-10 bg-white shadow-[2px_0_6px_rgba(20,34,29,0.05)] py-3 sm:py-3.5 px-3 sm:px-5 font-medium text-[#5A655F]">Income Tax</td>
                    {pinnedOffers.map(o => (
                      <td key={o.id} className="py-3 sm:py-3.5 px-3.5 sm:px-5 font-mono text-[#9F2B2B] border-l border-[#F0ECE2]">
                        {o.monthlyTaxUSD === 0 ? '0% (Exempt)' : `-${formatMoney(o.monthlyTaxUSD)}/mo (${o.effectiveTaxRate.toFixed(1)}%)`}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="sticky left-0 z-10 bg-white shadow-[2px_0_6px_rgba(20,34,29,0.05)] py-3 sm:py-3.5 px-3 sm:px-5 font-medium text-[#5A655F]">Rent &amp; Utilities</td>
                    {pinnedOffers.map(o => (
                      <td key={o.id} className="py-3 sm:py-3.5 px-3.5 sm:px-5 font-mono text-[#44504A] border-l border-[#F0ECE2]">
                        {o.housingProvided ? 'Provided (0)' : `-${formatMoney(o.rentAndUtilUSD)}/mo`}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="sticky left-0 z-10 bg-white shadow-[2px_0_6px_rgba(20,34,29,0.05)] py-3 sm:py-3.5 px-3 sm:px-5 font-medium text-[#5A655F]">Food, SIM &amp; Fees</td>
                    {pinnedOffers.map(o => (
                      <td key={o.id} className="py-3 sm:py-3.5 px-3.5 sm:px-5 font-mono text-[#44504A] border-l border-[#F0ECE2]">
                        -{formatMoney(o.otherLivingUSD)}/mo
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-[#FAF8F4]">
                    <td className="sticky left-0 z-10 bg-[#FAF8F4] shadow-[2px_0_6px_rgba(20,34,29,0.05)] py-3 sm:py-3.5 px-3 sm:px-5 font-bold text-[#14221D]">Monthly Savings</td>
                    {pinnedOffers.map(o => {
                      const isBest = pinnedOffers.length > 1 && o.monthlyNetSavingsUSD === bestMonthlySavings && o.monthlyNetSavingsUSD > 0;
                      return (
                        <td key={o.id} className="py-3 sm:py-3.5 px-3.5 sm:px-5 font-mono font-bold border-l border-[#F0ECE2]">
                          <span className={o.monthlyNetSavingsUSD >= 0 ? 'text-[#14533C]' : 'text-[#9F2B2B]'}>
                            {formatMoney(o.monthlyNetSavingsUSD)}/mo
                          </span>
                          {isBest && (
                            <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded bg-[#EDF5F0] text-[#14533C] border border-[#B8D8C6]">
                              <CheckCircle2 className="w-3 h-3" /> Top
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="sticky left-0 z-10 bg-white shadow-[2px_0_6px_rgba(20,34,29,0.05)] py-3 sm:py-3.5 px-3 sm:px-5 font-medium text-[#5A655F]">Visa &amp; Permits</td>
                    {pinnedOffers.map(o => (
                      <td key={o.id} className="py-3 sm:py-3.5 px-3.5 sm:px-5 border-l border-[#F0ECE2]">
                        <div className="font-mono text-[#14221D] font-semibold">{formatMoney(o.visaFeeUSD)}</div>
                        <div className="text-[10px] sm:text-[11px] text-[#7A756A] truncate max-w-[165px] sm:max-w-[190px]" title={o.visaName}>{o.visaName}</div>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="sticky left-0 z-10 bg-white shadow-[2px_0_6px_rgba(20,34,29,0.05)] py-3 sm:py-3.5 px-3 sm:px-5 font-medium text-[#5A655F]">PPP Adequacy</td>
                    {pinnedOffers.map(o => (
                      <td key={o.id} className="py-3 sm:py-3.5 px-3.5 sm:px-5 border-l border-[#F0ECE2]">
                        <span className={`inline-block font-mono font-semibold px-2 py-0.5 rounded ${
                          o.adequacy >= 1.25
                            ? 'bg-[#EDF5F0] text-[#14533C] border border-[#B8D8C6]'
                            : o.adequacy >= 0.95
                              ? 'bg-[#FDF6EA] text-[#9A5B13] border border-[#EBD2A7]'
                              : 'bg-[#FDF2F2] text-[#9F2B2B] border border-[#E7B8B8]'
                        }`}>
                          {o.adequacy.toFixed(2)}× costs
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="sticky left-0 z-10 bg-white shadow-[2px_0_6px_rgba(20,34,29,0.05)] py-3 sm:py-3.5 px-3 sm:px-5 font-medium text-[#5A655F]">Embassy Funds</td>
                    {pinnedOffers.map(o => (
                      <td key={o.id} className="py-3 sm:py-3.5 px-3.5 sm:px-5 border-l border-[#F0ECE2]">
                        {o.proofOfFundsPasses === undefined ? (
                          <span className="text-[#8A8478]">—</span>
                        ) : o.proofOfFundsPasses ? (
                          <span className="inline-block font-semibold px-2 py-0.5 rounded bg-[#EDF5F0] text-[#14533C] border border-[#B8D8C6]">
                            PASS
                          </span>
                        ) : (
                          <span className="inline-block font-mono font-semibold px-2 py-0.5 rounded bg-[#FDF6EA] text-[#9A5B13] border border-[#EBD2A7]">
                            Gap: {formatMoney(o.proofOfFundsGapUSD || 0)}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="sticky left-0 z-10 bg-white shadow-[2px_0_6px_rgba(20,34,29,0.05)] py-3 sm:py-3.5 px-3 sm:px-5 font-medium text-[#5A655F]">Est. Tax Refund</td>
                    {pinnedOffers.map(o => (
                      <td key={o.id} className="py-3 sm:py-3.5 px-3.5 sm:px-5 font-mono border-l border-[#F0ECE2]">
                        {(o.estimatedTaxRefundUSD || 0) > 5 ? (
                          <span className="font-semibold text-[#14533C]">+{formatMoney(o.estimatedTaxRefundUSD)}</span>
                        ) : (
                          <span className="text-[#8A8478]">0</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="sticky left-0 z-10 bg-white shadow-[2px_0_6px_rgba(20,34,29,0.05)] py-3 sm:py-3.5 px-3 sm:px-5 font-medium text-[#5A655F]">Corridor Policy</td>
                    {pinnedOffers.map(o => {
                      const lvl = o.bilateralLevel || 'clear';
                      const cls = lvl === 'critical'
                        ? 'bg-[#FDF2F2] text-[#9F2B2B] border-[#E7B8B8]'
                        : lvl === 'warning'
                          ? 'bg-[#FDF6EA] text-[#9A5B13] border-[#EBD2A7]'
                          : lvl === 'advantage'
                            ? 'bg-[#EDF5F0] text-[#14533C] border-[#B8D8C6]'
                            : 'bg-[#FAF8F4] text-[#44504A] border-[#E4DFD3]';
                      return (
                        <td key={o.id} className="py-3 sm:py-3.5 px-3.5 sm:px-5 border-l border-[#F0ECE2]">
                          <span className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded border max-w-[180px] truncate ${cls}`} title={o.bilateralBadge || 'Standard Corridor'}>
                            {o.bilateralBadge || 'Standard Corridor'}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                  <tr className="bg-[#0F2922] text-[#F4F1EA]">
                    <td className="sticky left-0 z-10 bg-[#0F2922] shadow-[2px_0_8px_rgba(0,0,0,0.22)] py-3.5 sm:py-4 px-3 sm:px-5 font-semibold">Full-Stay Net</td>
                    {pinnedOffers.map(o => {
                      const isBest = pinnedOffers.length > 1 && o.totalNetAfterEverythingUSD === bestNetTotal;
                      return (
                        <td key={o.id} className="py-3.5 sm:py-4 px-3.5 sm:px-5 font-mono text-xs sm:text-sm font-bold border-l border-white/10">
                          <span className={o.totalNetAfterEverythingUSD >= 0 ? 'text-[#8EE0B7]' : 'text-[#F39C9C]'}>
                            {formatMoney(o.totalNetAfterEverythingUSD)}
                          </span>
                          {isBest && (
                            <span className="ml-1.5 text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded bg-[#E07A47]/25 text-[#FFD2BA]">
                              Best
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
