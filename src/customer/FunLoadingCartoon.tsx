import React from 'react';

export interface FunLoadingScene {
  id: string;
  headlineBn: string;
  sublineBn: string;
}

export const FUN_LOADING_SCENES: readonly FunLoadingScene[] = [
  {
    id: 'money-runner',
    headlineBn: 'আপনার টাকা নিয়ে পালিয়ে যাচ্ছি! পারলে আমাকে ধরুন!',
    sublineBn: 'মজা করলাম! আপনার টাকা নিরাপদেই কাউন্টারে যাচ্ছে।',
  },
  {
    id: 'coin-rocket',
    headlineBn: 'আপনার টাকা রকেটে চড়ে উড়ে যাচ্ছে, একটু ধরুন!',
    sublineBn: 'সুপারফাস্ট স্পিডে কাউন্টারে পৌঁছে যাচ্ছে।',
  },
  {
    id: 'note-counter',
    headlineBn: 'এক, দুই, তিন... ধুর! আবার গোনা লাগবে মনে হচ্ছে!',
    sublineBn: 'ভুল যেন না হয়, তাই মন দিয়ে হিসাব মেলাচ্ছি।',
  },
  {
    id: 'scooter-express',
    headlineBn: 'সুপারফাস্ট স্কুটারে আপনার লেনদেন রওনা দিয়েছে!',
    sublineBn: 'রাস্তায় কোনো জ্যাম নেই, একদম শর্টকাটে আসছে।',
  },
  {
    id: 'cha-break',
    headlineBn: 'একটু চা-বিস্কুট খান, ততক্ষণে কাজটা সেরে ফেলছি!',
    sublineBn: 'বেশি দেরি হবে না, অ্যাডমিন এখনই কনফার্ম করবেন।',
  },
] as const;

