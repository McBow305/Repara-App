import React, { useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';

// Gear (12-tooth) polygon, centered at (50, 34) in a 0-100 viewBox.
const GEAR_POINTS =
  '50,13 54.01,19.03 60.5,15.81 60.96,23.04 68.19,23.5 64.97,29.99 71,34 64.97,38.01 68.19,44.5 60.96,44.96 60.5,52.19 54.01,48.97 50,55 45.99,48.97 39.5,52.19 39.04,44.96 31.81,44.5 35.03,38.01 29,34 35.03,29.99 31.81,23.5 39.04,23.04 39.5,15.81 45.99,19.03';

// Literal hex values here (not CSS var(--color-*)) so the mark renders
// correctly the instant it mounts, with no dependency on the stylesheet's
// custom-property cascade having resolved yet.
const COFFEE = '#5C3A24';
const GOLD = '#C9973F';
const CREAM = '#FAF3E7';

const GearPiece = () => (
  <svg viewBox="0 0 100 100" className="w-full h-full">
    <defs>
      <clipPath id="gear-clip-left"><rect x="0" y="0" width="50" height="100" /></clipPath>
      <clipPath id="gear-clip-right"><rect x="50" y="0" width="50" height="100" /></clipPath>
    </defs>
    <polygon points={GEAR_POINTS} clipPath="url(#gear-clip-left)" fill={COFFEE} />
    <polygon points={GEAR_POINTS} clipPath="url(#gear-clip-right)" fill={GOLD} />
    <circle cx="50" cy="34" r="13" fill={CREAM} />
    <circle cx="50" cy="34" r="9.5" clipPath="url(#gear-clip-left)" fill={COFFEE} />
    <circle cx="50" cy="34" r="9.5" clipPath="url(#gear-clip-right)" fill={GOLD} />
    <circle cx="50" cy="34" r="4.5" fill={CREAM} />
  </svg>
);

const WrenchPiece = () => (
  <svg viewBox="0 0 100 100" className="w-full h-full">
    <defs>
      <clipPath id="wrench-clip-left"><rect x="0" y="0" width="50" height="100" /></clipPath>
      <clipPath id="wrench-clip-right"><rect x="50" y="0" width="50" height="100" /></clipPath>
    </defs>
    <rect x="44" y="42" width="12" height="24" rx="5" clipPath="url(#wrench-clip-left)" fill={COFFEE} />
    <rect x="44" y="42" width="12" height="24" rx="5" clipPath="url(#wrench-clip-right)" fill={GOLD} />
    <rect x="38" y="58" width="24" height="22" rx="10" clipPath="url(#wrench-clip-left)" fill={COFFEE} />
    <rect x="38" y="58" width="24" height="22" rx="10" clipPath="url(#wrench-clip-right)" fill={GOLD} />
    <path d="M 43 80 Q 50 64 57 80 Z" fill={CREAM} />
    <circle cx="50" cy="66" r="4.2" fill={CREAM} />
  </svg>
);

export const SplashScreen = ({ onComplete }: { onComplete: () => void }) => {
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    const timer = setTimeout(onComplete, 2500);
    return () => clearTimeout(timer);
  }, [onComplete]);

  // "Transformer" assembly: the gear drops in from above while spinning into
  // place, the wrench slides up from below, and they lock together at center.
  // These start well outside the icon frame on purpose - the frame itself has
  // no overflow-hidden, so the whole flight path is visible against the
  // coffee background rather than being clipped away.
  const gearInitial = shouldReduceMotion
    ? { opacity: 0 }
    : { opacity: 0, y: -140, rotate: -140, scale: 0.6 };
  const wrenchInitial = shouldReduceMotion
    ? { opacity: 0 }
    : { opacity: 0, y: 140, rotate: 90, scale: 0.6 };
  const settled = shouldReduceMotion
    ? { opacity: 1 }
    : { opacity: 1, y: 0, rotate: 0, scale: 1 };

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.8, ease: 'easeInOut' } }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-coffee text-cream px-6 overflow-hidden"
    >
      <motion.div
        initial={{ scale: 0.5, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="flex flex-col items-center"
      >
        {/* Icon stage: intentionally NOT overflow-hidden, so the pieces
            flying in from above/below stay visible the whole way. */}
        <div className="relative w-32 h-32 md:w-40 md:h-40 mb-8">
          {/* Cream frame backdrop - settles in first, pieces land on top of it */}
          <motion.div
            className="absolute inset-0 rounded-[2rem] bg-cream shadow-[0_0_40px_rgba(201,151,63,0.35)] border-4 border-gold/20"
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          />

          {/* Gear piece flies in from above */}
          <motion.div
            className="absolute inset-6"
            initial={gearInitial}
            animate={settled}
            transition={{ duration: 0.8, delay: 0.35, type: 'spring', stiffness: 140, damping: 15 }}
          >
            <GearPiece />
          </motion.div>

          {/* Wrench piece slides up from below and locks into the gear */}
          <motion.div
            className="absolute inset-6"
            initial={wrenchInitial}
            animate={settled}
            transition={{ duration: 0.8, delay: 0.55, type: 'spring', stiffness: 140, damping: 15 }}
          >
            <WrenchPiece />
          </motion.div>

          {/* Impact pulse once both pieces have landed, marking the "lock" moment */}
          {!shouldReduceMotion && (
            <motion.div
              className="absolute inset-0 rounded-[2rem] border-2 border-gold pointer-events-none"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: [0, 0.7, 0], scale: [0.85, 1.08, 1.15] }}
              transition={{ duration: 0.6, delay: 1.25, ease: 'easeOut' }}
            />
          )}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.4, duration: 0.6 }}
        >
          <span className="font-display font-bold text-4xl tracking-tight text-cream">
            Re<span className="text-gold">para</span>
          </span>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.6, duration: 0.6 }}
          className="text-cream/60 text-xs font-medium tracking-[0.2em] uppercase mt-1"
        >
          Trusted talent, fast
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.8, duration: 0.6 }}
          className="mt-8 flex gap-2"
        >
          <motion.div animate={shouldReduceMotion ? {} : { scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1, delay: 0 }} className="w-2 h-2 rounded-full bg-gold" />
          <motion.div animate={shouldReduceMotion ? {} : { scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1, delay: 0.2 }} className="w-2 h-2 rounded-full bg-gold" />
          <motion.div animate={shouldReduceMotion ? {} : { scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1, delay: 0.4 }} className="w-2 h-2 rounded-full bg-gold" />
        </motion.div>
      </motion.div>
    </motion.div>
  );
};
