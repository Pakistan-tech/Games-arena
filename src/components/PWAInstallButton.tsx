import React, { useState } from 'react';
import { Download, Smartphone, CheckCircle2, Share, X, WifiOff } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  onShowManualGuide?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { canInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (compact) return null;
    return (
      <div className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-bold whitespace-nowrap">
        <CheckCircle2 size={16} />
        <span>Installed on Device</span>
      </div>
    );
  }

  const handleClick = async () => {
    if (canInstall) {
      await promptInstall();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        onClick={handleClick}
        className={
          compact
            ? 'inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors whitespace-nowrap cursor-pointer'
            : 'inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white text-sm font-bold shadow-md transition-all active:scale-95 whitespace-nowrap cursor-pointer'
        }
        aria-label="Install Snakes Puzzle App"
      >
        {canInstall ? <Download size={16} /> : <Smartphone size={16} />}
        <span>{compact ? 'Install App' : 'Install Snakes Puzzle App'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <Smartphone size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Install Snakes Puzzle on Phone
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Add icon to your Home Screen &amp; App Drawer
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close install instructions"
              >
                <X size={18} />
              </button>
            </div>

            {isIOS ? (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 space-y-2 leading-relaxed">
                <p className="font-bold">On iPhone / iPad Safari:</p>
                <p className="flex items-center gap-1.5">
                  1. Tap the <Share size={14} className="text-blue-500 inline shrink-0" /> <strong>Share</strong> button in Safari&apos;s toolbar.
                </p>
                <p>2. Scroll down and tap <strong>Add to Home Screen</strong>.</p>
                <p>3. Confirm the name <strong>Snakes Puzzle</strong> and tap <strong>Add</strong>.</p>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 space-y-2 leading-relaxed">
                <p className="font-bold">On Android Chrome / Edge / Samsung Internet:</p>
                <p>1. Open the browser menu (<strong>⋮</strong> top-right).</p>
                <p>2. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
                <p>3. Snakes Puzzle installs directly onto your Android launcher with its colourful snake icon and offline support.</p>
              </div>
            )}

            <button
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-bold text-sm cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineStatusBanner: React.FC = () => {
  const [offline, setOffline] = React.useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  React.useEffect(() => {
    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      className="w-full bg-amber-500 text-slate-950 px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 z-40"
    >
      <WifiOff size={14} />
      <span>Offline Mode · Puzzles work locally and verified runs will sync once back online.</span>
    </div>
  );
};
