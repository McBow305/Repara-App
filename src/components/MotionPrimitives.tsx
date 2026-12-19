import React, { useEffect, useRef, useState } from 'react';
import {
  animate,
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  type HTMLMotionProps,
} from 'motion/react';
import { RotateCcw, X } from 'lucide-react';

// Shared interruptible spring physics tuned for snappy, natural motion
export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.75,
};

export const SPRING_TACTILE = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 22,
  mass: 0.6,
};

export const SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 280,
  damping: 30,
  mass: 0.9,
};

/**
 * SpringButton: shrinks slightly on click/press and springs right back.
 */
interface SpringButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  pressScale?: number;
  hoverScale?: number;
  children?: React.ReactNode;
}

export const SpringButton = React.forwardRef<HTMLButtonElement, SpringButtonProps>(
  ({ pressScale = 0.94, hoverScale = 1.02, className = '', children, ...props }, ref) => (
    <motion.button
      ref={ref}
      whileHover={props.disabled ? undefined : { scale: hoverScale }}
      whileTap={props.disabled ? undefined : { scale: pressScale }}
      transition={SPRING_TACTILE}
      className={className}
      {...props}
    >
      {children}
    </motion.button>
  )
);
SpringButton.displayName = 'SpringButton';

/**
 * MagneticButton: leans subtly toward the cursor on hover and springs back on leave.
 */
interface MagneticButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  strength?: number;
  pressScale?: number;
  children?: React.ReactNode;
}

export const MagneticButton = React.forwardRef<HTMLButtonElement, MagneticButtonProps>(
  (
    { strength = 0.22, pressScale = 0.94, className = '', onPointerMove, onPointerLeave, children, ...props },
    ref
  ) => {
    const rawX = useMotionValue(0);
    const rawY = useMotionValue(0);
    const x = useSpring(rawX, { stiffness: 320, damping: 20, mass: 0.45 });
    const y = useSpring(rawY, { stiffness: 320, damping: 20, mass: 0.45 });

    const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!props.disabled && e.pointerType !== 'touch') {
        const rect = e.currentTarget.getBoundingClientRect();
        const offsetX = e.clientX - (rect.left + rect.width / 2);
        const offsetY = e.clientY - (rect.top + rect.height / 2);
        rawX.set(Math.max(-10, Math.min(10, offsetX * strength)));
        rawY.set(Math.max(-8, Math.min(8, offsetY * strength)));
      }
      onPointerMove?.(e);
    };

    const handleLeave = (e: React.PointerEvent<HTMLButtonElement>) => {
      rawX.set(0);
      rawY.set(0);
      onPointerLeave?.(e);
    };

    return (
      <motion.button
        ref={ref}
        style={{ x, y }}
        whileTap={props.disabled ? undefined : { scale: pressScale }}
        transition={SPRING_TACTILE}
        onPointerMove={handleMove}
        onPointerLeave={handleLeave}
        className={className}
        {...props}
      >
        {children}
      </motion.button>
    );
  }
);
MagneticButton.displayName = 'MagneticButton';

/**
 * SpotlightCard: lights up the exact spot under the cursor with zero React re-renders.
 */
interface SpotlightCardProps extends Omit<HTMLMotionProps<'div'>, 'children'> {
  spotlightColor?: string;
  spotlightSize?: number;
  children?: React.ReactNode;
}

export const SpotlightCard = React.forwardRef<HTMLDivElement, SpotlightCardProps>(
  (
    {
      spotlightColor = 'rgba(255, 215, 0, 0.16)',
      spotlightSize = 260,
      className = '',
      onPointerMove,
      onPointerEnter,
      onPointerLeave,
      children,
      ...props
    },
    ref
  ) => {
    const mouseX = useMotionValue(-999);
    const mouseY = useMotionValue(-999);
    const spotOpacity = useMotionValue(0);
    const smoothOpacity = useSpring(spotOpacity, { stiffness: 260, damping: 28 });

    const background = useMotionTemplate`radial-gradient(${spotlightSize}px circle at ${mouseX}px ${mouseY}px, ${spotlightColor}, transparent 68%)`;

    const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'touch') {
        const rect = e.currentTarget.getBoundingClientRect();
        mouseX.set(e.clientX - rect.left);
        mouseY.set(e.clientY - rect.top);
      }
      onPointerMove?.(e);
    };

    const handleEnter = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'touch') {
        spotOpacity.set(1);
      }
      onPointerEnter?.(e);
    };

    const handleLeave = (e: React.PointerEvent<HTMLDivElement>) => {
      spotOpacity.set(0);
      onPointerLeave?.(e);
    };

    return (
      <motion.div
        ref={ref}
        onPointerMove={handleMove}
        onPointerEnter={handleEnter}
        onPointerLeave={handleLeave}
        className={`relative overflow-hidden ${className}`}
        {...props}
      >
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 rounded-[inherit]"
          style={{ background, opacity: smoothOpacity }}
        />
        {children}
      </motion.div>
    );
  }
);
SpotlightCard.displayName = 'SpotlightCard';

