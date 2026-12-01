import { useId } from 'react';
import { motion } from 'motion/react';
import clsx from 'clsx';

export function LogoMark({ size = 32, className, animated = false }: { size?: number; className?: string; animated?: boolean }) {
  const id = useId().replace(/:/g, '');
  const spring = { type: 'spring', stiffness: 260, damping: 18 } as const;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" className={clsx('shrink-0', className)} role="img" aria-label="Monto">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="var(--logo-light)" /><stop offset="1" stopColor="var(--logo-deep)" /></linearGradient>
        <linearGradient id={`${id}shine`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff" stopOpacity="var(--logo-shine)" /><stop offset=".55" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <linearGradient id={`${id}gold`} x1="0" y1="1" x2="0" y2="0"><stop stopColor="#BB7218" /><stop offset="1" stopColor="#FFE0A0" /></linearGradient>
      </defs>
      <motion.g style={{ transformOrigin: '60px 60px' }} initial={animated ? { scale: 0.55, opacity: 0, rotate: -8 } : false} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={animated ? spring : { duration: 0 }}>
        <rect x="5" y="5" width="110" height="110" rx="28" fill={`url(#${id}bg)`} stroke="var(--logo-rim)" strokeWidth="2" />
        <rect x="8" y="8" width="104" height="104" rx="25" stroke={`url(#${id}shine)`} strokeWidth="2" />
      </motion.g>
      <motion.path d="M30 86V49l25 24 34-35v48" stroke="var(--logo-mark)" strokeWidth="12.5" strokeLinecap="round" strokeLinejoin="round"
        initial={animated ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={animated ? { duration: 0.75, delay: 0.25, ease: [0.22, 1, 0.36, 1] } : { duration: 0 }} />
      <motion.circle cx="89" cy="23" r="8" fill={`url(#${id}gold)`}
        initial={animated ? { y: -26, opacity: 0, scale: 0.4 } : false} animate={{ y: 0, opacity: 1, scale: 1 }} transition={animated ? { ...spring, delay: 0.85 } : { duration: 0 }} />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-2', className)}>
      <LogoMark size={26} />
      <span className="text-[19px] font-bold tracking-[-0.05em] text-ink">monto</span>
    </span>
  );
}
