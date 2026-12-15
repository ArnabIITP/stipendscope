import React from 'react';

export default function StipendAllocationBar({ result, formatMoney }) {
  if (!result || result.grossMonthlyUSD <= 0) return null;

  const gross = result.grossMonthlyUSD;
  const taxesAndSS = result.monthlyTaxUSD + (result.monthlySocialSecUSD || 0);
  const housing = result.breakdown.rentUSD + result.breakdown.utilitiesUSD;
  const dailyLiving = result.breakdown.foodUSD + result.breakdown.telecomUSD + result.breakdown.transitUSD + result.breakdown.hiddenLocalMonthlyUSD;
  const feesAndIns = result.breakdown.healthUSD + result.breakdown.benchFeeUSD;
  const surplus = Math.max(0, result.monthlyNetSavingsUSD);
  const deficit = result.monthlyNetSavingsUSD < 0 ? Math.abs(result.monthlyNetSavingsUSD) : 0;

  const denom = Math.max(gross, taxesAndSS + housing + dailyLiving + feesAndIns);

  const segments = [
    { key: 'tax', label: 'Tax & Social Sec', val: taxesAndSS, color: 'bg-[#B84A39]', dot: 'bg-[#B84A39]' },
    { key: 'house', label: 'Housing & Util', val: housing, color: 'bg-[#2B5948]', dot: 'bg-[#2B5948]' },
    { key: 'living', label: 'Food, SIM & Transit', val: dailyLiving, color: 'bg-[#D98245]', dot: 'bg-[#D98245]' },
    { key: 'fees', label: 'Bench & Insurance', val: feesAndIns, color: 'bg-[#6D5F8D]', dot: 'bg-[#6D5F8D]' },
    { key: 'save', label: 'Net Surplus', val: surplus, color: 'bg-[#14533C]', dot: 'bg-[#14533C]' }
  ].filter(s => s.val > 0.5);

  return (
    <div className="space-y-2.5 pb-3 border-b border-[#EFECE4]">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-[#55605A]">Monthly Gross Stipend Allocation</span>
        {deficit > 0 ? (
          <span className="font-mono font-bold text-[#9F2B2B]">
            Shortfall: -{formatMoney(deficit)}/mo ({Math.round((deficit / gross) * 100)}% over gross)
          </span>
        ) : (
          <span className="font-mono font-semibold text-[#14533C]">
            Saves {Math.round((surplus / gross) * 100)}% of gross
          </span>
        )}
      </div>

      {/* Segmented Visual Bar */}
      <div className="h-3 w-full rounded-full bg-[#EFECE4] overflow-hidden flex gap-[1px]">
        {segments.map(seg => {
          const pct = (seg.val / denom) * 100;
          return (
            <div
              key={seg.key}
              style={{ width: `${Math.max(1.5, pct)}%` }}
              title={`${seg.label}: ${formatMoney(seg.val)}/mo (${Math.round((seg.val / gross) * 100)}%)`}
              className={`${seg.color} h-full transition-all`}
            />
          );
        })}
      </div>

      {/* Compact Inline Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#55605A]">
        {segments.map(seg => (
          <span key={seg.key} className="inline-flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${seg.dot} shrink-0`} />
            <span>{seg.label}</span>
            <span className="font-mono font-semibold text-[#14221D]">
              {Math.round((seg.val / gross) * 100)}%
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