/** Scene 1: Mischievous mascot sprinting away with a plump golden ৳ money bag */
const MoneyRunnerSvg: React.FC = () => (
  <svg
    viewBox="0 0 260 170"
    className="w-full h-full overflow-visible"
    role="img"
    aria-label="টাকার বস্তা নিয়ে দৌড়ানো কার্টুন"
  >
    {/* Ground shadow track */}
    <ellipse cx="132" cy="146" rx="68" ry="8" fill="#022c22" fillOpacity="0.32" />

    {/* Speed lines zooming behind */}
    <line x1="68" y1="54" x2="28" y2="54" stroke="#a7f3d0" strokeWidth="3.5" strokeLinecap="round" className="animate-cartoon-speed" />
    <line x1="76" y1="84" x2="18" y2="84" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" className="animate-cartoon-speed" style={{ animationDelay: '0.2s' }} />
    <line x1="66" y1="112" x2="34" y2="112" stroke="#a7f3d0" strokeWidth="3" strokeLinecap="round" className="animate-cartoon-speed" style={{ animationDelay: '0.4s' }} />

    {/* Dust puffs */}
    <circle cx="88" cy="138" r="7" fill="#ecfdf5" fillOpacity="0.7" className="animate-cartoon-dust" />
    <circle cx="74" cy="141" r="5" fill="#d1fae5" fillOpacity="0.65" className="animate-cartoon-dust" style={{ animationDelay: '0.28s' }} />
    <circle cx="96" cy="134" r="6" fill="#fef3c7" fillOpacity="0.6" className="animate-cartoon-dust" style={{ animationDelay: '0.5s' }} />

    {/* Floating trailing coins */}
    <g className="animate-cartoon-coin" style={{ animationDelay: '0.1s' }}>
      <circle cx="62" cy="40" r="11" fill="#fbbf24" stroke="#92400e" strokeWidth="2.5" />
      <text x="62" y="45" textAnchor="middle" fontSize="13" fontWeight="800" fill="#78350f">৳</text>
    </g>
    <g className="animate-cartoon-coin" style={{ animationDelay: '0.7s' }}>
      <circle cx="38" cy="68" r="8.5" fill="#fcd34d" stroke="#92400e" strokeWidth="2" />
      <text x="38" y="72.5" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#78350f">৳</text>
    </g>

    {/* Runner group */}
    <g className="animate-cartoon-run">
      {/* Back leg */}
      <g className="animate-cartoon-leg-b">
        <path d="M128 106 L116 132 L106 132" fill="none" stroke="#064e3b" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
        <ellipse cx="105" cy="134" rx="10" ry="5.5" fill="#f59e0b" stroke="#022c22" strokeWidth="2" />
      </g>

      {/* Big plump golden money bag over shoulder */}
      <g transform="translate(86, 36) rotate(-14)">
        <path
          d="M28 14 C14 14, 4 30, 6 50 C8 66, 20 74, 38 74 C56 74, 68 64, 66 46 C64 28, 52 14, 38 14 Z"
          fill="#fbbf24"
          stroke="#92400e"
          strokeWidth="3"
        />
        <path d="M26 16 L20 4 L46 4 L40 16 Z" fill="#f59e0b" stroke="#92400e" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M22 18 Q33 23 44 18" fill="none" stroke="#b91c1c" strokeWidth="4" strokeLinecap="round" />
        <text x="36" y="54" textAnchor="middle" fontSize="28" fontWeight="900" fill="#78350f">৳</text>
        <path d="M16 32 Q15 44 20 52" fill="none" stroke="#fef3c7" strokeWidth="3.5" strokeLinecap="round" opacity="0.7" />
      </g>

      {/* Front leg */}
      <g className="animate-cartoon-leg-a">
        <path d="M138 106 L154 130 L166 130" fill="none" stroke="#047857" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
        <ellipse cx="168" cy="132" rx="10.5" ry="5.5" fill="#fbbf24" stroke="#022c22" strokeWidth="2" />
      </g>

      {/* Body torso */}
      <rect x="116" y="68" width="42" height="44" rx="20" fill="#10b981" stroke="#022c22" strokeWidth="3" />
      {/* Shirt stripe */}
      <rect x="122" y="88" width="30" height="8" rx="4" fill="#d1fae5" opacity="0.85" />

      {/* Back arm holding bag */}
      <path d="M124 78 Q112 62 118 54" fill="none" stroke="#fde68a" strokeWidth="9" strokeLinecap="round" />
      <circle cx="118" cy="54" r="6" fill="#fde68a" stroke="#022c22" strokeWidth="2" />

      {/* Front pumping arm */}
      <path d="M152 80 Q170 76 176 62" fill="none" stroke="#fde68a" strokeWidth="9" strokeLinecap="round" />
      <circle cx="177" cy="61" r="6" fill="#fde68a" stroke="#022c22" strokeWidth="2" />

      {/* Head */}
      <circle cx="150" cy="46" r="24" fill="#fde68a" stroke="#022c22" strokeWidth="3" />
      {/* Cheeky bandit mask across eyes for pure comic vibe */}
      <rect x="132" y="34" width="38" height="14" rx="7" fill="#064e3b" />
      {/* Mischievous eyes looking slightly back */}
      <circle cx="144" cy="41" r="4.2" fill="#ffffff" />
      <circle cx="160" cy="41" r="4.2" fill="#ffffff" />
      <circle cx="142.8" cy="41" r="2" fill="#022c22" />
      <circle cx="158.8" cy="41" r="2" fill="#022c22" />
      {/* Little playful wink grin */}
      <path d="M144 54 Q154 62 164 52" fill="none" stroke="#78350f" strokeWidth="3" strokeLinecap="round" />
      {/* Rosy cheek */}
      <circle cx="139" cy="54" r="3.5" fill="#fb7185" fillOpacity="0.5" />
      {/* Cap */}
      <path d="M126 36 C128 16, 172 16, 174 36 Z" fill="#059669" stroke="#022c22" strokeWidth="3" />
      <path d="M122 36 L142 36" stroke="#022c22" strokeWidth="5" strokeLinecap="round" />
    </g>

    {/* Little sparkle ahead */}
    <path d="M214 40 L217 48 L225 51 L217 54 L214 62 L211 54 L203 51 L211 48 Z" fill="#fde68a" className="animate-cartoon-coin" style={{ animationDelay: '0.4s' }} />
  </svg>
);

