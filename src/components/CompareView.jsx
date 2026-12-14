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
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6 relative z-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DED8CA] pb-5">
        <div>
          <button
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#55605A] hover:text-[#0F2922] mb-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Planner
          </button>
          <h1 className="text-2xl sm:text-3xl font-serif-display text-[#14221D] tracking-tight flex items-center gap-2.5">
            Side-by-Side Offer Comparison
            <span className="text-xs font-sans font-semibold px-2.5 py-0.5 rounded-full bg-[#E8E2D5] text-[#44504A]">
              {pinnedOffers.length} pinned
            </span>
          </h1>
          <p className="text-sm text-[#5A655F] mt-1">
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
        <div className="bg-white border border-[#DED8CA] rounded-2xl p-12 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-[#FAF8F4] border border-[#E4DFD3] mx-auto flex items-center justify-center">
            <Scale className="w-5 h-5 text-[#14533C]" />
          </div>
          <h2 className="text-base font-bold text-[#14221D]">No offers pinned yet</h2>
          <p className="text-sm text-[#5A655F] max-w-md mx-auto">
            Select any university or city in the planner, adjust your stipend and accommodation, and click <strong>Pin to Compare</strong> to stack up to 5 offers side by side.
          </p>
          <button
            onClick={onClose}
            className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F2922] text-[#F4F1EA] text-xs font-semibold hover:bg-[#173D33] transition-colors"
          >
            Explore Universities &amp; Cities
          </button>
        </div>
      ) : (
        <div className="bg-white border border-[#DED8CA] rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E4DFD3] bg-[#FAF8F4]">
                  <th className="py-4 px-5 text-xs font-bold uppercase tracking-wider text-[#6B726D] w-52">
                    Metric ({displayCurrency})
                  </th>
                  {pinnedOffers.map(offer => (
                    <th key={offer.id} className="py-4 px-5 min-w-[215px] align-top border-l border-[#EFECE4]">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-[#14221D]">{offer.title}</div>
                          <div className="text-xs text-[#6B726D] font-normal mt-0.5">
                            {offer.cityName}, {offer.countryName}
                          </div>
                          <div className="text-[11px] font-mono text-[#7A756A] mt-1">
                            {offer.durationMonths} mo • {offer.housingProvided ? 'Housing Included' : 'Self-Paid Rent'}
                          </div>
                        </div>
                        <button
                          onClick={() => onRemove(offer.id)}
                          title="Remove from comparison"
                          className="p-1 text-[#8A8478] hover:text-[#9F2B2B] rounded transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <button
                        onClick={() => onLoadOffer(offer)}
                        className="mt-2.5 text-[11px] font-semibold text-[#14533C] underline underline-offset-2 hover:text-[#0F2922]"
                      >
                        Restore in Planner
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE2] text-xs">
                <tr>
                  <td className="py-3.5 px-5 font-medium text-[#5A655F]">Gross Monthly Stipend</td>
                  {pinnedOffers.map(o => (
                    <td key={o.id} className="py-3.5 px-5 font-mono font-semibold text-[#14221D] border-l border-[#F0ECE2]">
                      {formatMoney(o.grossMonthlyUSD)}/mo
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-medium text-[#5A655F]">Income / Withholding Tax</td>
                  {pinnedOffers.map(o => (
                    <td key={o.id} className="py-3.5 px-5 font-mono text-[#9F2B2B] border-l border-[#F0ECE2]">
                      {o.monthlyTaxUSD === 0 ? '0% (Exempt)' : `-${formatMoney(o.monthlyTaxUSD)}/mo (${o.effectiveTaxRate.toFixed(1)}%)`}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-medium text-[#5A655F]">Accommodation + Utilities</td>
                  {pinnedOffers.map(o => (
                    <td key={o.id} className="py-3.5 px-5 font-mono text-[#44504A] border-l border-[#F0ECE2]">
                      {o.housingProvided ? 'Provided (0)' : `-${formatMoney(o.rentAndUtilUSD)}/mo`}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-medium text-[#5A655F]">Food, SIM, Transit &amp; Health</td>
                  {pinnedOffers.map(o => (
                    <td key={o.id} className="py-3.5 px-5 font-mono text-[#44504A] border-l border-[#F0ECE2]">
                      -{formatMoney(o.otherLivingUSD)}/mo
                    </td>
                  ))}
                </tr>
                <tr className="bg-[#FAF8F4]/80">
                  <td className="py-3.5 px-5 font-bold text-[#14221D]">Monthly Net Savings</td>
                  {pinnedOffers.map(o => {
                    const isBest = pinnedOffers.length > 1 && o.monthlyNetSavingsUSD === bestMonthlySavings && o.monthlyNetSavingsUSD > 0;
                    return (
                      <td key={o.id} className="py-3.5 px-5 font-mono font-bold border-l border-[#F0ECE2]">
                        <span className={o.monthlyNetSavingsUSD >= 0 ? 'text-[#14533C]' : 'text-[#9F2B2B]'}>
                          {formatMoney(o.monthlyNetSavingsUSD)}/mo
                        </span>
                        {isBest && (
                          <span className="ml-2 inline-flex items-center gap-0.5 text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded bg-[#EDF5F0] text-[#14533C] border border-[#B8D8C6]">
                            <CheckCircle2 className="w-3 h-3" /> Highest
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-medium text-[#5A655F]">One-Time Visa &amp; Permit Fees</td>
                  {pinnedOffers.map(o => (
                    <td key={o.id} className="py-3.5 px-5 border-l border-[#F0ECE2]">
                      <div className="font-mono text-[#14221D] font-semibold">{formatMoney(o.visaFeeUSD)}</div>
                      <div className="text-[11px] text-[#7A756A] truncate max-w-[190px]" title={o.visaName}>{o.visaName}</div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-medium text-[#5A655F]">PPP Affordability Ratio</td>
                  {pinnedOffers.map(o => (
                    <td key={o.id} className="py-3.5 px-5 border-l border-[#F0ECE2]">
                      <span className={`inline-block font-mono font-semibold px-2 py-0.5 rounded ${
                        o.adequacy >= 1.25
                          ? 'bg-[#EDF5F0] text-[#14533C] border border-[#B8D8C6]'
                          : o.adequacy >= 0.95
                            ? 'bg-[#FDF6EA] text-[#9A5B13] border border-[#EBD2A7]'
                            : 'bg-[#FDF2F2] text-[#9F2B2B] border border-[#E7B8B8]'
                      }`}>
                        {o.adequacy.toFixed(2)}× local costs
                      </span>
                    </td>
                  ))}
                </tr>
                <tr className="bg-[#0F2922] text-[#F4F1EA]">
                  <td className="py-4 px-5 font-semibold">Full-Stay Net Take-Home</td>
                  {pinnedOffers.map(o => {
                    const isBest = pinnedOffers.length > 1 && o.totalNetAfterEverythingUSD === bestNetTotal;
                    return (
                      <td key={o.id} className="py-4 px-5 font-mono text-sm font-bold border-l border-white/10">
                        <span className={o.totalNetAfterEverythingUSD >= 0 ? 'text-[#8EE0B7]' : 'text-[#F39C9C]'}>
                          {formatMoney(o.totalNetAfterEverythingUSD)}
                        </span>
                        {isBest && (
                          <span className="ml-2 text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded bg-[#E07A47]/25 text-[#FFD2BA]">
                            Best Overall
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
      )}
    </div>
  );
}
