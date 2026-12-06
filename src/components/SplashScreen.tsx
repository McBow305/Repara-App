import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { OptimizedImage } from './OptimizedImage';

export const SplashScreen = ({ onComplete }: { onComplete: () => void; key?: string }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onComplete();
    }, 600);
    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.35, ease: 'easeInOut' } }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-coffee text-cream"
    >
      <div className="flex flex-col items-center">
        <div className="w-28 h-28 md:w-36 md:h-36 rounded-[2rem] bg-cream flex items-center justify-center shadow-[0_0_40px_rgba(255,215,0,0.3)] overflow-hidden mb-6 relative border-4 border-gold/20">
          <OptimizedImage
            src="/app-icon.webp"
            webpSrc="/app-icon.webp"
            avifSrc="/app-icon.avif"
            priority
            alt="Repara App Icon"
            className="w-full h-full object-cover object-center"
            width={144}
            height={144}
          />
        </div>
        <span className="font-display font-bold text-4xl tracking-tight text-gold">
          Repara<span className="font-light text-cream">App</span>
        </span>
      </div>
    </motion.div>
  );
};
