import React, { useState } from 'react';
import { Dices, Loader2, Shield, Sparkles, UserCheck, X } from 'lucide-react';
import appIconImg from '../assets/images/snakes_puzzle_app_icon_1795159043411.jpg';
import { generateUniqueGuestName, validatePlayerName } from '../services/playerDomain';
import {
  signInAsGuestPlayer,
  signInWithFacebookProvider,
  signInWithGoogleProvider
} from '../services/playerService';
import { PlayerSessionProfile } from '../types/player';

interface AuthGateModalProps {
  isOpen: boolean;
  canDismiss?: boolean;
  currentGuestSession?: PlayerSessionProfile | null;
  onAuthenticated: (session: PlayerSessionProfile) => void;
  onDismiss?: () => void;
}

export const AuthGateModal: React.FC<AuthGateModalProps> = ({
  isOpen,
  canDismiss = false,
  currentGuestSession = null,
  onAuthenticated,
  onDismiss
}) => {
  const [guestName, setGuestName] = useState<string>('');
  const [busyMethod, setBusyMethod] = useState<'google' | 'facebook' | 'guest' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGoogle = async () => {
    setErrorMsg(null);
    setBusyMethod('google');
    try {
      const session = await signInWithGoogleProvider(currentGuestSession);
      onAuthenticated(session);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In could not complete.';
      setErrorMsg(
        msg.includes('popup-closed-by-user')
          ? 'Sign-in popup was closed before completing.'
          : msg
      );
    } finally {
      setBusyMethod(null);
    }
  };

  const handleFacebook = async () => {
    setErrorMsg(null);
    setBusyMethod('facebook');
    try {
      const session = await signInWithFacebookProvider(currentGuestSession);
      onAuthenticated(session);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Facebook Sign-In could not complete.';
      setErrorMsg(
        msg.includes('popup-closed-by-user')
          ? 'Facebook sign-in popup was closed before completing.'
          : msg
      );
    } finally {
      setBusyMethod(null);
    }
  };

  const handleGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = guestName.trim();
    if (trimmed) {
      const check = validatePlayerName(trimmed);
      if (!check.valid) {
        setErrorMsg(check.error || 'Please pick a valid player name.');
        return;
      }
    }
    setBusyMethod('guest');
    try {
      const session = await signInAsGuestPlayer(trimmed || undefined);
      onAuthenticated(session);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start guest profile.');
    } finally {
      setBusyMethod(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
      <div className="relative w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl">
        {canDismiss && onDismiss && (
          <button
            onClick={onDismiss}
            className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close sign in dialog"
          >
            <X size={18} />
          </button>
        )}

        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-20 h-20 rounded-2xl overflow-hidden shadow-lg border-2 border-amber-400/50 mb-3 bg-[#0a1738]">
            <img src={appIconImg} alt="Snakes Puzzle" className="w-full h-full object-cover" />
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {currentGuestSession ? 'Upgrade Your Account' : 'Welcome to Snakes Puzzle'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs leading-relaxed">
            {currentGuestSession
              ? 'Link Google or Facebook to lock in your bombs, stages, and global leaderboard rank across devices.'
              : 'Choose a fast sign-in method to track scores on the live leaderboard, or jump straight in as a Guest.'}
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-semibold leading-snug"
          >
            {errorMsg}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={handleGoogle}
            disabled={busyMethod !== null}
            className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-900 dark:text-slate-100 font-bold text-sm flex items-center justify-center gap-3 shadow-xs transition-all cursor-pointer disabled:opacity-60"
          >
            {busyMethod === 'google' ? (
              <Loader2 size={18} className="animate-spin text-blue-600" />
            ) : (
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
              </svg>
            )}
            <span>Continue with Google</span>
          </button>

          <button
            type="button"
            onClick={handleFacebook}
            disabled={busyMethod !== null}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[#1877F2] hover:bg-[#166fe5] text-white font-bold text-sm flex items-center justify-center gap-3 shadow-sm transition-all cursor-pointer disabled:opacity-60"
          >
            {busyMethod === 'facebook' ? (
              <Loader2 size={18} className="animate-spin text-white" />
            ) : (
              <svg className="w-5 h-5 fill-white shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.412c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073Z" />
              </svg>
            )}
            <span>Continue with Facebook</span>
          </button>
        </div>

        {!currentGuestSession && (
          <>
            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Or Play Immediately
              </span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>

            <form onSubmit={handleGuest} className="space-y-2.5">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={guestName}
                  maxLength={20}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Player name (optional)"
                  aria-label="Guest player name"
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setGuestName(generateUniqueGuestName())}
                  className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                  title="Generate random snake name"
                  aria-label="Generate random player name"
                >
                  <Dices size={18} />
                </button>
              </div>

              <button
                type="submit"
                disabled={busyMethod !== null}
                className="w-full min-h-[48px] px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-60"
              >
                {busyMethod === 'guest' ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <UserCheck size={18} />
                )}
                <span>Continue as Guest</span>
              </button>
            </form>
          </>
        )}

        <div className="mt-5 flex items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <Shield size={13} className="text-emerald-500 shrink-0" />
          <span>Scores &amp; stage records are server-verified against tampering.</span>
          <Sparkles size={13} className="text-amber-500 shrink-0" />
        </div>
      </div>
    </div>
  );
};
