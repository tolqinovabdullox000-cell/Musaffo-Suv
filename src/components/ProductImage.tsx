import {useState} from 'react';
import {Droplets, Plus} from 'lucide-react';

interface ProductImageProps {
  src?: string;
  alt: string;
  title: string;
  visualVariant?: string;
  className?: string;
}

const MUSAFFO_IMG = {
  bottle19l: '/src/assets/images/musaffo_bottle_19l_1796297294085.jpg',
  mineral19l: '/src/assets/images/musaffo_mineral_19l_1796297295407.jpg',
  pack5l: '/src/assets/images/musaffo_pack_5l_1796297295314.jpg',
  coolerPro: '/src/assets/images/musaffo_cooler_pro_1796297297165.jpg',
  pumpKit: '/src/assets/images/musaffo_pump_kit_1796297297903.jpg',
};

function DualStudioComposition({
  leftSrc,
  rightSrc,
  alt,
  className,
}: {
  leftSrc: string;
  rightSrc: string;
  alt: string;
  className: string;
}) {
  return (
    <div
      className={`relative grid grid-cols-2 gap-0.5 bg-slate-200 dark:bg-[#0b2747] overflow-hidden ${className}`}
    >
      <img
        src={leftSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover"
      />
      <img
        src={rightSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover"
      />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-sky-700 shadow-md dark:border-sky-400/30 dark:bg-[#06182c] dark:text-sky-300">
          <Plus className="h-4 w-4 stroke-[2.5]" />
        </div>
      </div>
    </div>
  );
}

export function ProductImage({
  src,
  alt,
  title,
  visualVariant,
  className = '',
}: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  if (visualVariant === 'combo-19l-5l') {
    return (
      <DualStudioComposition
        leftSrc={MUSAFFO_IMG.bottle19l}
        rightSrc={MUSAFFO_IMG.pack5l}
        alt={alt}
        className={className}
      />
    );
  }

  if (visualVariant === 'combo-19l-pump') {
    return (
      <DualStudioComposition
        leftSrc={MUSAFFO_IMG.bottle19l}
        rightSrc={MUSAFFO_IMG.pumpKit}
        alt={alt}
        className={className}
      />
    );
  }

  if (visualVariant === 'combo-3plus1') {
    return (
      <DualStudioComposition
        leftSrc={MUSAFFO_IMG.mineral19l}
        rightSrc={MUSAFFO_IMG.pack5l}
        alt={alt}
        className={className}
      />
    );
  }

  if (visualVariant === 'combo-office') {
    return (
      <DualStudioComposition
        leftSrc={MUSAFFO_IMG.coolerPro}
        rightSrc={MUSAFFO_IMG.bottle19l}
        alt={alt}
        className={className}
      />
    );
  }

  if (visualVariant === 'bottle-soft-19l') {
    return (
      <div className={`relative h-full w-full overflow-hidden bg-[#06182c] ${className}`}>
        <img
          src={MUSAFFO_IMG.bottle19l}
          alt={alt}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover brightness-95 contrast-105"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#041324]/90 via-[#041324]/40 to-transparent px-4 py-3">
          <p className="font-mono text-[11px] font-semibold tracking-wide text-sky-200">
            MUSAFFO SUV · SOFT pH 7.4
          </p>
        </div>
      </div>
    );
  }

  if (visualVariant === 'pack-10l') {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-sky-50 to-slate-200 dark:from-[#041324] dark:via-[#0a2340] dark:to-[#06182c] p-6 ${className}`}
      >
        <svg viewBox="0 0 240 160" className="h-36 w-full max-w-[220px]">
          {[0, 1].map((idx) => (
            <g key={idx} transform={`translate(${42 + idx * 82}, 16)`}>
              <rect x="22" y="0" width="24" height="10" rx="3" fill="#0369a1" />
              <path
                d="M12,14 L56,14 L64,34 L64,116 Q64,124 56,124 L12,124 Q4,124 4,116 L4,34 Z"
                fill="#0c2845"
                fillOpacity="0.18"
                stroke="#38bdf8"
                strokeWidth="2.2"
              />
              <rect x="10" y="52" width="48" height="38" rx="4" fill="#082442" />
              <text x="34" y="67" textAnchor="middle" fill="#e0f2fe" fontSize="6.5" fontWeight="700">
                MUSAFFO SUV
              </text>
              <text x="34" y="81" textAnchor="middle" fill="#7dd3fc" fontSize="11" fontWeight="700">
                10L
              </text>
            </g>
          ))}
        </svg>
      </div>
    );
  }

  if (visualVariant === 'pack-sport') {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-sky-50 to-slate-200 dark:from-[#041324] dark:via-[#0a2340] dark:to-[#06182c] p-6 ${className}`}
      >
        <svg viewBox="0 0 260 160" className="h-36 w-full max-w-[240px]">
          {[0, 1, 2].map((idx) => (
            <g key={idx} transform={`translate(${24 + idx * 38}, 42)`}>
              <rect x="8" y="0" width="12" height="7" rx="2" fill="#0369a1" />
              <rect
                x="2"
                y="7"
                width="24"
                height="86"
                rx="7"
                fill="#0ea5e9"
                fillOpacity="0.18"
                stroke="#38bdf8"
                strokeWidth="2"
              />
              <rect x="3" y="34" width="22" height="30" rx="2" fill="#082442" />
              <text x="14" y="46" textAnchor="middle" fill="#e0f2fe" fontSize="4.8" fontWeight="700">
                MUSAFFO
              </text>
              <text x="14" y="57" textAnchor="middle" fill="#7dd3fc" fontSize="7.5" fontWeight="700">
                0.5L
              </text>
            </g>
          ))}
          {[0, 1].map((idx) => (
            <g key={idx} transform={`translate(${154 + idx * 46}, 20)`}>
              <rect x="10" y="0" width="14" height="8" rx="2" fill="#0369a1" />
              <rect
                x="2"
                y="8"
                width="30"
                height="108"
                rx="8"
                fill="#0ea5e9"
                fillOpacity="0.18"
                stroke="#38bdf8"
                strokeWidth="2"
              />
              <rect x="4" y="44" width="26" height="34" rx="2" fill="#082442" />
              <text x="17" y="57" textAnchor="middle" fill="#e0f2fe" fontSize="5.2" fontWeight="700">
                MUSAFFO
              </text>
              <text x="17" y="70" textAnchor="middle" fill="#7dd3fc" fontSize="8.5" fontWeight="700">
                1.5L
              </text>
            </g>
          ))}
        </svg>
      </div>
    );
  }

  if (visualVariant === 'mech-pump') {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-sky-50 to-slate-200 dark:from-[#041324] dark:via-[#0a2340] dark:to-[#06182c] p-6 ${className}`}
      >
        <svg viewBox="0 0 220 160" className="h-36 w-full max-w-[200px]">
          <path
            d="M72,72 L148,72 L156,90 L156,144 L64,144 L64,90 Z"
            fill="#0ea5e9"
            fillOpacity="0.16"
            stroke="#38bdf8"
            strokeWidth="2"
          />
          <rect x="74" y="96" width="72" height="30" rx="4" fill="#082442" />
          <text x="110" y="110" textAnchor="middle" fill="#ffffff" fontSize="7.5" fontWeight="700">
            MUSAFFO SUV
          </text>
          <text x="110" y="121" textAnchor="middle" fill="#7dd3fc" fontSize="6.5" fontWeight="600">
            MEXANIK POMPA
          </text>
          {/* Pump body */}
          <rect x="92" y="34" width="36" height="38" rx="6" fill="#0369a1" />
          <rect x="86" y="20" width="48" height="16" rx="6" fill="#0284c7" />
          {/* Spout */}
          <path d="M128,48 L156,48 Q164,48 164,58 L164,66" fill="none" stroke="#e0f2fe" strokeWidth="5" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  if (!src || failed) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-sky-50/70 to-slate-100 dark:from-[#041324] dark:via-[#0a2340] dark:to-[#06182c] text-slate-500 dark:text-sky-300/70 overflow-hidden ${className}`}
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-200 bg-white text-sky-600 shadow-xs dark:border-[#1a436e] dark:bg-[#081e36] dark:text-sky-300">
          <Droplets className="h-8 w-8 stroke-[1.6]" />
        </div>
        <span className="mt-3 px-4 text-center text-xs font-medium text-slate-500 dark:text-sky-200/80 line-clamp-1">
          {title}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
