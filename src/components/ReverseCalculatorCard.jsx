import React, { useState, useMemo } from 'react';
import { Target, ArrowUpRight } from 'lucide-react';
import { solveRequiredGrossStipend } from '../utils/calculator';

export default function ReverseCalculatorCard({
  country,
  city,
  university,
  citizenshipCode,
  stipendType,
  durationMonths,
  result,
  displayCurrency,
  formatMoney,
  liveRates,
  onApplyStipend
}) {
  const [targetMonthlySavingsUSD, setTargetMonthlySavingsUSD] = useState(0);
  const [includeVisaInBreakEven, setIncludeVisaInBreakEven] = useState(true);

  const solved = useMemo(() => {
    return solveRequiredGrossStipend({
      country,
      city,
      university,
      citizenshipCode,
      stipendType,
      durationMonths,
      totalMonthlyLivingExpensesUSD: result.breakdown.totalMonthlyLivingExpensesUSD,
      targetMonthlySavingsUSD: Number(targetMonthlySavingsUSD) || 0,
      amortizeVisaUSD: includeVisaInBreakEven ? (result.upfront.visaUSD + result.upfront.winterGearUSD) : 0,
      liveRates
    });
  }, [country, city, university, citizenshipCode, stipendType, durationMonths, result, targetMonthlySavingsUSD, includeVisaInBreakEven, liveRates]);

  const gapVsOfferUSD = result.grossMonthlyUSD - solved.requiredGrossUSD;

  return (
    <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#6B726D] flex items-center gap-1.5">
            <Target className="w-4 h-4 text-[#B4532A]" />
            Reverse Break-Even Stipend Calculator
          </h3>
          <p className="text-[11px] text-[#6B726D] mt-0.5">
            Find the exact gross monthly stipend needed to negotiate or break even after {country.name} tax &amp; your selected perks.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onApplyStipend(Math.ceil(solved.requiredGrossLocal / 10) * 10, country.currency)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F2922] hover:bg-[#173D33] text-[#F4F1EA] text-xs font-semibold transition-colors"
        >
          Apply to Offer <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Desired Monthly Savings Target Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FAF8F4] border border-[#E7E2D6] rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-[#44504A] mr-1">Target Surplus:</span>
          {[
            { val: 0, label: '$0 Break-Even' },
            { val: 250, label: '+$250/mo' },
            { val: 500, label: '+$500/mo' },
            { val: 1000, label: '+$1,000/mo' }
          ].map(opt => (
            <button
              key={opt.val}
              type="button"
              onClick={() => setTargetMonthlySavingsUSD(opt.val)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                Number(targetMonthlySavingsUSD) === opt.val
                  ? 'bg-[#0F2922] text-[#F4F1EA] border-[#0F2922]'
                  : 'bg-white text-[#55605A] border-[#DED8CA] hover:border-[#0F2922]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-1.5 text-[11px] text-[#55605A] cursor-pointer">
          <input
            type="checkbox"
            checked={includeVisaInBreakEven}
            onChange={(e) => setIncludeVisaInBreakEven(e.target.checked)}
            className="w-3.5 h-3.5 accent-[#0F2922]"
          />
          <span>Amortize visa &amp; winter gear</span>
        </label>
      </div>

      {/* Solved Output Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
          <div className="text-[#6B726D]">Required Gross ({displayCurrency})</div>
          <div className="text-lg font-bold font-mono text-[#0F2922] mt-0.5">
            {formatMoney(solved.requiredGrossUSD)}/mo
          </div>
          <div className="text-[10px] text-[#7A756A]">
            Eff. tax at target: {solved.effectiveTaxRateAtTarget.toFixed(1)}%
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
          <div className="text-[#6B726D]">Required Gross ({country.currency})</div>
          <div className="text-lg font-bold font-mono text-[#14533C] mt-0.5">
            {country.symbol}{Math.ceil(solved.requiredGrossLocal).toLocaleString()}/mo
          </div>
          <div className="text-[10px] text-[#7A756A]">
            Ask your PI / grant committee for this
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6]">
          <div className="text-[#6B726D]">Your Current Offer vs Target</div>
          <div className={`text-lg font-bold font-mono mt-0.5 ${gapVsOfferUSD >= 0 ? 'text-[#14533C]' : 'text-[#9F2B2B]'}`}>
            {gapVsOfferUSD >= 0 ? `+${formatMoney(gapVsOfferUSD)}` : formatMoney(gapVsOfferUSD)}/mo
          </div>
          <div className="text-[10px] text-[#7A756A]">
            {gapVsOfferUSD >= 0 ? 'Exceeds target comfortably' : 'Shortfall vs desired target'}
          </div>
        </div>
      </div>
    </div>
  );
}
