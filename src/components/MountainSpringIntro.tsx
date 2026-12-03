import {useEffect, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {ArrowRight, Droplets} from 'lucide-react';

interface MountainSpringIntroProps {
  onComplete: () => void;
}

const SCENES = [
  {
    id: 0,
    step: '01. Tog‘ bulog‘i',
    title: 'Chotqol cho‘qqilaridan tabiiy suv oqib kelmoqda',
    subtitle: '2 400 metr balandlikdagi musaffo muzlik va buloq suvi',
  },
  {
    id: 1,
    step: '02. Bizning jamoa',
    title: 'Mutaxassislarimiz suvni 19L idishlarga quymoqda',
    subtitle: '7 bosqichli ozon-UV filtratsiya va steril qadoqlash',
  },
  {
    id: 2,
    step: '03. Tezkor yetkazish',
    title: 'Jamoamiz 19L idishlarni uyingizga olib ketmoqda',
    subtitle: 'Toshkent bo‘ylab 45 daqiqada eshigingizgacha bepul',
  },
];

export function MountainSpringIntro({onComplete}: MountainSpringIntroProps) {
  const [sceneIdx, setSceneIdx] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      const t = window.setTimeout(onComplete, 900);
      return () => window.clearTimeout(t);
    }

    const t1 = window.setTimeout(() => setSceneIdx(1), 3300);
    const t2 = window.setTimeout(() => setSceneIdx(2), 6700);
    const tEnd = window.setTimeout(() => onComplete(), 10000);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(tEnd);
    };
  }, [onComplete]);

  const current = SCENES[sceneIdx];

  return (
    <motion.div
      initial={{opacity: 1}}
      exit={{opacity: 0, y: -24}}
      transition={{duration: 0.55, ease: [0.16, 1, 0.3, 1]}}
      className="fixed inset-0 z-50 flex flex-col justify-between bg-slate-950 text-white overflow-hidden"
    >
      {/* Top Bar */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-600/20 border border-sky-400/30 text-sky-300">
            <Droplets className="h-5 w-5" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-white">
            Musaffo Suv
          </span>
        </div>

        <button
          type="button"
          onClick={onComplete}
          className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20 cursor-pointer"
        >
          <span>Saytga o‘tish</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Central Animated Story Stage */}
      <div className="relative mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-6">
        <div className="relative w-full max-w-3xl overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-slate-900 via-sky-950/50 to-slate-950 p-4 sm:p-8 shadow-2xl">
          <div className="aspect-[16/9] w-full relative">
            <AnimatePresence mode="wait">
              {/* SCENE 1: MOUNTAIN SPRING STREAM */}
              {sceneIdx === 0 && (
                <motion.svg
                  key="scene-mountain"
                  viewBox="0 0 800 450"
                  className="h-full w-full"
                  initial={{opacity: 0, scale: 0.98}}
                  animate={{opacity: 1, scale: 1}}
                  exit={{opacity: 0}}
                  transition={{duration: 0.45}}
                >
                  <defs>
                    <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0c4a6e" />
                      <stop offset="100%" stopColor="#0f172a" />
                    </linearGradient>
                    <linearGradient id="waterFlow" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#bae6fd" />
                      <stop offset="50%" stopColor="#38bdf8" />
                      <stop offset="100%" stopColor="#0284c7" />
                    </linearGradient>
                  </defs>

                  <rect width="800" height="450" rx="16" fill="url(#skyGrad)" />

                  {/* Sun Glow */}
                  <motion.circle
                    cx="630"
                    cy="95"
                    r="44"
                    fill="#fde68a"
                    opacity="0.85"
                    animate={{scale: [1, 1.08, 1], opacity: [0.75, 0.95, 0.75]}}
                    transition={{duration: 2, repeat: Infinity}}
                  />

                  {/* Back Mountains */}
                  <polygon points="40,360 220,120 410,360" fill="#1e293b" />
                  <polygon points="280,360 470,95 680,360" fill="#334155" />
                  <polygon points="480,360 660,150 790,360" fill="#1e293b" />

                  {/* Snow Caps */}
                  <polygon points="220,120 175,180 210,172 230,185 265,180" fill="#e2e8f0" />
                  <polygon points="470,95 415,168 455,158 480,175 525,168" fill="#f8fafc" />

                  {/* Foreground Hill */}
                  <path d="M0,335 Q210,290 420,330 T800,325 L800,450 L0,450 Z" fill="#0f172a" />

                  {/* Flowing Mountain Stream */}
                  <motion.path
                    d="M465,165 C435,215 395,225 365,265 C330,310 250,340 160,440"
                    fill="none"
                    stroke="url(#waterFlow)"
                    strokeWidth="22"
                    strokeLinecap="round"
                    initial={{pathLength: 0}}
                    animate={{pathLength: 1}}
                    transition={{duration: 2.2, ease: 'easeOut'}}
                  />
                  <motion.path
                    d="M465,165 C435,215 395,225 365,265 C330,310 250,340 160,440"
                    fill="none"
                    stroke="#e0f2fe"
                    strokeWidth="6"
                    strokeDasharray="18 22"
                    strokeLinecap="round"
                    animate={{strokeDashoffset: [0, -80]}}
                    transition={{duration: 1.1, repeat: Infinity, ease: 'linear'}}
                  />

                  {/* Mist / Droplets */}
                  {[0, 1, 2, 3, 4].map((i) => (
                    <motion.circle
                      key={i}
                      cx={290 + i * 35}
                      cy={310 - i * 25}
                      r={4}
                      fill="#bae6fd"
                      animate={{y: [-4, 10, -4], opacity: [0.3, 1, 0.3]}}
                      transition={{duration: 1.1, delay: i * 0.15, repeat: Infinity}}
                    />
                  ))}
                </motion.svg>
              )}

              {/* SCENE 2: TEAM COLLECTING & FILLING 19L BOTTLE */}
              {sceneIdx === 1 && (
                <motion.svg
                  key="scene-team-fill"
                  viewBox="0 0 800 450"
                  className="h-full w-full"
                  initial={{opacity: 0}}
                  animate={{opacity: 1}}
                  exit={{opacity: 0}}
                  transition={{duration: 0.4}}
                >
                  <rect width="800" height="450" rx="16" fill="#0f172a" />

                  {/* Clean Lab/Station Floor & Counter */}
                  <rect x="0" y="345" width="800" height="105" fill="#1e293b" />
                  <rect x="250" y="315" width="300" height="30" rx="6" fill="#334155" />

                  {/* Overhead Mountain Spring Pipe & UV Filter */}
                  <path d="M40,95 L380,95 Q400,95 400,115 L400,165" fill="none" stroke="#38bdf8" strokeWidth="14" strokeLinecap="round" />
                  <motion.path
                    d="M40,95 L380,95 Q400,95 400,115 L400,165"
                    fill="none"
                    stroke="#e0f2fe"
                    strokeWidth="4"
                    strokeDasharray="14 14"
                    animate={{strokeDashoffset: [0, -56]}}
                    transition={{duration: 0.8, repeat: Infinity, ease: 'linear'}}
                  />

                  {/* UV Filter Unit */}
                  <rect x="170" y="72" width="120" height="46" rx="10" fill="#0284c7" stroke="#7dd3fc" strokeWidth="2" />
                  <text x="230" y="100" textAnchor="middle" fill="#ffffff" fontSize="14" fontWeight="700">
                    UV + OZON
                  </text>

                  {/* Team Member 1 (Left, checking quality) */}
                  <g transform="translate(125, 190)">
                    <circle cx="35" cy="24" r="18" fill="#fed7aa" />
                    <path d="M17,22 Q35,2 53,22 Z" fill="#0284c7" />
                    <rect x="14" y="46" width="42" height="72" rx="12" fill="#0ea5e9" />
                    <rect x="20" y="118" width="12" height="38" rx="4" fill="#334155" />
                    <rect x="38" y="118" width="12" height="38" rx="4" fill="#334155" />
                    {/* Arm holding tablet/valve */}
                    <path d="M54,62 L92,50" stroke="#fed7aa" strokeWidth="9" strokeLinecap="round" />
                  </g>

                  {/* Team Member 2 (Right, preparing cap) */}
                  <g transform="translate(595, 190)">
                    <circle cx="35" cy="24" r="18" fill="#fed7aa" />
                    <path d="M17,22 Q35,2 53,22 Z" fill="#0284c7" />
                    <rect x="14" y="46" width="42" height="72" rx="12" fill="#0284c7" />
                    <rect x="20" y="118" width="12" height="38" rx="4" fill="#334155" />
                    <rect x="38" y="118" width="12" height="38" rx="4" fill="#334155" />
                    <path d="M16,62 L-24,48" stroke="#fed7aa" strokeWidth="9" strokeLinecap="round" />
                  </g>

                  {/* Central 19L Polycarbonate Bottle */}
                  <defs>
                    <clipPath id="bottle19Clip">
                      <path d="M376,178 L424,178 L424,195 L458,225 L458,310 Q458,320 448,320 L352,320 Q342,320 342,310 L342,225 L376,195 Z" />
                    </clipPath>
                  </defs>

                  {/* Water Stream pouring into bottle */}
                  <motion.rect
                    x="394"
                    y="155"
                    width="12"
                    height="160"
                    rx="6"
                    fill="#38bdf8"
                    initial={{scaleY: 0, originY: 0}}
                    animate={{scaleY: 1}}
                    transition={{duration: 0.35}}
                  />

                  {/* Rising water inside 19L bottle */}
                  <g clipPath="url(#bottle19Clip)">
                    <rect x="335" y="175" width="130" height="150" fill="#1e293b" opacity="0.4" />
                    <motion.rect
                      x="335"
                      y="185"
                      width="130"
                      height="140"
                      fill="#0ea5e9"
                      initial={{y: 320}}
                      animate={{y: 192}}
                      transition={{duration: 2.6, ease: [0.16, 1, 0.3, 1]}}
                    />
                  </g>

                  {/* Bottle Glass Outline */}
                  <path
                    d="M376,178 L424,178 L424,195 L458,225 L458,310 Q458,320 448,320 L352,320 Q342,320 342,310 L342,225 L376,195 Z"
                    fill="none"
                    stroke="#bae6fd"
                    strokeWidth="4"
                  />
                  <text x="400" y="275" textAnchor="middle" fill="#ffffff" fontSize="22" fontWeight="700">
                    19L
                  </text>
                </motion.svg>
              )}

              {/* SCENE 3: TEAM LOADING & DELIVERY VAN */}
              {sceneIdx === 2 && (
                <motion.svg
                  key="scene-delivery"
                  viewBox="0 0 800 450"
                  className="h-full w-full"
                  initial={{opacity: 0}}
                  animate={{opacity: 1}}
                  exit={{opacity: 0}}
                  transition={{duration: 0.4}}
                >
                  <rect width="800" height="450" rx="16" fill="#0f172a" />
                  {/* Road */}
                  <rect x="0" y="335" width="800" height="115" fill="#1e293b" />
                  <line x1="0" y1="392" x2="800" y2="392" stroke="#475569" strokeWidth="4" strokeDasharray="28 22" />

                  {/* Animated Delivery Van with 19L Bottles inside */}
                  <motion.g
                    initial={{x: -140}}
                    animate={{x: 240}}
                    transition={{duration: 2.8, ease: [0.16, 1, 0.3, 1]}}
                  >
                    {/* Van Cargo Body */}
                    <rect x="130" y="175" width="245" height="145" rx="14" fill="#f8fafc" />
                    {/* Open Window showing 19L bottles */}
                    <rect x="150" y="195" width="120" height="65" rx="8" fill="#e0f2fe" />
                    {[0, 1, 2].map((b) => (
                      <g key={b} transform={`translate(${162 + b * 36}, 205)`}>
                        <rect x="4" y="0" width="14" height="6" rx="2" fill="#0284c7" />
                        <rect x="0" y="6" width="22" height="42" rx="5" fill="#38bdf8" />
                      </g>
                    ))}
                    <text x="278" y="295" fill="#0369a1" fontSize="15" fontWeight="700">
                      MUSAFFO SUV
                    </text>

                    {/* Van Cab */}
                    <path d="M375,205 L445,205 L478,255 L478,320 L375,320 Z" fill="#0284c7" />
                    <polygon points="390,218 436,218 460,256 390,256" fill="#bae6fd" />

                    {/* Wheels */}
                    <circle cx="205" cy="325" r="28" fill="#0f172a" stroke="#94a3b8" strokeWidth="6" />
                    <circle cx="420" cy="325" r="28" fill="#0f172a" stroke="#94a3b8" strokeWidth="6" />
                  </motion.g>
                </motion.svg>
              )}
            </AnimatePresence>
          </div>

          {/* Caption Area */}
          <div className="mt-6 flex flex-col items-center text-center">
            <span className="font-mono text-xs font-semibold tracking-wide text-sky-300">
              {current.step}
            </span>
            <h2 className="mt-1.5 font-display text-xl font-bold text-white sm:text-2xl [text-wrap:balance]">
              {current.title}
            </h2>
            <p className="mt-1 text-sm text-slate-300">{current.subtitle}</p>
          </div>
        </div>
      </div>

      {/* Bottom 3-step Progress */}
      <div className="mx-auto flex w-full max-w-md items-center gap-2.5 px-6 pb-8">
        {SCENES.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            aria-label={s.step}
            onClick={() => setSceneIdx(idx)}
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15 cursor-pointer"
          >
            <motion.div
              className="h-full bg-sky-400"
              initial={{width: idx < sceneIdx ? '100%' : '0%'}}
              animate={{
                width: idx < sceneIdx ? '100%' : idx === sceneIdx ? '100%' : '0%',
              }}
              transition={{duration: idx === sceneIdx ? 3.35 : 0.2, ease: 'linear'}}
            />
          </button>
        ))}
      </div>
    </motion.div>
  );
}
