import React, { useState, useMemo } from 'react';
import { CalendarClock, Award, ExternalLink, AlertTriangle, Sparkles } from 'lucide-react';
import { buildPreDepartureTimeline, getMatchedFellowships } from '../utils/calculator';

function getDefaultStartDate() {
  const d = new Date(Date.now() + 135 * 86400000);
  return d.toISOString().slice(0, 10);
}

export default function TimelineAndFellowshipsTab({
  country,
  university,
  origin,
  durationMonths,
  timelineSteps
}) {
  const [targetStartDate, setTargetStartDate] = useState(getDefaultStartDate);
  const [checkedSteps, setCheckedSteps] = useState({});

  const datedSteps = useMemo(
    () => buildPreDepartureTimeline(timelineSteps, targetStartDate),
    [timelineSteps, targetStartDate]
  );

  const fellowships = useMemo(
    () => getMatchedFellowships(origin.code, country.code),
    [origin.code, country.code]
  );

  const toggleStep = (idx) => {
    setCheckedSteps(prev => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <div className="space-y-4">
      {/* Reverse Pre-Departure Countdown Timeline */}
      <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE4] pb-3.5">
          <div>
            <h2 className="text-sm font-bold text-[#0F2922] flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#B4532A]" />
              Reverse Pre-Departure Countdown ({country.name})
            </h2>
            <p className="text-[11px] text-[#6B726D] mt-0.5">
              Pick your target lab start date to calculate exact visa, housing &amp; registration deadlines for {university ? university.shortName : country.name} ({durationMonths}m).
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-[#55605A]">Target Start:</label>
            <input
              type="date"
              value={targetStartDate}
              onChange={(e) => setTargetStartDate(e.target.value)}
              className="px-2.5 py-1.5 bg-[#FAF8F4] border border-[#DED8CA] focus:bg-white focus:border-[#0F2922] rounded-xl text-base sm:text-xs font-mono font-semibold text-[#14221D] focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-2.5">
          {datedSteps.map((step, idx) => {
            const done = Boolean(checkedSteps[idx]);
            return (
              <div
                key={idx}
                onClick={() => toggleStep(idx)}
                className={`p-3.5 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 ${
                  done
                    ? 'bg-[#EDF5F0]/70 border-[#B8D8C6]'
                    : step.isPast
                      ? 'bg-[#FDF6EA]/60 border-[#EBD2A7]'
                      : 'bg-[#FAF8F4] border-[#E7E2D6] hover:border-[#CFC7B8]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={done}
                  onChange={() => {}}
                  className="mt-1 w-4 h-4 accent-[#14533C] shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#0F2922] text-[#F4F1EA]">
                        {step.marker}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B726D]">
                        {step.phase}
                      </span>
                      {step.isPast && !done && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#9A5B13]">
                          <AlertTriangle className="w-3 h-3" /> Start ASAP
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-mono font-semibold text-[#44504A]">
                      {step.dateFormatted}
                    </span>
                  </div>
                  <div className={`text-xs font-bold mt-1 ${done ? 'line-through text-[#6B726D]' : 'text-[#14221D]'}`}>
                    {step.title}
                  </div>
                  <p className="text-[11px] text-[#55605A] leading-relaxed mt-0.5">
                    {step.detail}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Corridor-Matched Funded Fellowships & Programs */}
      <div className="bg-white/95 border border-[#DED8CA] rounded-2xl p-5 shadow-xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE4] pb-3">
          <div>
            <h2 className="text-sm font-bold text-[#0F2922] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#14533C]" />
              Corridor-Matched Funded Research Programs ({origin.name} → {country.name})
            </h2>
            <p className="text-[11px] text-[#6B726D] mt-0.5">
              Official stipend-backed fellowships and structured visiting internships open to {origin.name} passport holders targeting {country.name}.
            </p>
          </div>
          <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-[#EDF5F0] text-[#14533C] border border-[#C6E0D1]">
            {fellowships.length} matched
          </span>
        </div>

        {fellowships.length === 0 ? (
          <div className="p-5 rounded-xl bg-[#FAF8F4] border border-[#E7E2D6] text-xs text-[#5A655F] space-y-1">
            <div className="font-semibold text-[#14221D]">Direct Faculty / Lab-Funded Route Recommended</div>
            <p>
              No centralized national summer internship umbrella is cataloged for {origin.name} → {country.name}. Most visiting researchers in {country.name} secure direct PI grant funding or university-level visiting researcher fellowships directly with faculty labs.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {fellowships.map(f => {
              const isCorridorExclusive = !f.originCountries.includes('ALL');
              return (
                <div
                  key={f.id}
                  className="p-4 rounded-xl bg-[#FAF8F4] border border-[#E4DFD3] hover:border-[#0F2922] transition-colors space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#0F2922]">{f.name}</span>
                        {isCorridorExclusive && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FDF6EA] text-[#9A5B13] border border-[#EBD2A7]">
                            <Sparkles className="w-3 h-3" /> Dedicated {origin.code} → {country.code} Corridor
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-[#14533C] mt-1">
                        {f.stipendText}
                      </div>
                    </div>
                    <a
                      href={f.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[#DED8CA] hover:border-[#0F2922] text-xs font-semibold text-[#14221D] shrink-0 transition-colors"
                    >
                      Official Portal <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-[#55605A] pt-1 border-t border-[#EAE5DA]">
                    <div><strong>Duration:</strong> {f.durationText}</div>
                    <div><strong>Application Window:</strong> {f.window}</div>
                  </div>
                  <p className="text-[11px] text-[#55605A] leading-relaxed">
                    <strong>Eligibility:</strong> {f.eligibility}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