/**
 * AnimatedCounter: counts smoothly up or down whenever its numeric value changes.
 */
interface AnimatedCounterProps {
  value: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  format?: (val: number) => string;
  className?: string;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  decimals = 0,
  suffix = '',
  prefix = '',
  format,
  className = '',
}) => {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const previousRef = useRef<number>(safeTarget);
  const [displayValue, setDisplayValue] = useState<number>(safeTarget);

  useEffect(() => {
    const start = previousRef.current;
    previousRef.current = safeTarget;
    if (start === safeTarget) {
      setDisplayValue(safeTarget);
      return;
    }

    const controls = animate(start, safeTarget, {
      duration: 0.55,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        setDisplayValue(latest);
      },
    });

    return () => controls.stop();
  }, [safeTarget]);

  const rounded =
    decimals > 0
      ? Number(displayValue.toFixed(decimals))
      : Math.round(displayValue);

  const formatted = format
    ? format(rounded)
    : decimals > 0
      ? rounded.toFixed(decimals)
      : rounded.toLocaleString();

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

/**
 * SlidingTabs: segmented control whose active highlight glides via shared layoutId.
 */
export interface SlidingTabItem<T extends string> {
  value: T;
  label: React.ReactNode;
  badge?: React.ReactNode;
  ariaLabel?: string;
}

interface SlidingTabsProps<T extends string> {
  items: SlidingTabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  containerClassName?: string;
  tabClassName?: string;
  activeTabClassName?: string;
  inactiveTabClassName?: string;
  indicatorClassName?: string;
}

