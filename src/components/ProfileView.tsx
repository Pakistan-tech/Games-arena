import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  Loader2,
  Award,
  ShieldCheck,
  UserCheck
} from 'lucide-react';
import {
  DEFAULT_AVATAR_URL,
  PRESET_AVATARS,
  compressUploadedAvatar
} from '../services/avatarAssets';
import { ACHIEVEMENTS_CATALOG, validateBio, validatePlayerName } from '../services/playerDomain';
import { updatePlayerProfileDetails } from '../services/playerService';
import { PlayerSessionProfile } from '../types/player';

interface ProfileViewProps {
  session: PlayerSessionProfile;
  globalRank: number | null;
  onSessionUpdated: (next: PlayerSessionProfile) => void;
  onOpenUpgradeAuth: () => void;
  onBackHome: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  session,
  globalRank,
  onSessionUpdated,
  onOpenUpgradeAuth,
  onBackHome
}) => {
  const pub = session.publicProfile;
  const priv = session.privateData;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState<string>(pub.displayName);
  const [avatarUrl, setAvatarUrl] = useState<string>(pub.avatarUrl || DEFAULT_AVATAR_URL);
  const [bio, setBio] = useState<string>(pub.bio || '');
  const [saving, setSaving] = useState<boolean>(false);
  const [uploadingPhoto, setUploadingPhoto] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMsg(null);
    setUploadingPhoto(true);
    try {
      const compressed = await compressUploadedAvatar(file);
      setAvatarUrl(compressed);
      setStatusMsg({ ok: true, text: 'Photo ready! Tap Save Profile to publish your new avatar.' });
    } catch (err: unknown) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not process selected photo.'
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    const nameCheck = validatePlayerName(displayName);
    if (!nameCheck.valid) {
      setStatusMsg({ ok: false, text: nameCheck.error || 'Invalid player name.' });
      return;
    }
    const bioCheck = validateBio(bio);
    if (!bioCheck.valid) {
      setStatusMsg({ ok: false, text: bioCheck.error || 'Invalid bio.' });
      return;
    }

    setSaving(true);
    try {
      const updated = await updatePlayerProfileDetails(session, {
        displayName: nameCheck.normalized,
        avatarUrl,
        bio: bioCheck.normalized
      });
      onSessionUpdated(updated);
      setDisplayName(updated.publicProfile.displayName);
      setStatusMsg({
        ok: true,
        text: 'Profile saved! Your name and avatar are synced across Home Dashboard & Leaderboard.'
      });
    } catch (err: unknown) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to save profile changes.'
      });
    } finally {
      setSaving(false);
    }
  };

  const unlockedSet = new Set(priv.achievements);

  return (
    <div className="w-full max-w-3xl mx-auto px-3 sm:px-5 py-4 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={onBackHome}
          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <ChevronLeft size={16} />
          <span>Home Dashboard</span>
        </button>

        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
          Friend Code: <strong className="text-slate-900 dark:text-slate-100">{pub.friendCode}</strong>
        </div>
      </div>

      {/* Guest Account Upgrade Callout */}
      {pub.authProvider === 'guest' && (
        <section className="rounded-2xl bg-gradient-to-r from-amber-500/15 to-orange-500/10 border border-amber-500/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldCheck size={20} className="text-amber-500 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                Playing as Guest ({pub.displayName})
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Link Google or Facebook anytime to protect all saved bombs, cleared stages, and scores. Zero data lost!
              </p>
            </div>
          </div>
          <button
            onClick={onOpenUpgradeAuth}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs whitespace-nowrap cursor-pointer"
          >
            Link Social Account
          </button>
        </section>
      )}

      {/* Edit Profile Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-5 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="relative w-24 h-24 rounded-3xl overflow-hidden border-2 border-blue-500 shadow-md shrink-0 bg-slate-900">
            <img
              src={avatarUrl || DEFAULT_AVATAR_URL}
              alt={displayName}
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = DEFAULT_AVATAR_URL;
              }}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="flex-1 text-center sm:text-left space-y-2">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                Customize Player Profile
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Lv. {pub.level} {pub.rankTitle} · {globalRank ? `Global Rank #${globalRank}` : 'Live Profile'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingPhoto}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                {uploadingPhoto ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}
                <span>Upload Phone Photo</span>
              </button>
            </div>
          </div>
        </div>

        {/* Preset Avatars Row */}
        <div>
          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">
            Or Choose a Snake Emblem Avatar
          </label>
          <div className="grid grid-cols-3 gap-2.5">
            {PRESET_AVATARS.map((preset) => {
              const selected = avatarUrl === preset.src;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setAvatarUrl(preset.src)}
                  className={`min-h-[56px] p-2 rounded-xl border flex items-center gap-2.5 text-left transition-all cursor-pointer ${
                    selected
                      ? 'border-blue-600 bg-blue-500/10 ring-2 ring-blue-500/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <img
                    src={preset.src}
                    alt={preset.label}
                    className="w-10 h-10 rounded-lg object-cover shrink-0"
                  />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="sp-display-name" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Player Name (3–20 characters)
            </label>
            <input
              id="sp-display-name"
              type="text"
              value={displayName}
              maxLength={20}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-semibold text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="sp-bio" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Short Bio ({bio.length}/160)
            </label>
            <textarea
              id="sp-bio"
              rows={2}
              value={bio}
              maxLength={160}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell leaderboard challengers your snake-taming motto..."
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 resize-none"
            />
          </div>
        </div>

        {statusMsg && (
          <div
            className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
              statusMsg.ok
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
            }`}
          >
            {statusMsg.ok && <CheckCircle2 size={15} className="shrink-0" />}
            <span>{statusMsg.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[48px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
        >
          {saving ? <Loader2 size={17} className="animate-spin" /> : <UserCheck size={17} />}
          <span>{saving ? 'Saving Profile...' : 'Save Profile'}</span>
        </button>
      </form>

      {/* Achievements Showcase */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Award size={18} className="text-amber-500" />
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              Achievements ({priv.achievements.length}/{ACHIEVEMENTS_CATALOG.length})
            </h3>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {ACHIEVEMENTS_CATALOG.map((ach) => {
            const isUnlocked = unlockedSet.has(ach.id);
            return (
              <div
                key={ach.id}
                className={`p-3 rounded-xl border flex items-start gap-3 transition-colors ${
                  isUnlocked
                    ? 'bg-amber-500/10 border-amber-500/35'
                    : 'bg-slate-50 dark:bg-slate-950/50 border-slate-200 dark:border-slate-800 opacity-60'
                }`}
              >
                <div className="text-2xl leading-none shrink-0">{ach.icon}</div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                    {ach.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {ach.description}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
