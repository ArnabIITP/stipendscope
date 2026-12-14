import React from 'react';

export default function Logo({ size = 36 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 shadow-sm rounded-[10px]"
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="16" fill="#0F2922" />
      {/* Subtle meridian rings */}
      <circle cx="32" cy="32" r="20" stroke="#E8E1D3" strokeOpacity="0.28" strokeWidth="1.5" />
      <ellipse cx="32" cy="32" rx="10" ry="20" stroke="#E8E1D3" strokeOpacity="0.28" strokeWidth="1.4" />
      <path d="M12 32H52" stroke="#E8E1D3" strokeOpacity="0.22" strokeWidth="1.25" />
      {/* Corner drafting ticks */}
      <path d="M32 7V11M32 53V57M7 32H11M53 32H57" stroke="#E8E1D3" strokeOpacity="0.35" strokeWidth="1.4" strokeLinecap="round" />
      {/* Sweeping corridor flight arc (Origin -> Destination) */}
      <path
        d="M16 40C22.5 25.5 35.5 18.5 48 22"
        stroke="#E07A47"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      {/* Origin node */}
      <circle cx="16" cy="40" r="3.4" fill="#F4F1EA" />
      {/* Destination beacon */}
      <circle cx="48" cy="22" r="3.8" fill="#E07A47" />
      <circle cx="48" cy="22" r="7" stroke="#E07A47" strokeOpacity="0.45" strokeWidth="1.4" />
    </svg>
  );
}