/** Scene 2: Chubby emerald & gold coin rocket blasting upwards */
const CoinRocketSvg: React.FC = () => (
  <svg
    viewBox="0 0 260 170"
    className="w-full h-full overflow-visible"
    role="img"
    aria-label="রকেটে চড়ে টাকা যাচ্ছে কার্টুন"
  >
    {/* Twinkling stars */}
    <circle cx="48" cy="44" r="3.5" fill="#fde68a" className="animate-cartoon-coin" />
    <circle cx="212" cy="36" r="4" fill="#a7f3d0" className="animate-cartoon-coin" style={{ animationDelay: '0.5s' }} />
    <circle cx="198" cy="96" r="3" fill="#fde68a" className="animate-cartoon-coin" style={{ animationDelay: '0.9s' }} />
    <circle cx="64" cy="108" r="2.8" fill="#ffffff" className="animate-cartoon-coin" style={{ animationDelay: '0.3s' }} />

    {/* Rocket drifting clouds */}
    <g className="animate-cartoon-dust" style={{ animationDuration: '1.3s' }}>
      <circle cx="96" cy="144" r="10" fill="#ecfdf5" fillOpacity="0.6" />
      <circle cx="110" cy="148" r="12" fill="#d1fae5" fillOpacity="0.55" />
    </g>
    <g className="animate-cartoon-dust" style={{ animationDuration: '1.5s', animationDelay: '0.4s' }}>
      <circle cx="152" cy="146" r="11" fill="#ecfdf5" fillOpacity="0.6" />
      <circle cx="166" cy="142" r="9" fill="#d1fae5" fillOpacity="0.5" />
    </g>

    {/* Rocket assembly tilted up-right */}
    <g transform="translate(130, 82) rotate(22)">
      <g className="animate-cartoon-rocket">
        {/* Flame exhaust */}
        <g className="animate-cartoon-flame">
          <path d="M-16 42 Q0 82 16 42 Z" fill="#f97316" />
          <path d="M-10 42 Q0 68 10 42 Z" fill="#fde047" />
        </g>

        {/* Side fins */}
        <path d="M-24 22 L-42 42 L-22 38 Z" fill="#fbbf24" stroke="#022c22" strokeWidth="2.8" strokeLinejoin="round" />
        <path d="M24 22 L42 42 L22 38 Z" fill="#fbbf24" stroke="#022c22" strokeWidth="2.8" strokeLinejoin="round" />

        {/* Rocket body */}
        <path
          d="M0 -60 C24 -36, 28 -4, 26 38 L-26 38 C-28 -4, -24 -36, 0 -60 Z"
          fill="#ffffff"
          stroke="#022c22"
          strokeWidth="3"
        />
        {/* Emerald nose cone */}
        <path
          d="M0 -60 C13 -46, 20 -32, 23 -20 L-23 -20 C-20 -32, -13 -46, 0 -60 Z"
          fill="#059669"
          stroke="#022c22"
          strokeWidth="3"
        />
        {/* Bottom belt */}
        <rect x="-26" y="26" width="52" height="12" rx="4" fill="#10b981" stroke="#022c22" strokeWidth="2.8" />

        {/* Golden ৳ window */}
        <circle cx="0" cy="4" r="15" fill="#fbbf24" stroke="#022c22" strokeWidth="3" />
        <text x="0" y="10" textAnchor="middle" fontSize="18" fontWeight="900" fill="#78350f">৳</text>
      </g>
    </g>

    {/* Orbiting mini coin */}
    <g className="animate-cartoon-coin" style={{ animationDelay: '0.25s' }}>
      <circle cx="72" cy="60" r="10" fill="#fcd34d" stroke="#92400e" strokeWidth="2" />
      <text x="72" y="64.5" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#78350f">৳</text>
    </g>
  </svg>
);

