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
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <button
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-stone-900 mb-2 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Planner
          </button>
          <h1 className="text-2xl sm:text-3xl font-serif-display text-stone-900 tracking-tight flex items-center gap-2.5">
            Side-by-Side Offer Comparison
            <span className="text-xs font-sans font-semibold px-2.5 py-0.5 rounded-full bg-stone-200 text-stone-700">
              {pinnedOffers.length} pinned
            </span>
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            Compare after-tax income, real living costs, visa expenses, and PPP adequacy in <span className="font-mono font-semibold text-stone-700">{displayCurrency}</span>.
          </p>
        </div>

        {pinnedOffers.length > 0 && (
          <button
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-medium text-stone-600 transition"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear All Offers
          </button>
        )}
      </div>

      {pinnedOffers.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center space-y-3">
          <div className="w-11 h-11 rounded-full bg-stone-100 mx-auto flex items-center justify-center">
            <Scale className="w-5 h-5 text-stone-500" />
          </div>
          <h2 className="text-base font-semibold text-stone-900">No offers pinned yet</h2>
          <p className="text-sm text-stone-500 max-w-md mx-auto">
            Select any university or city in the planner, adjust your stipend and accommodation, and click <strong>Pin to Compare</strong> to stack up to 5 offers side by side.
          </p>
          <button
            onClick={onClose}
            className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 transition"
          >
            Explore Universities &amp; Cities
          </button>
        </div>
      ) : (
        <div className="bg-white border border-stone-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50/70">
                  <th className="py-4 px-5 text-xs font-semibold uppercase tracking-wider text-stone-500 w-52">
                    Metric ({displayCurrency})
                  </th>
                  {pinnedOffers.map(offer => (
                    <th key={offer.id} className="py-4 px-5 min-w-[210px] align-top border-l border-stone-100">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-stone-900">{offer.title}</div>
                          <div className="text-xs text-stone-500 font-normal mt-0.5">
                            {offer.cityName}, {offer.countryName}
                          </div>
                          <div className="text-[11px] font-mono text-stone-500 mt-1">
                            {offer.durationMonths} mo • {offer.housingProvided ? 'Housing Included' : 'Self-Paid Rent'}
                          </div>
                        </div>
                        <button
                          onClick={() => onRemove(offer.id)}
                          title="Remove from comparison"
                          className="p-1 text-stone-400 hover:text-rose-600 rounded transition"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <button
                        onClick={() => onLoadOffer(offer)}
                        className="mt-2.5 text-[11px] font-semibold text-stone-700 underline underline-offset-2 hover:text-stone-950"
                      >
                        Open in Planner
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-xs">
                <tr>
                  <td className="py-3.5 px-5 font-medium text-stone-600">Gross Monthly Stipend</td>
                  {pinnedOffers.map(o => (
                    <td key={o.id} className="py-3.5 px-5 font-mono font-semibold text-stone-900 border-l border-stone-100">
                      {formatMoney(o.grossMonthlyUSD)}/mo
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-medium text-stone-600">Income / Withholding Tax</td>
                  {pinnedOffers.map(o => (
                    <td key={o.id} className="py-3.5 px-5 font-mono text-rose-700 border-l border-stone-100">
                      {o.monthlyTaxUSD === 0 ? '0% (Exempt)' : `-${formatMoney(o.monthlyTaxUSD)}/mo (${o.effectiveTaxRate.toFixed(1)}%)`}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-medium text-stone-600">Accommodation + Utilities</td>
                  {pinnedOffers.map(o => (
                    <td key={o.id} className="py-3.5 px-5 font-mono text-stone-700 border-l border-stone-100">
                      {o.housingProvided ? 'Provided (0)' : `-${formatMoney(o.rentAndUtilUSD)}/mo`}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-medium text-stone-600">Food, SIM, Transit &amp; Health</td>
                  {pinnedOffers.map(o => (
                    <td key={o.id} className="py-3.5 px-5 font-mono text-stone-700 border-l border-stone-100">
                      -{formatMoney(o.otherLivingUSD)}/mo
                    </td>
                  ))}
                </tr>
                <tr className="bg-stone-50/60">
                  <td className="py-3.5 px-5 font-semibold text-stone-900">Monthly Net Savings</td>
                  {pinnedOffers.map(o => {
                    const isBest = pinnedOffers.length > 1 && o.monthlyNetSavingsUSD === bestMonthlySavings && o.monthlyNetSavingsUSD > 0;
                    return (
                      <td key={o.id} className="py-3.5 px-5 font-mono font-bold border-l border-stone-100">
                        <span className={o.monthlyNetSavingsUSD >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                          {formatMoney(o.monthlyNetSavingsUSD)}/mo
                        </span>
                        {isBest && (
                          <span className="ml-2 inline-flex items-center gap-0.5 text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                            <CheckCircle2 className="w-3 h-3" /> Highest
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-medium text-stone-600">One-Time Visa &amp; Permit Fees</td>
                  {pinnedOffers.map(o => (
                    <td key={o.id} className="py-3.5 px-5 border-l border-stone-100">
                      <div className="font-mono text-stone-900 font-medium">{formatMoney(o.visaFeeUSD)}</div>
                      <div className="text-[11px] text-stone-500 truncate max-w-[190px]" title={o.visaName}>{o.visaName}</div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-medium text-stone-600">PPP Affordability Ratio</td>
                  {pinnedOffers.map(o => (
                    <td key={o.id} className="py-3.5 px-5 border-l border-stone-100">
                      <span className={`inline-block font-mono font-semibold px-2 py-0.5 rounded ${
                        o.adequacy >= 1.25
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : o.adequacy >= 0.95
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                      }`}>
                        {o.adequacy.toFixed(2)}× local costs
                      </span>
                    </td>
                  ))}
                </tr>
                <tr className="bg-stone-900 text-white">
                  <td className="py-4 px-5 font-semibold">Full-Stay Net Take-Home</td>
                  {pinnedOffers.map(o => {
                    const isBest = pinnedOffers.length > 1 && o.totalNetAfterEverythingUSD === bestNetTotal;
                    return (
                      <td key={o.id} className="py-4 px-5 font-mono text-sm font-bold border-l border-stone-800">
                        <span className={o.totalNetAfterEverythingUSD >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                          {formatMoney(o.totalNetAfterEverythingUSD)}
                        </span>
                        {isBest && (
                          <span className="ml-2 text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200">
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
