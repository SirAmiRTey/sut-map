'use client';

import React from 'react';
import { motion } from 'motion/react';

interface SectorTelemetryHudProps {
  sector: string;
  zoom: number;
  className?: string;
}

export function SectorTelemetryHud({ sector, zoom, className = '' }: SectorTelemetryHudProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 26, delay: 0.1 }}
      className={`pointer-events-none flex items-center gap-2 ${className}`}
    >
      <div
        data-testid="map-compass"
        className="hud-chamfer-box flex h-9 w-9 items-center justify-center"
        aria-label="قطب‌نمای شمال"
      >
        <div className="hud-chamfer-bg" />
        <motion.div
          initial={{ rotate: -22 }}
          animate={{ rotate: 0 }}
          transition={{ type: 'spring', stiffness: 220, damping: 18, delay: 0.15 }}
          className="relative z-10 flex flex-col items-center justify-center leading-none"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <polygon points="12,2 16,13 12,10.5 8,13" fill="#00E5FF" />
            <polygon points="12,22 15,13 12,15 9,13" fill="#FF4D97" />
          </svg>
          <span className="font-telemetry text-[9px] font-bold tracking-wider text-[#38ECFF]">
            N
          </span>
        </motion.div>
      </div>

      <div
        data-testid="sector-telemetry-hud"
        dir="ltr"
        className="hud-chamfer-box px-3 py-1.5"
      >
        <div className="hud-chamfer-bg" />
        <div className="font-telemetry relative z-10 flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#38ECFF]">
          <motion.span
            key={sector}
            initial={{ scale: 1.8, opacity: 1 }}
            animate={{ scale: 1, opacity: 0.95 }}
            transition={{ duration: 0.35 }}
            className="inline-block h-1.5 w-1.5 rounded-full bg-[#FF4D97]"
          />
          <motion.span
            key={`sec-${sector}`}
            initial={{ opacity: 0.55 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25 }}
          >
            {`SECTOR ${sector} // `}
          </motion.span>
          <span className="text-[#FFD166]">{`${zoom.toFixed(1)}x`}</span>
        </div>
      </div>
    </motion.div>
  );
}