/** Scene 3: Cute cartoon buddy frantically counting flying banknotes */
const NoteCounterSvg: React.FC = () => (
  <svg
    viewBox="0 0 260 170"
    className="w-full h-full overflow-visible"
    role="img"
    aria-label="টাকা গুনছে কার্টুন"
  >
    {/* Ground shadow */}
    <ellipse cx="130" cy="148" rx="64" ry="8" fill="#022c22" fillOpacity="0.3" />

    {/* Flying banknotes left & right */}
    <g className="animate-cartoon-bill-l" style={{ animationDelay: '0.1s' }}>
      <rect x="86" y="66" width="32" height="18" rx="3" fill="#6ee7b7" stroke="#064e3b" strokeWidth="2" />
      <text x="102" y="79" textAnchor="middle" fontSize="11" fontWeight="800" fill="#064e3b">৳</text>
    </g>
    <g className="animate-cartoon-bill-r" style={{ animationDelay: '0.45s' }}>
      <rect x="142" y="62" width="32" height="18" rx="3" fill="#fde68a" stroke="#92400e" strokeWidth="2" />
      <text x="158" y="75" textAnchor="middle" fontSize="11" fontWeight="800" fill="#78350f">৳</text>
    </g>
    <g className="animate-cartoon-bill-r" style={{ animationDelay: '1.0s' }}>
      <rect x="136" y="70" width="28" height="16" rx="3" fill="#a7f3d0" stroke="#064e3b" strokeWidth="2" />
      <text x="150" y="81.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#064e3b">৳</text>
    </g>

    {/* Character torso */}
    <g className="animate-cartoon-tilt">
      <rect x="98" y="84" width="64" height="52" rx="22" fill="#10b981" stroke="#022c22" strokeWidth="3" />
      {/* Little tie */}
      <path d="M130 88 L124 106 L130 116 L136 106 Z" fill="#fbbf24" stroke="#022c22" strokeWidth="2" />

      {/* Head */}
      <circle cx="130" cy="56" r="28" fill="#fde68a" stroke="#022c22" strokeWidth="3" />
      {/* Hair tuft */}
      <path d="M104 48 C108 24, 152 24, 156 48 Q144 38 130 42 Q116 38 104 48 Z" fill="#064e3b" stroke="#022c22" strokeWidth="2" />

      {/* Cute round glasses */}
      <circle cx="118" cy="58" r="9.5" fill="#ffffff" stroke="#022c22" strokeWidth="2.8" />
      <circle cx="142" cy="58" r="9.5" fill="#ffffff" stroke="#022c22" strokeWidth="2.8" />
      <line x1="127.5" y1="58" x2="132.5" y2="58" stroke="#022c22" strokeWidth="2.8" />
      {/* Wide focused pupils */}
      <circle cx="119" cy="59" r="3.4" fill="#022c22" />
      <circle cx="143" cy="59" r="3.4" fill="#022c22" />

      {/* Funny concentrated mouth */}
      <ellipse cx="130" cy="73" rx="6" ry="4" fill="#b91c1c" stroke="#022c22" strokeWidth="2" />

      {/* Sweat droplet */}
      <path
        d="M162 42 Q168 52 162 56 Q156 52 162 42 Z"
        fill="#7dd3fc"
        stroke="#0284c7"
        strokeWidth="1.5"
        className="animate-cartoon-sweat"
      />
    </g>

    {/* Desk stack of banknotes */}
    <rect x="86" y="122" width="88" height="22" rx="6" fill="#059669" stroke="#022c22" strokeWidth="3" />
    <line x1="90" y1="130" x2="170" y2="130" stroke="#a7f3d0" strokeWidth="2.5" />
    <line x1="90" y1="136" x2="170" y2="136" stroke="#a7f3d0" strokeWidth="2.5" />
    <rect x="116" y="120" width="28" height="26" rx="3" fill="#fbbf24" stroke="#022c22" strokeWidth="2.5" />
    <text x="130" y="138" textAnchor="middle" fontSize="14" fontWeight="900" fill="#78350f">৳</text>
  </svg>
);

