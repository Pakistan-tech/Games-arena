import React from 'react';
import { BombType } from '../types/game';

export const BombArtwork: React.FC<{ type: BombType; size?: number; active?: boolean }> = ({
  type,
  size = 38,
  active = true
}) => {
  if (type === 'blast') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" className={active ? 'drop-shadow-md' : 'opacity-45 grayscale'}>
        <defs>
          <radialGradient id="blastGrad" cx="38%" cy="32%" r="65%">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="55%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#c2410c" />
          </radialGradient>
        </defs>
        <path d="M29 14 Q34 6 40 9" fill="none" stroke="#a16207" strokeWidth="2.8" strokeLinecap="round" />
        <circle cx="40" cy="9" r="4" fill="#fef08a" />
        <path d="M40 3 L41.5 7.5 L46 9 L41.5 10.5 L40 15 L38.5 10.5 L34 9 L38.5 7.5 Z" fill="#f97316" />
        <rect x="20" y="12" width="8" height="5" rx="1.5" fill="#475569" stroke="#1e293b" strokeWidth="1.2" />
        <circle cx="24" cy="28" r="14" fill="url(#blastGrad)" stroke="#7c2d12" strokeWidth="1.8" />
        <ellipse cx="19" cy="22" rx="4.5" ry="2.5" transform="rotate(-25 19 22)" fill="rgba(255,255,255,0.65)" />
        <path d="M24 22 C26.5 25 28 27 28 29.5 A4 4 0 0 1 20 29.5 C20 27 21.5 25 24 22 Z" fill="#fffbeb" opacity="0.9" />
      </svg>
    );
  }

  if (type === 'mega') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" className={active ? 'drop-shadow-md' : 'opacity-45 grayscale'}>
        <defs>
          <radialGradient id="megaGrad" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fca5a5" />
            <stop offset="48%" stopColor="#ef4444" />
            <stop offset="100%" stopColor="#7f1d1d" />
          </radialGradient>
        </defs>
        <path d="M28 12 Q35 4 42 7" fill="none" stroke="#991b1b" strokeWidth="3" strokeLinecap="round" />
        <circle cx="42" cy="7" r="4.5" fill="#fde047" />
        <path d="M42 1 L43.8 5.2 L48 7 L43.8 8.8 L42 13 L40.2 8.8 L36 7 L40.2 5.2 Z" fill="#ef4444" />
        <rect x="19" y="10" width="10" height="5.5" rx="2" fill="#1e293b" stroke="#0f172a" strokeWidth="1.3" />
        <circle cx="24" cy="28.5" r="15.5" fill="url(#megaGrad)" stroke="#450a0a" strokeWidth="2" />
        <ellipse cx="18" cy="22" rx="5" ry="2.8" transform="rotate(-25 18 22)" fill="rgba(255,255,255,0.55)" />
        <polygon points="24,20 26.5,25.5 32.5,26 27.8,29.8 29.5,35.5 24,32.2 18.5,35.5 20.2,29.8 15.5,26 21.5,25.5" fill="#fef2f2" opacity="0.92" />
      </svg>
    );
  }

  if (type === 'frost') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" className={active ? 'drop-shadow-md' : 'opacity-45 grayscale'}>
        <defs>
          <radialGradient id="frostGrad" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#ecfeff" />
            <stop offset="52%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#0369a1" />
          </radialGradient>
        </defs>
        <circle cx="24" cy="25" r="17.5" fill="none" stroke="#67e8f9" strokeWidth="1.5" strokeDasharray="3 3" opacity={active ? 0.9 : 0.35} />
        <circle cx="24" cy="25" r="14.5" fill="url(#frostGrad)" stroke="#155e75" strokeWidth="1.8" />
        <ellipse cx="18" cy="19" rx="4.2" ry="2.2" transform="rotate(-25 18 19)" fill="rgba(255,255,255,0.75)" />
        <path d="M24 15 L24 35 M15.3 20 L32.7 30 M32.7 20 L15.3 30" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="24" cy="25" r="2.8" fill="#cffafe" />
      </svg>
    );
  }

  if (type === 'vortex') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" className={active ? 'drop-shadow-md' : 'opacity-45 grayscale'}>
        <defs>
          <radialGradient id="vortexGrad" cx="45%" cy="45%" r="65%">
            <stop offset="0%" stopColor="#f5d0fe" />
            <stop offset="45%" stopColor="#9333ea" />
            <stop offset="100%" stopColor="#2e1065" />
          </radialGradient>
        </defs>
        <ellipse cx="24" cy="25" rx="19" ry="11" transform="rotate(-22 24 25)" fill="none" stroke="#c084fc" strokeWidth="1.8" strokeDasharray="6 3" />
        <circle cx="24" cy="25" r="14" fill="url(#vortexGrad)" stroke="#3b0764" strokeWidth="1.8" />
        <path d="M24 17 A8 8 0 1 1 16 25 A5 5 0 1 0 24 29" fill="none" stroke="#fae8ff" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="24" cy="25" r="2.8" fill="#ffffff" />
      </svg>
    );
  }

  if (type === 'solar') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" className={active ? 'drop-shadow-md' : 'opacity-45 grayscale'}>
        <defs>
          <radialGradient id="solarGrad" cx="40%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="48%" stopColor="#fde047" />
            <stop offset="100%" stopColor="#ea580c" />
          </radialGradient>
        </defs>
        <path d="M24 4 L26 12 M24 44 L26 36 M4 24 L12 26 M44 24 L36 26 M9 9 L15 15 M39 39 L33 33 M39 9 L33 15 M9 39 L15 33" stroke="#facc15" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="24" cy="24" r="13.5" fill="url(#solarGrad)" stroke="#9a3412" strokeWidth="1.8" />
        <circle cx="24" cy="24" r="6" fill="#ffffff" opacity="0.92" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={active ? 'drop-shadow-md' : 'opacity-45 grayscale'}>
      <defs>
        <radialGradient id="boltGrad" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="50%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0369a1" />
        </radialGradient>
      </defs>
      <circle cx="24" cy="25" r="18" fill="none" stroke="#7dd3fc" strokeWidth="1.6" strokeDasharray="5 4" opacity={active ? 0.85 : 0.3} />
      <circle cx="24" cy="25" r="14.5" fill="url(#boltGrad)" stroke="#0c4a6e" strokeWidth="1.8" />
      <ellipse cx="18" cy="19" rx="4.5" ry="2.5" transform="rotate(-25 18 19)" fill="rgba(255,255,255,0.75)" />
      <polygon points="26,14 17,26 23.5,26 21,36 31,23 24.5,23" fill="#ffffff" stroke="#0284c7" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
};
