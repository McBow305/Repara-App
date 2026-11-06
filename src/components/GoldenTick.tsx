import React from 'react';

interface GoldenTickProps {
  size?: number;
  className?: string;
  title?: string;
}

/**
 * High-fidelity, dedicated Golden Tick (Coche Dorée) emblem.
 * Authentic gleaming gold scalloped verification rosette with high-contrast checkmark.
 */
export const GoldenTick: React.FC<GoldenTickProps> = ({ 
  size = 18, 
  className = '', 
  title = 'Golden Tick Verified' 
}) => {
  return (
    <span 
      className={`inline-flex items-center justify-center shrink-0 align-middle ${className}`} 
      title={title}
      aria-label={title}
    >
      <svg 
        width={size} 
        height={size} 
        viewBox="0 0 24 24" 
        fill="none" 
        xmlns="http://www.w3.org/2000/svg"
        className="filter drop-shadow-[0_1px_2px_rgba(180,83,9,0.35)]"
      >
        <defs>
          <linearGradient id="goldenTickGradient" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF275" />
            <stop offset="45%" stopColor="#FFD700" />
            <stop offset="100%" stopColor="#E69500" />
          </linearGradient>
          <filter id="goldenInnerGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="0.4" result="blur" />
            <feComposite in2="SourceAlpha" operator="arithmetic" k2="-1" k3="1" result="shadowDiff" />
            <feFlood floodColor="#FFF9A6" floodOpacity="0.8" />
            <feComposite in2="shadowDiff" operator="in" />
            <feComposite in2="SourceGraphic" operator="over" />
          </filter>
        </defs>
        
        {/* 12-point scalloped official verification rosette */}
        <path 
          d="M12 1.5L14.2 3.6L17.2 3.8L18.7 6.4L21.5 7.6L21.7 10.6L23.7 12.8L22.4 15.6L22.9 18.6L20.2 20.1L19.3 23L16.2 23.1L14.2 25.2L12 24.3L9.8 25.2L7.8 23.1L4.7 23L3.8 20.1L1.1 18.6L1.6 15.6L0.3 12.8L2.3 10.6L2.5 7.6L5.3 6.4L6.8 3.8L9.8 3.6L12 1.5Z" 
          transform="scale(0.85) translate(2, 0.5)"
          fill="url(#goldenTickGradient)"
          stroke="#B45309"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        
        {/* Clean, high-contrast checkmark inside the rosette */}
        <path 
          d="M7.8 12.2L10.5 15L16.5 8.8" 
          stroke="#2D1B17" 
          strokeWidth="2.4" 
          strokeLinecap="round" 
          strokeLinejoin="round"
        />
        {/* Subtle white highlight path on the checkmark */}
        <path 
          d="M7.8 12.2L10.5 15L16.5 8.8" 
          stroke="#FFFFFF" 
          strokeWidth="1.0" 
          strokeLinecap="round" 
          strokeLinejoin="round"
          strokeOpacity="0.75"
        />
      </svg>
    </span>
  );
};

interface GoldenTickBadgeProps {
  size?: 'sm' | 'md' | 'lg';
  locale?: 'en' | 'fr';
  showLabel?: boolean;
  className?: string;
}

export const GoldenTickBadge: React.FC<GoldenTickBadgeProps> = ({
  size = 'md',
  locale = 'en',
  showLabel = true,
  className = '',
}) => {
  const iconSizes = { sm: 14, md: 17, lg: 22 };
  const textSizes = {
    sm: 'text-[10px] px-2 py-0.5 gap-1',
    md: 'text-xs px-2.5 py-1 gap-1.5',
    lg: 'text-sm px-3.5 py-1.5 gap-2',
  };

  const label = locale === 'fr' ? 'Coche Dorée' : 'Golden Tick';

  return (
    <span 
      className={`inline-flex items-center font-bold rounded-full bg-gradient-to-r from-amber-100 via-amber-50 to-yellow-100 text-amber-950 border border-amber-300/80 shadow-[0_1px_3px_rgba(217,119,6,0.15)] select-none shrink-0 ${textSizes[size]} ${className}`}
      title={locale === 'fr' ? 'Compte vérifié avec la Coche Dorée Repara' : 'Repara Golden Tick Verified Account'}
    >
      <GoldenTick size={iconSizes[size]} />
      {showLabel && <span>{label}</span>}
    </span>
  );
};

export const GoldenTickCelebrationBanner: React.FC<{ locale?: 'en' | 'fr' }> = ({ locale = 'en' }) => {
  return (
    <div className="bg-gradient-to-r from-amber-500/15 via-gold/25 to-yellow-500/15 border-2 border-amber-400/60 rounded-2xl p-5 mb-8 flex items-center justify-between shadow-sm relative overflow-hidden">
      <div className="absolute -right-6 -bottom-6 opacity-10 pointer-events-none">
        <GoldenTick size={140} />
      </div>
      <div className="flex items-center gap-4 relative z-10">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-100 to-yellow-200 border border-amber-300 flex items-center justify-center shadow-md shrink-0">
          <GoldenTick size={32} />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-bold text-coffee text-base sm:text-lg">
              {locale === 'en' ? 'Golden Tick Verified Specialist' : 'Spécialiste Vérifié Coche Dorée'}
            </h4>
            <span className="text-[10px] uppercase tracking-wider font-extrabold bg-amber-500 text-coffee-dark px-2.5 py-0.5 rounded-full shadow-xs">
              {locale === 'en' ? 'Active Badge' : 'Badge Actif'}
            </span>
          </div>
          <p className="text-xs text-coffee/85 mt-1 max-w-2xl leading-relaxed">
            {locale === 'en'
              ? 'Your identity and craftsmanship credentials have been officially approved by the Repara administration. The Golden Tick badge is active across your profile, gigs, and client search results.'
              : 'Votre identité et vos qualifications professionnelles ont été officiellement validées par l\'administration Repara. Votre Coche Dorée est active sur votre profil, vos annonces et dans les recherches clients.'}
          </p>
        </div>
      </div>
    </div>
  );
};
