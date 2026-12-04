'use client';

import React from 'react';
import { motion } from 'motion/react';
import { getBlipIconDef, resolveBlipKey } from '@/lib/blip-catalog';

interface BlipIconProps {
  iconKey: string;
  color: string;
  pdfCode?: string | null;
  size?: number;
  className?: string;
}

export function BlipIcon({ iconKey, color, pdfCode, size = 32, className = '' }: BlipIconProps) {
  const resolvedKey = resolveBlipKey(iconKey);
  const def = getBlipIconDef(resolvedKey);
  const effectiveColor = color || def.defaultColor;

  if (resolvedKey === 'mission_letter') {
    const codeText = (pdfCode || '★').slice(0, 3).toUpperCase();
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        className={`select-none ${className}`}
        style={{ display: 'block', overflow: 'visible' }}
        aria-hidden="true"
      >
        <text
          x="18"
          y="19"
          textAnchor="middle"
          dominantBaseline="central"
          fill={effectiveColor}
          stroke="#07090F"
          strokeWidth={codeText.length >= 3 ? 4.4 : 5}
          strokeLinejoin="round"
          paintOrder="stroke fill"
          fontFamily="Chakra Petch, Impact, sans-serif"
          fontWeight="800"
          letterSpacing="-0.5"
          fontSize={codeText.length >= 3 ? '14.5' : codeText.length === 2 ? '18.5' : '23'}
        >
          {codeText}
        </text>
      </svg>
    );
  }

  return (
    <span
      className={`relative inline-block shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <img
        src={`/blips/outline/${resolvedKey}.png`}
        alt=""
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-contain select-none"
      />
      <span
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundColor: effectiveColor,
          WebkitMaskImage: `url(/blips/fill/${resolvedKey}.png)`,
          maskImage: `url(/blips/fill/${resolvedKey}.png)`,
          WebkitMaskSize: 'contain',
          maskSize: 'contain',
          WebkitMaskRepeat: 'no-repeat',
          maskRepeat: 'no-repeat',
          WebkitMaskPosition: 'center',
          maskPosition: 'center',
        }}
      />
    </span>
  );
}

export function LockOnReticle() {
  return (
    <motion.div
      data-testid="lock-on-reticle"
      initial={{ scale: 1.55, opacity: 0, rotate: 12 }}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 460, damping: 24, duration: 0.24 }}
      className="pointer-events-none absolute -inset-2"
      aria-hidden="true"
    >
      <span className="absolute top-0 left-0 h-2.5 w-2.5 border-t-2 border-l-2 border-[#00E5FF]" />
      <span className="absolute top-0 right-0 h-2.5 w-2.5 border-t-2 border-r-2 border-[#00E5FF]" />
      <span className="absolute bottom-0 left-0 h-2.5 w-2.5 border-b-2 border-l-2 border-[#00E5FF]" />
      <span className="absolute bottom-0 right-0 h-2.5 w-2.5 border-b-2 border-r-2 border-[#00E5FF]" />
    </motion.div>
  );
}

export function RadarPulse({ color = '#00E5FF' }: { color?: string }) {
  return (
    <>
      <span
        data-testid="radar-pulse"
        aria-hidden="true"
        className="animate-radar-pulse pointer-events-none absolute top-1/2 left-1/2 h-11 w-11 rounded-full border-2"
        style={{ borderColor: color }}
      />
      <span
        aria-hidden="true"
        className="animate-radar-pulse-secondary pointer-events-none absolute top-1/2 left-1/2 h-11 w-11 rounded-full border border-[#FF4D97]"
      />
    </>
  );
}
