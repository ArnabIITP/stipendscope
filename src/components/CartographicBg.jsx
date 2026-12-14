import React from 'react';

const CartographicBg = React.memo(function CartographicBg() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
    >
      <svg
        className="w-full h-full opacity-[0.42]"
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
      >
        {/* Architectural Great-Circle Arcs */}
        <path
          d="M-120 740 C 260 410, 680 180, 1560 110"
          stroke="#14533C"
          strokeOpacity="0.14"
          strokeWidth="1.25"
          strokeDasharray="6 6"
        />
        <path
          d="M-80 210 C 380 420, 880 540, 1520 340"
          stroke="#B4532A"
          strokeOpacity="0.13"
          strokeWidth="1.2"
          strokeDasharray="4 7"
        />
        {/* Large Compass Meridian Circles */}
        <circle cx="1280" cy="140" r="290" stroke="#14221D" strokeOpacity="0.055" strokeWidth="1" />
        <circle cx="1280" cy="140" r="200" stroke="#14221D" strokeOpacity="0.045" strokeWidth="1" strokeDasharray="3 5" />
        <circle cx="140" cy="780" r="260" stroke="#14221D" strokeOpacity="0.05" strokeWidth="1" />
        {/* Coordinate Crosshairs */}
        <g stroke="#14221D" strokeOpacity="0.14" strokeWidth="1">
          <path d="M220 156V172M212 164H228" />
          <path d="M1190 612V628M1182 620H1198" />
          <path d="M740 88V104M732 96H748" />
        </g>
        {/* Subtle Route Waypoint Dots */}
        <circle cx="290" cy="438" r="3.5" fill="#14533C" fillOpacity="0.22" />
        <circle cx="1024" cy="212" r="4" fill="#B4532A" fillOpacity="0.28" />
        <circle cx="1024" cy="212" r="9" stroke="#B4532A" strokeOpacity="0.15" strokeWidth="1" />
      </svg>
    </div>
  );
});

export default CartographicBg;
