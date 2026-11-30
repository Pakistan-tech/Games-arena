import React, { useState } from 'react';
import { Volume2, VolumeX, Sun, Moon, ShieldCheck, LogOut, X, UserCheck } from 'lucide-react';
import { PlayerSessionProfile } from '../types/player';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  isOpen: boolean;
  isDark: boolean;
  isMuted: boolean;
  isAdmin: boolean;
  canUseAdmin?: boolean;
  session: PlayerSessionProfile | null;
  onToggleTheme: () => void;
  onToggleMute: () => void;
  onToggleAdmin: () => void;
  onSwitchAccount: () => void;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  isDark,
  isMuted,
  isAdmin,
  canUseAdmin = false,
  session,
  onToggleTheme,
  onToggleMute,
  onToggleAdmin,
  onSwitchAccount,
  onSignOut,
  onClose
}) => {
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
              Snakes Puzzle Settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Audio, appearance, installation, and player session
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close settings"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-2.5">
          {/* Sound Toggle */}
          <button
            onClick={onToggleMute}
            className="w-full min-h-[50px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex items-center justify-between cursor-pointer"
          >
            <div className="flex items-center gap-3 text-sm font-bold text-slate-800 dark:text-slate-200">
              {isMuted ? <VolumeX size={18} className="text-rose-500" /> : <Volume2 size={18} className="text-blue-500" />}
              <span>Sound Effects &amp; Haptics</span>
            </div>
            <span className="text-xs font-mono font-extrabold text-slate-600 dark:text-slate-300">
              {isMuted ? 'MUTED' : 'ON'}
            </span>
          </button>

          {/* Theme Toggle */}
          <button
            onClick={onToggleTheme}
            className="w-full min-h-[50px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex items-center justify-between cursor-pointer"
          >
            <div className="flex items-center gap-3 text-sm font-bold text-slate-800 dark:text-slate-200">
              {isDark ? <Moon size={18} className="text-indigo-400" /> : <Sun size={18} className="text-amber-500" />}
              <span>Appearance Theme</span>
            </div>
            <span className="text-xs font-mono font-extrabold text-slate-600 dark:text-slate-300">
              {isDark ? 'DARK' : 'LIGHT'}
            </span>
          </button>

          {/* Admin Review Access Toggle (Visible only to server-verified admin account) */}
          {canUseAdmin && (
            <button
              onClick={onToggleAdmin}
              className="w-full min-h-[52px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex items-center justify-between cursor-pointer"
            >
              <div className="flex items-center gap-3 text-left">
                <ShieldCheck size={18} className={isAdmin ? 'text-amber-500' : 'text-slate-400'} />
                <div>
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    Admin Review Access
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Unlock all 2,000 stages, Queen bosses &amp; feature simulators
                  </div>
                </div>
              </div>
              <span
                className={`text-xs font-mono font-extrabold px-2 py-0.5 rounded-md ${
                  isAdmin
                    ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {isAdmin ? 'ENABLED' : 'OFF'}
              </span>
            </button>
          )}
        </div>

        {/* Install on Android / Device */}
        <div className="pt-1 flex justify-center">
          <PWAInstallButton />
        </div>

        {/* Account Section */}
        {session && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>
                Signed in as <strong className="text-slate-900 dark:text-slate-100">{session.publicProfile.displayName}</strong>
              </span>
              <span className="uppercase font-mono">{session.publicProfile.authProvider}</span>
            </div>

            <div className="flex items-center gap-2">
              {session.publicProfile.authProvider === 'guest' && (
                <button
                  onClick={() => {
                    onClose();
                    onSwitchAccount();
                  }}
                  className="flex-1 min-h-[44px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserCheck size={15} />
                  <span>Link Google / FB</span>
                </button>
              )}

              {!confirmSignOut ? (
                <button
                  onClick={() => setConfirmSignOut(true)}
                  className="flex-1 min-h-[44px] px-3 rounded-xl border border-rose-300 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut size={15} />
                  <span>Sign Out</span>
                </button>
              ) : (
                <button
                  onClick={async () => {
                    await onSignOut();
                    setConfirmSignOut(false);
                    onClose();
                  }}
                  className="flex-1 min-h-[44px] px-3 rounded-xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
                >
                  Confirm Sign Out
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