/** Scene 4: Speedy emerald scooter courier delivering cash */
const ScooterExpressSvg: React.FC = () => (
  <svg
    viewBox="0 0 260 170"
    className="w-full h-full overflow-visible"
    role="img"
    aria-label="স্কুটারে লেনদেন ডেলিভারি কার্টুন"
  >
    {/* Moving road line */}
    <line x1="28" y1="142" x2="232" y2="142" stroke="#022c22" strokeOpacity="0.35" strokeWidth="4" strokeLinecap="round" strokeDasharray="16 12" />

    {/* Speed streaks */}
    <line x1="64" y1="74" x2="24" y2="74" stroke="#a7f3d0" strokeWidth="3.5" strokeLinecap="round" className="animate-cartoon-speed" />
    <line x1="72" y1="98" x2="20" y2="98" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" className="animate-cartoon-speed" style={{ animationDelay: '0.25s' }} />

    {/* Exhaust puffs */}
    <circle cx="74" cy="128" r="7" fill="#ecfdf5" fillOpacity="0.7" className="animate-cartoon-dust" />
    <circle cx="60" cy="126" r="5" fill="#d1fae5" fillOpacity="0.6" className="animate-cartoon-dust" style={{ animationDelay: '0.3s' }} />

    <g className="animate-cartoon-scooter">
      {/* Golden delivery box on rear rack */}
      <rect x="78" y="64" width="38" height="32" rx="7" fill="#fbbf24" stroke="#022c22" strokeWidth="3" />
      <text x="97" y="86" textAnchor="middle" fontSize="19" fontWeight="900" fill="#78350f">৳</text>

      {/* Happy rider */}
      <rect x="122" y="62" width="28" height="36" rx="12" fill="#34d399" stroke="#022c22" strokeWidth="2.8" />
      {/* Helmet + face */}
      <circle cx="140" cy="44" r="19" fill="#fde68a" stroke="#022c22" strokeWidth="2.8" />
      <path d="M121 44 C121 20, 159 20, 159 44 Z" fill="#059669" stroke="#022c22" strokeWidth="2.8" />
      <path d="M150 42 L162 42" stroke="#022c22" strokeWidth="4" strokeLinecap="round" />
      <circle cx="149" cy="47" r="2.6" fill="#022c22" />
      <path d="M144 54 Q150 58 155 53" fill="none" stroke="#78350f" strokeWidth="2.4" strokeLinecap="round" />

      {/* Rider arm reaching handlebar */}
      <path d="M144 72 L166 72" stroke="#fde68a" strokeWidth="7" strokeLinecap="round" />

      {/* Scooter body */}
      <path
        d="M84 114 L158 114 L172 72 L182 72 L186 114 L196 120 L84 120 Z"
        fill="#10b981"
        stroke="#022c22"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Headlight glow */}
      <circle cx="182" cy="84" r="6" fill="#fde047" stroke="#022c22" strokeWidth="2" />
      <path d="M188 80 L216 74 L216 94 L188 88 Z" fill="#fef08a" fillOpacity="0.3" />
    </g>

    {/* Spinning wheels */}
    <g transform="translate(104, 126)">
      <g className="animate-cartoon-wheel">
        <circle cx="0" cy="0" r="16" fill="#1e293b" stroke="#022c22" strokeWidth="2.5" />
        <circle cx="0" cy="0" r="7" fill="#e2e8f0" />
        <line x1="-6" y1="0" x2="6" y2="0" stroke="#475569" strokeWidth="2" />
        <line x1="0" y1="-6" x2="0" y2="6" stroke="#475569" strokeWidth="2" />
      </g>
    </g>
    <g transform="translate(178, 126)">
      <g className="animate-cartoon-wheel">
        <circle cx="0" cy="0" r="16" fill="#1e293b" stroke="#022c22" strokeWidth="2.5" />
        <circle cx="0" cy="0" r="7" fill="#e2e8f0" />
        <line x1="-6" y1="0" x2="6" y2="0" stroke="#475569" strokeWidth="2" />
        <line x1="0" y1="-6" x2="0" y2="6" stroke="#475569" strokeWidth="2" />
      </g>
    </g>
  </svg>
);

