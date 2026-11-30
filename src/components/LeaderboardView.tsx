import React, { useEffect, useState } from 'react';
import {
  Trophy,
  Users,
  Calendar,
  Globe,
  Crosshair,
  Loader2,
  AlertCircle,
  UserPlus,
  Copy,
  Check,
  ChevronLeft,
  Flame
} from 'lucide-react';
import { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { DEFAULT_AVATAR_URL } from '../services/avatarAssets';
import { getLeaderboardSortScore } from '../services/playerDomain';
import {
  addFriendByCode,
  fetchNextLeaderboardPage,
  fetchPlayerGlobalRank,
  subscribeLeaderboard
} from '../services/playerService';
import { LeaderboardTab, PlayerPublic, PlayerSessionProfile } from '../types/player';

interface LeaderboardViewProps {
  session: PlayerSessionProfile;
  onSessionUpdated: (next: PlayerSessionProfile) => void;
  onBackHome: () => void;
}

const TABS: Array<{ id: LeaderboardTab; label: string; Icon: React.FC<{ size?: number }> }> = [
  { id: 'global', label: 'Global', Icon: Globe },
  { id: 'weekly', label: 'Weekly', Icon: Calendar },
  { id: 'monthly', label: 'Monthly', Icon: Calendar },
  { id: 'all_time', label: 'All Time', Icon: Trophy },
  { id: 'friends', label: 'Friends', Icon: Users }
];

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  session,
  onSessionUpdated,
  onBackHome
}) => {
  const [activeTab, setActiveTab] = useState<LeaderboardTab>('global');
  const [entries, setEntries] = useState<PlayerPublic[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);

  const [myRank, setMyRank] = useState<number | null>(null);
  const [findingRank, setFindingRank] = useState<boolean>(false);
  const [highlightMe, setHighlightMe] = useState<boolean>(false);

  const [friendCodeInput, setFriendCodeInput] = useState<string>('');
  const [friendBusy, setFriendBusy] = useState<boolean>(false);
  const [friendMsg, setFriendMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  useEffect(() => {
    setLoading(true);
    setErrorMsg(null);
    setCursor(null);
    setHasMore(false);

    const unsub = subscribeLeaderboard(
      activeTab,
      20,
      session,
      (res) => {
        setEntries(res.entries);
        setHasMore(res.hasMore);
        setCursor(res.lastCursor);
        setLoading(false);
      },
      (err) => {
        setErrorMsg(err.message || 'Unable to load live leaderboard right now.');
        setLoading(false);
      }
    );

    return () => unsub();
  }, [activeTab, session.publicProfile.uid, session.privateData.friendUids.length]);

  const handleLoadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await fetchNextLeaderboardPage(activeTab, cursor, 20);
      setEntries((prev) => {
        const seen = new Set(prev.map((p) => p.uid));
        return [...prev, ...next.entries.filter((p) => !seen.has(p.uid))];
      });
      setHasMore(next.hasMore);
      setCursor(next.lastCursor);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load next page.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleFindMyRank = async () => {
    setFindingRank(true);
    try {
      const r = await fetchPlayerGlobalRank(session.publicProfile.totalScore);
      setMyRank(r);
      setHighlightMe(true);
      const myRow = document.getElementById(`lb-row-${session.publicProfile.uid}`);
      if (myRow) {
        myRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setTimeout(() => setHighlightMe(false), 2400);
    } finally {
      setFindingRank(false);
    }
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    setFriendMsg(null);
    setFriendBusy(true);
    try {
      const res = await addFriendByCode(session, friendCodeInput);
      onSessionUpdated(res.session);
      setFriendCodeInput('');
      setFriendMsg({ ok: true, text: `Added ${res.addedPlayer.displayName} to your Friends list!` });
    } catch (err: unknown) {
      setFriendMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not add friend.'
      });
    } finally {
      setFriendBusy(false);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(session.publicProfile.friendCode).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const scoreForRow = (entry: PlayerPublic) => getLeaderboardSortScore(entry, activeTab);

  return (
    <div className="w-full max-w-4xl mx-auto px-3 sm:px-5 py-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onBackHome}
          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <ChevronLeft size={16} />
          <span>Home Dashboard</span>
        </button>

        <button
          onClick={handleFindMyRank}
          disabled={findingRank}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
        >
          {findingRank ? <Loader2 size={15} className="animate-spin" /> : <Crosshair size={15} />}
          <span>{myRank ? `My Global Rank: #${myRank}` : 'Find My Rank'}</span>
        </button>
      </div>

      {/* Category Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 whitespace-nowrap border transition-colors cursor-pointer ${
                active
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Friends Add Bar when on Friends Tab */}
      {activeTab === 'friends' && (
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              Your Friend Code:
              <strong className="ml-2 font-mono text-slate-900 dark:text-white">
                {session.publicProfile.friendCode}
              </strong>
            </span>
            <button
              onClick={handleCopyCode}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {copiedCode ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
              <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
            </button>
          </div>

          <form onSubmit={handleAddFriend} className="flex items-center gap-2">
            <input
              type="text"
              value={friendCodeInput}
              onChange={(e) => setFriendCodeInput(e.target.value)}
              placeholder="Enter Friend Code (e.g. SP-4A9F2C)"
              className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={friendBusy || !friendCodeInput.trim()}
              className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {friendBusy ? <Loader2 size={15} className="animate-spin" /> : <UserPlus size={15} />}
              <span>Add Friend</span>
            </button>
          </form>

          {friendMsg && (
            <div
              className={`text-xs font-semibold ${
                friendMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {friendMsg.text}
            </div>
          )}
        </div>
      )}

      {/* Your Position Summary Bar */}
      <div
        className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-all ${
          highlightMe
            ? 'bg-blue-600 text-white border-blue-400 ring-4 ring-blue-400/30'
            : 'bg-blue-500/10 border-blue-500/30 text-slate-900 dark:text-slate-100'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={session.publicProfile.avatarUrl || DEFAULT_AVATAR_URL}
            alt={session.publicProfile.displayName}
            referrerPolicy="no-referrer"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = DEFAULT_AVATAR_URL;
            }}
            className="w-10 h-10 rounded-xl object-cover shrink-0 border border-white/20"
          />
          <div className="min-w-0">
            <div className="text-xs font-extrabold truncate">
              {session.publicProfile.displayName} (You)
            </div>
            <div className="text-[11px] opacity-80 font-mono tabular-nums">
              Stage {session.publicProfile.highestStageCompleted}/2000 · Best {session.publicProfile.highestCombo}x Combo
            </div>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-xs font-mono font-extrabold tabular-nums">
            {scoreForRow(session.publicProfile).toLocaleString()} pts
          </div>
          <div className="text-[11px] font-mono opacity-80">
            {session.isCloudBacked ? (myRank ? `Global #${myRank}` : 'Verified Account') : 'Local Guest'}
          </div>
        </div>
      </div>

      {/* Live Rankings List */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400 text-xs">
            <Loader2 size={26} className="animate-spin text-blue-500" />
            <span>Loading live verified rankings...</span>
          </div>
        ) : errorMsg ? (
          <div className="py-14 px-6 flex flex-col items-center justify-center gap-2 text-center">
            <AlertCircle size={28} className="text-rose-500" />
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Leaderboard Unavailable
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
              {errorMsg}
            </p>
          </div>
        ) : entries.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <Trophy size={30} className="mx-auto text-amber-500 opacity-75" />
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
              No Ranked Runs Yet in This View
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Complete a verified puzzle stage to claim #1! Only genuine player accounts appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {entries.map((player, index) => {
              const rankNum = index + 1;
              const isMe = player.uid === session.publicProfile.uid;
              const rowScore = scoreForRow(player);
              const medal =
                rankNum === 1 ? '🥇' : rankNum === 2 ? '🥈' : rankNum === 3 ? '🥉' : `#${rankNum}`;

              return (
                <div
                  key={player.uid}
                  id={`lb-row-${player.uid}`}
                  className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors ${
                    isMe
                      ? 'bg-blue-500/10 dark:bg-blue-500/15'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 text-center font-mono font-extrabold text-sm shrink-0 ${
                        rankNum <= 3 ? 'text-lg' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {medal}
                    </div>
                    <img
                      src={player.avatarUrl || DEFAULT_AVATAR_URL}
                      alt={player.displayName}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = DEFAULT_AVATAR_URL;
                      }}
                      className="w-10 h-10 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {player.displayName}
                        </span>
                        {isMe && (
                          <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-blue-600 text-white">
                            You
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        <span>Lv.{player.level}</span>
                        <span>·</span>
                        <span>Stage {player.highestStageCompleted}/2000</span>
                        <span className="hidden sm:inline">·</span>
                        <span className="hidden sm:inline-flex items-center gap-0.5 text-orange-500">
                          <Flame size={11} />
                          {player.highestCombo}x
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-blue-600 dark:text-blue-400">
                      {rowScore.toLocaleString()}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 uppercase">
                      {player.rankTitle}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {hasMore && (
          <div className="p-3 border-t border-slate-100 dark:border-slate-800 text-center">
            <button
              onClick={handleLoadMore}
              disabled={loadingMore}
              className="min-h-[44px] px-6 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-extrabold text-slate-800 dark:text-slate-100 cursor-pointer disabled:opacity-60"
            >
              {loadingMore ? 'Loading more...' : 'Load Next 20 Players'}
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