export function SlidingTabs<T extends string>({
  items,
  value,
  onChange,
  layoutId,
  containerClassName = '',
  tabClassName = '',
  activeTabClassName = 'text-cream',
  inactiveTabClassName = 'text-coffee/60 hover:text-coffee',
  indicatorClassName = 'bg-coffee rounded-full shadow-md',
}: SlidingTabsProps<T>) {
  return (
    <div role="tablist" className={`relative flex items-center ${containerClassName}`}>
      {items.map((item) => {
        const isActive = item.value === value;
        return (
          <motion.button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-label={item.ariaLabel}
            onClick={() => onChange(item.value)}
            whileTap={{ scale: 0.94 }}
            transition={SPRING_TACTILE}
            className={`relative z-10 whitespace-nowrap shrink-0 cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${tabClassName} ${
              isActive ? activeTabClassName : inactiveTabClassName
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_SNAPPY}
                className={`absolute inset-0 -z-10 pointer-events-none ${indicatorClassName}`}
              />
            )}
            {item.label}
            {item.badge}
          </motion.button>
        );
      })}
    </div>
  );
}

/**
 * DirectionalSlide: slides forward content in from the right (+x) and back content from the left (-x).
 * Uses non-blocking animation so rapid changes react immediately without waiting on exits.
 */
interface DirectionalSlideProps {
  slideKey: string;
  direction: number; // +1 forward (from right), -1 backward (from left)
  distance?: number;
  className?: string;
  children: React.ReactNode;
}

export const DirectionalSlide: React.FC<DirectionalSlideProps> = ({
  slideKey,
  direction,
  distance = 40,
  className = '',
  children,
}) => {
  const initialX = direction >= 0 ? distance : -distance;
  return (
    <motion.div
      key={slideKey}
      initial={{ opacity: 0, x: initialX }}
      animate={{ opacity: 1, x: 0 }}
      transition={SPRING_SNAPPY}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/**
 * MorphIcon: smoothly morphs between two icons/states with spring scale, rotation, and opacity.
 */
interface MorphIconProps {
  active: boolean;
  defaultIcon: React.ReactNode;
  activeIcon: React.ReactNode;
  className?: string;
  rotate?: boolean;
}

export const MorphIcon: React.FC<MorphIconProps> = ({
  active,
  defaultIcon,
  activeIcon,
  className = '',
  rotate = true,
}) => {
  return (
    <span className={`relative inline-flex items-center justify-center ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={active ? 'active' : 'default'}
          initial={{
            opacity: 0,
            scale: 0.45,
            rotate: rotate ? (active ? -90 : 90) : 0,
          }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={{
            opacity: 0,
            scale: 0.45,
            rotate: rotate ? (active ? 90 : -90) : 0,
          }}
          transition={SPRING_TACTILE}
          className="inline-flex items-center justify-center"
        >
          {active ? activeIcon : defaultIcon}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};

/**
 * ExpandableButton: compact icon button that smoothly reveals its label on hover/focus.
 */
interface ExpandableButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  icon: React.ReactNode;
  label: string;
  alwaysShowOnMobile?: boolean;
  labelClassName?: string;
}

export const ExpandableButton: React.FC<ExpandableButtonProps> = ({
  icon,
  label,
  className = '',
  labelClassName = '',
  alwaysShowOnMobile = false,
  ...props
}) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <motion.button
      type={props.type ?? 'button'}
      aria-label={props['aria-label'] || label}
      title={props.title || label}
      onMouseEnter={(e) => {
        setExpanded(true);
        props.onMouseEnter?.(e);
      }}
      onMouseLeave={(e) => {
        setExpanded(false);
        props.onMouseLeave?.(e);
      }}
      onFocus={(e) => {
        setExpanded(true);
        props.onFocus?.(e);
      }}
      onBlur={(e) => {
        setExpanded(false);
        props.onBlur?.(e);
      }}
      whileTap={{ scale: 0.93 }}
      transition={SPRING_TACTILE}
      className={`inline-flex items-center justify-center overflow-hidden whitespace-nowrap cursor-pointer ${className}`}
      {...props}
    >
      <span className="shrink-0 inline-flex items-center justify-center">{icon}</span>
      <motion.span
        initial={false}
        animate={{
          width: expanded || alwaysShowOnMobile ? 'auto' : 0,
          opacity: expanded || alwaysShowOnMobile ? 1 : 0,
          marginLeft: expanded || alwaysShowOnMobile ? 6 : 0,
        }}
        transition={SPRING_SNAPPY}
        className={`inline-block overflow-hidden whitespace-nowrap text-left ${labelClassName}`}
      >
        {label}
      </motion.span>
    </motion.button>
  );
};

/**
 * UndoToast: animated snackbar for destructive deletes with live countdown & Undo action.
 */
interface UndoToastProps {
  visible: boolean;
  message: string;
  undoLabel?: string;
  durationMs?: number;
  toastKey?: string | number;
  onUndo: () => void;
  onDismiss: () => void;
}

export const UndoToast: React.FC<UndoToastProps> = ({
  visible,
  message,
  undoLabel = 'Undo',
  durationMs = 6000,
  toastKey,
  onUndo,
  onDismiss,
}) => {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key={toastKey ?? message}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 28, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 18, scale: 0.95 }}
          transition={SPRING_SNAPPY}
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[120] w-[calc(100vw-2rem)] max-w-md bg-espresso text-cream border border-gold/40 rounded-2xl shadow-2xl overflow-hidden"
        >
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-xs sm:text-sm font-medium text-cream/95 truncate">
              {message}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <SpringButton
                type="button"
                onClick={onUndo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gold text-coffee-dark text-xs font-bold hover:bg-yellow-400 transition-colors cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>{undoLabel}</span>
              </SpringButton>
              <motion.button
                type="button"
                whileTap={{ scale: 0.88 }}
                onClick={onDismiss}
                aria-label="Dismiss notification"
                className="p-1 text-cream/50 hover:text-cream rounded-lg cursor-pointer"
              >
                <X size={15} />
              </motion.button>
            </div>
          </div>
          <motion.div
            key={`bar-${toastKey ?? message}`}
            initial={{ scaleX: 1 }}
            animate={{ scaleX: 0 }}
            transition={{ duration: durationMs / 1000, ease: 'linear' }}
            className="h-0.5 bg-gold origin-left"
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
};
