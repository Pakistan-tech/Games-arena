import React, { useEffect, useState } from 'react';
import appIconImg from '../assets/images/snakes_puzzle_app_icon_1795159043411.jpg';
import splashHeroImg from '../assets/images/snakes_puzzle_splash_hero_1795159044319.jpg';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const t1 = window.setTimeout(() => setFading(true), 780);
    const t2 = window.setTimeout(() => onComplete(), 1050);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [onComplete]);

  return (
    <div
      onClick={onComplete}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0b1936] text-white px-6 cursor-pointer transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative flex flex-col items-center max-w-xs w-full text-center">
        <div className="relative w-32 h-32 rounded-[28px] overflow-hidden shadow-2xl border-2 border-amber-400/50 mb-5 bg-[#0a1738]">
          <img
            src={appIconImg}
            alt="Snakes Puzzle Launcher Icon"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="w-full h-28 rounded-2xl overflow-hidden border border-white/15 shadow-xl mb-5 bg-slate-900">
          <img
            src={splashHeroImg}
            alt="Snakes Puzzle"
            className="w-full h-full object-cover"
          />
        </div>

        <h1 className="text-3xl font-extrabold tracking-tight text-white mb-1">
          Snakes Puzzle
        </h1>
        <p className="text-xs font-medium text-sky-200/80 mb-6">
          Untangle · Combo · Blast · Climb the Ranks
        </p>

        <div className="w-44 h-1.5 rounded-full bg-white/15 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 animate-[pulse_0.9s_ease-in-out_infinite] w-full" />
        </div>
      </div>
    </div>
  );
};