/** Scene 5: Relaxed mascot sipping steaming cha while coins orbit */
const ChaBreakSvg: React.FC = () => (
  <svg
    viewBox="0 0 260 170"
    className="w-full h-full overflow-visible"
    role="img"
    aria-label="চা খেতে খেতে অপেক্ষার কার্টুন"
  >
    {/* Ground shadow */}
    <ellipse cx="130" cy="148" rx="64" ry="8" fill="#022c22" fillOpacity="0.3" />

    {/* Floating golden coins */}
    <g className="animate-cartoon-coin">
      <circle cx="58" cy="54" r="11" fill="#fbbf24" stroke="#92400e" strokeWidth="2.2" />
      <text x="58" y="59" textAnchor="middle" fontSize="13" fontWeight="900" fill="#78350f">৳</text>
    </g>
    <g className="animate-cartoon-coin" style={{ animationDelay: '0.8s' }}>
      <circle cx="204" cy="48" r="10" fill="#fcd34d" stroke="#92400e" strokeWidth="2" />
      <text x="204" y="52.5" textAnchor="middle" fontSize="11.5" fontWeight="900" fill="#78350f">৳</text>
    </g>

    {/* Cute mascot enjoying cha */}
    <g className="animate-cartoon-tilt">
      <rect x="98" y="84" width="60" height="54" rx="22" fill="#059669" stroke="#022c22" strokeWidth="3" />
      {/* Head */}
      <circle cx="128" cy="54" r="28" fill="#fde68a" stroke="#022c22" strokeWidth="3" />
      {/* Hair */}
      <path d="M100 48 C102 22, 154 22, 156 48 Q140 34 128 40 Q116 34 100 48 Z" fill="#022c22" />
      {/* Happy closed smiling eyes */}
      <path d="M111 54 Q117 48 123 54" fill="none" stroke="#022c22" strokeWidth="3" strokeLinecap="round" />
      <path d="M133 54 Q139 48 145 54" fill="none" stroke="#022c22" strokeWidth="3" strokeLinecap="round" />
      {/* Rosy cheeks */}
      <circle cx="109" cy="62" r="4" fill="#fb7185" fillOpacity="0.45" />
      <circle cx="147" cy="62" r="4" fill="#fb7185" fillOpacity="0.45" />
      {/* Content smile */}
      <path d="M120 66 Q128 73 136 66" fill="none" stroke="#78350f" strokeWidth="2.8" strokeLinecap="round" />
    </g>

    {/* Steaming clay cha cup (মাটির কাপ) */}
    <g transform="translate(154, 90)">
      {/* Rising steam curls */}
      <path d="M14 -4 Q10 -12 16 -20" fill="none" stroke="#ecfdf5" strokeWidth="3" strokeLinecap="round" className="animate-cartoon-steam" />
      <path d="M26 -6 Q30 -14 24 -22" fill="none" stroke="#fde68a" strokeWidth="2.8" strokeLinecap="round" className="animate-cartoon-steam" style={{ animationDelay: '0.6s' }} />

      {/* Cup */}
      <path d="M6 0 L34 0 L29 30 Q20 34 11 30 Z" fill="#d97706" stroke="#022c22" strokeWidth="2.8" strokeLinejoin="round" />
      <ellipse cx="20" cy="0" rx="14" ry="4" fill="#92400e" stroke="#022c22" strokeWidth="2" />
      {/* Cup stripe */}
      <path d="M8.5 14 Q20 18 31.5 14" fill="none" stroke="#fef3c7" strokeWidth="2.5" />
    </g>
    {/* Hand holding cup */}
    <circle cx="158" cy="112" r="7" fill="#fde68a" stroke="#022c22" strokeWidth="2.2" />
    <circle cx="102" cy="116" r="7" fill="#fde68a" stroke="#022c22" strokeWidth="2.2" />

    {/* Little biscuit on left */}
    <circle cx="88" cy="112" r="8" fill="#f59e0b" stroke="#78350f" strokeWidth="2" />
    <circle cx="86" cy="110" r="1.2" fill="#78350f" />
    <circle cx="91" cy="114" r="1.2" fill="#78350f" />
    <circle cx="89" cy="108" r="1.2" fill="#78350f" />
  </svg>
);

interface FunLoadingCartoonProps {
  sceneId: string;
  size?: 'md' | 'lg';
}

export const FunLoadingCartoon: React.FC<FunLoadingCartoonProps> = ({
  sceneId,
  size = 'lg',
}) => {
  const renderScene = () => {
    switch (sceneId) {
      case 'coin-rocket':
        return <CoinRocketSvg />;
      case 'note-counter':
        return <NoteCounterSvg />;
      case 'scooter-express':
        return <ScooterExpressSvg />;
      case 'cha-break':
        return <ChaBreakSvg />;
      case 'money-runner':
      default:
        return <MoneyRunnerSvg />;
    }
  };

  return (
    <div
      key={sceneId}
      className={`mx-auto animate-cartoon-pop select-none ${
        size === 'md' ? 'w-52 h-34' : 'w-64 h-42 sm:w-72 sm:h-46'
      }`}
    >
      {renderScene()}
    </div>
  );
};
