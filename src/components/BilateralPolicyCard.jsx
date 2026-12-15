import React from 'react';
import { ShieldAlert, ShieldCheck, Globe2, MapPin, Building2, Scale } from 'lucide-react';

export default function BilateralPolicyCard({ bilateral, origin, country, city, university }) {
  if (!bilateral) return null;

  const badgeStyles = {
    critical: 'bg-[#FDF2F2] text-[#9F2B2B] border-[#E7B8B8]',
    warning: 'bg-[#FDF6EA] text-[#9A5B13] border-[#EBD2A7]',
    advantage: 'bg-[#EDF5F0] text-[#14533C] border-[#B8D8C6]',
    info: 'bg-[#F0F4F8] text-[#1E4B6E] border-[#C5D8E8]',
    clear: 'bg-[#FAF8F4] text-[#44504A] border-[#E4DFD3]'
  };

  const alertBoxStyles = {
    critical: 'bg-[#FDF2F2]/90 border-[#E7B8B8] text-[#7A1D1D]',
    warning: 'bg-[#FDF6EA]/90 border-[#EBD2A7] text-[#7C450B]',
    advantage: 'bg-[#EDF5F0]/80 border-[#C6E0D1] text-[#144734]',
    info: 'bg-[#FAF8F4] border-[#E4DFD3] text-[#2D3833]'
  };

  return (
    <div className={`border rounded-2xl p-5 shadow-xs space-y-4 ${
      bilateral.statusLevel === 'critical'
        ? 'bg-[#FFFDFD] border-[#E7B8B8]'
        : bilateral.statusLevel === 'warning'
          ? 'bg-[#FFFDF9] border-[#EBD2A7]'
          : 'bg-white/95 border-[#DED8CA]'
    }`}>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="space-y-0.5">
          <h2 className="text-sm font-bold text-[#0F2922] flex items-center gap-2">
            {bilateral.statusLevel === 'critical' || bilateral.statusLevel === 'warning'
              ? <ShieldAlert className="w-4 h-4 text-[#B4532A]" />
              : <Globe2 className="w-4 h-4 text-[#14533C]" />}
            Bilateral Corridor &amp; Sovereign Policy ({origin.name} → {university ? university.shortName : country.name})
          </h2>
          <p className="text-xs text-[#44504A] leading-relaxed">
            {bilateral.headline}
          </p>
        </div>

        <span className={`text-[11px] font-bold px-3 py-1 rounded-full border shrink-0 ${badgeStyles[bilateral.statusLevel] || badgeStyles.clear}`}>
          {bilateral.statusBadge}
        </span>
      </div>

      {/* Corridor-Specific & Institutional Eligibility Alerts */}
      {bilateral.alerts.length > 0 && (
        <div className="space-y-2.5">
          {bilateral.alerts.map((a, idx) => (
            <div
              key={idx}
              className={`p-3.5 rounded-xl border text-xs leading-relaxed space-y-1 ${alertBoxStyles[a.severity] || alertBoxStyles.info}`}
            >
              <div className="font-bold">{a.title}</div>
              <p className="opacity-95">{a.detail}</p>
            </div>
          ))}
        </div>
      )}

      {/* Explicit University Exemption vs. Sovereign Government Override Rule */}
      <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E4DFD3] flex items-start gap-2.5 text-xs text-[#2D3833] leading-relaxed">
        <Scale className="w-4 h-4 text-[#0F2922] shrink-0 mt-0.5" />
        <div>
          <div className="font-bold text-[#0F2922] mb-0.5">University Admission vs. National Government Authority</div>
          <p>{bilateral.sovereignOverrideRule}</p>
        </div>
      </div>

      {/* City Municipal Policy & Institutional Governance Side-by-Side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        {bilateral.cityMunicipalPolicy && (
          <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6] space-y-1">
            <div className="font-bold text-[#0F2922] flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#B4532A]" />
              City Municipal Policy ({city.name})
            </div>
            <p className="text-[11px] text-[#4B5751] leading-relaxed">
              {bilateral.cityMunicipalPolicy}
            </p>
          </div>
        )}

        <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6] space-y-1">
          <div className="font-bold text-[#0F2922] flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-[#14533C]" />
            Institutional Governance ({university ? university.shortName : city.name})
          </div>
          <p className="text-[11px] text-[#4B5751] leading-relaxed">
            {bilateral.universityGovernanceNote}
          </p>
        </div>
      </div>
    </div>
  );
}
