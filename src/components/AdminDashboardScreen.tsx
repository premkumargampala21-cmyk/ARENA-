import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Edit3,
  ImageOff,
  Loader2,
  Lock,
  Mic,
  RefreshCw,
  ShieldAlert,
  Trophy,
  Upload,
  Users,
} from 'lucide-react';
import { auth } from '../firebase/client';
import {
  CloudPlayerRecord,
  CloudScoreRecord,
  adminModeratePlayer,
  adminSaveSiteBranding,
  fetchAdminDashboardData,
  uploadCompressedAssetToStorage,
} from '../firebase/service';
import { DEFAULT_PILOT_AVATAR_URL } from '../game/config';
import {
  sanitizeHttpsUrl,
  sanitizeSafeImageSrc,
  sanitizeTextInput,
} from '../game/sanitize';
import { SiteBrandingConfig } from '../game/types';
import {
  DIALOGUE_STYLE_META,
  DIALOGUE_STYLE_ORDER,
} from '../voice/dialogueCatalog';
import { DialogueStyleId, VoiceLanguage, VoicePackId } from '../voice/types';
import { VOICE_PACK_META, VOICE_PACK_ORDER } from '../voice/voiceRules';

interface AdminDashboardScreenProps {
  isAdmin: boolean;
  adminUid: string | null;
  adminEmail: string | null;
  currentBranding: SiteBrandingConfig;
  onSignInGoogle: () => Promise<void>;
  onBrandingUpdated: (next: SiteBrandingConfig) => void;
  onBack: () => void;
}

export const AdminDashboardScreen: React.FC<AdminDashboardScreenProps> = ({
  isAdmin,
  adminUid,
  adminEmail,
  currentBranding,
  onSignInGoogle,
  onBrandingUpdated,
  onBack,
}) => {
  const [loading, setLoading] = useState(false);
  const [players, setPlayers] = useState<CloudPlayerRecord[]>([]);
  const [recentScores, setRecentScores] = useState<CloudScoreRecord[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [editNameVal, setEditNameVal] = useState('');

  const [collegeName, setCollegeName] = useState(currentBranding.collegeName);
  const [officialLogoURL, setOfficialLogoURL] = useState(
    currentBranding.officialLogoURL,
  );
  const [campusBgURL, setCampusBgURL] = useState(currentBranding.campusBgURL);
  const [gameLogoURL, setGameLogoURL] = useState(currentBranding.gameLogoURL);
  const [uploadingAsset, setUploadingAsset] = useState<string | null>(null);
  const [voiceManifest, setVoiceManifest] = useState<{
    elevenLabsConfigured: boolean;
    packs: Record<
      VoicePackId,
      {
        name: string;
        envVarName: string;
        hasCustomVoiceId: boolean;
        mp3CountTe: number;
        mp3CountTeEn: number;
      }
    >;
  } | null>(null);
  const [genPack, setGenPack] = useState<VoicePackId>('mass_legend');
  const [genStyle, setGenStyle] = useState<DialogueStyleId>('mass_hero');
  const [genLang, setGenLang] = useState<VoiceLanguage>('te');
  const [generatingAssets, setGeneratingAssets] = useState(false);

  const loadVoiceManifest = async () => {
    try {
      const user = auth.currentUser;
      if (!user) return;
      const idToken = await user.getIdToken();
      const res = await fetch('/api/admin/voice/manifest', {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });
      if (res.ok) {
        setVoiceManifest(await res.json());
      }
    } catch {
      // Ignore manifest load errors
    }
  };

  const handleGenerateVoicePack = async () => {
    const user = auth.currentUser;
    if (!user) {
      setStatusMessage('Sign in with your Admin Google account first.');
      return;
    }
    setGeneratingAssets(true);
    setStatusMessage(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/admin/voice/generate-assets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          voicePack: genPack,
          style: genStyle,
          language: genLang,
          limit: 16,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        engine?: string;
        generatedCount?: number;
        skippedCount?: number;
        failedCount?: number;
        manifest?: typeof voiceManifest;
      };
      if (!res.ok) {
        setStatusMessage(json.error || 'Voice asset generation failed.');
      } else {
        if (json.manifest) setVoiceManifest(json.manifest);
        setStatusMessage(
          `Voice pack batch complete (${json.engine}): ${json.generatedCount ?? 0} generated, ${json.skippedCount ?? 0} already cached${json.failedCount ? `, ${json.failedCount} skipped` : ''}.`,
        );
      }
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Unable to generate voice pack.',
      );
    } finally {
      setGeneratingAssets(false);
    }
  };

  const loadData = async () => {
    if (!isAdmin) return;
    setLoading(true);
    setStatusMessage(null);
    try {
      const data = await fetchAdminDashboardData();
      setPlayers(data.players);
      setRecentScores(data.recentScores);
      await loadVoiceManifest();
    } catch (err) {
      setStatusMessage(
        err instanceof Error
          ? err.message
          : 'Failed to load admin analytics.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadData();
    }
  }, [isAdmin]);

  const handleUploadBrandingAsset = async (
    kind: 'logo' | 'bg' | 'gamelogo',
    file: File,
  ) => {
    if (!file.type.startsWith('image/')) return;
    setUploadingAsset(kind);
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result);
      const maxDim = kind === 'bg' ? 1280 : 384;
      const uploadedUrl = await uploadCompressedAssetToStorage(
        `branding/${kind}_${Date.now()}.jpg`,
        dataUrl,
        maxDim,
        0.85,
      );
      if (uploadedUrl) {
        if (kind === 'logo') setOfficialLogoURL(uploadedUrl);
        if (kind === 'bg') setCampusBgURL(uploadedUrl);
        if (kind === 'gamelogo') setGameLogoURL(uploadedUrl);
        setStatusMessage('Asset uploaded! Click Save Global Branding to publish.');
      } else {
        setStatusMessage(
          'Firebase Storage upload unavailable — paste an HTTPS image URL or configure Storage rules.',
        );
      }
      setUploadingAsset(null);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBranding = async () => {
    if (!adminUid) return;
    const next: SiteBrandingConfig = {
      collegeName: sanitizeTextInput(collegeName, 60) || 'SKYFACE SAGA',
      officialLogoURL: sanitizeHttpsUrl(officialLogoURL, 500),
      campusBgURL: sanitizeHttpsUrl(campusBgURL, 500),
      gameLogoURL: sanitizeHttpsUrl(gameLogoURL, 500),
    };
    await adminSaveSiteBranding(adminUid, next);
    onBrandingUpdated(next);
    setStatusMessage('Global SKYFACE SAGA branding saved for all players.');
  };

  const totalPlayers = players.length;
  const totalGames = players.reduce((acc, p) => acc + p.totalGames, 0);
  const highestScore = players.reduce(
    (max, p) => Math.max(max, p.bestScore),
    0,
  );

  return (
    <div
      data-testid="admin-dashboard-screen"
      className="absolute inset-0 z-30 flex flex-col bg-[#050C1B]/96 overflow-y-auto vsm-scroll p-4 sm:p-6"
    >
      <div className="max-w-5xl w-full mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#38BDF8]/25 pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="px-3 py-2 rounded-xl bg-[#0F2147] hover:bg-[#17326A] border border-[#38BDF8]/35 text-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-[#F5B700]" />
                <span>SKYFACE SAGA Admin Dashboard</span>
              </h1>
              <p className="text-xs text-slate-400">
                Protected moderation, analytics, and global SKYFACE SAGA branding
              </p>
            </div>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl bg-[#0EA5E9]/20 hover:bg-[#0EA5E9]/30 border border-[#38BDF8]/45 text-[#38BDF8] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              <span>Refresh Live Data</span>
            </button>
          )}
        </div>

        {/* Access Gate for Non-Admins */}
        {!isAdmin ? (
          <div className="arcade-card rounded-2xl p-8 text-center max-w-lg mx-auto my-8">
            <Lock className="w-10 h-10 mx-auto text-[#F5B700]" />
            <h2 className="mt-3 font-display text-xl font-bold text-white">
              Administrator Authentication Required
            </h2>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              This dashboard is protected by Firebase Authentication and
              Firestore admin security rules. Sign in with an authorized SKYFACE
              SAGA admin Google account to access moderation and global
              branding.
            </p>
            {adminEmail && (
              <p className="mt-2 text-xs text-rose-300">
                Signed in as {adminEmail} (not in admin role).
              </p>
            )}
            <button
              type="button"
              data-testid="admin-google-signin-btn"
              onClick={() => onSignInGoogle().catch(() => {})}
              className="mt-5 px-6 py-3 rounded-xl bg-[#F5B700] hover:bg-[#FFD24C] text-[#050C1B] font-display font-extrabold text-sm cursor-pointer"
            >
              Sign in with Admin Google Account
            </button>
          </div>
        ) : (
          <>
            {statusMessage && (
              <div className="px-4 py-2.5 rounded-xl bg-[#0EA5E9]/15 border border-[#38BDF8]/45 text-xs font-semibold text-[#BAE6FD]">
                {statusMessage}
              </div>
            )}

            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="arcade-card rounded-xl p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Total Registered Players</span>
                  <Users className="w-4 h-4 text-[#38BDF8]" />
                </div>
                <div className="mt-2 font-mono-score text-3xl font-extrabold text-white">
                  {totalPlayers}
                </div>
              </div>

              <div className="arcade-card rounded-xl p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Total Games Played</span>
                  <RefreshCw className="w-4 h-4 text-[#F5B700]" />
                </div>
                <div className="mt-2 font-mono-score text-3xl font-extrabold text-white">
                  {totalGames}
                </div>
              </div>

              <div className="arcade-card rounded-xl p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Global Highest Score</span>
                  <Trophy className="w-4 h-4 text-[#F5B700]" />
                </div>
                <div className="mt-2 font-mono-score text-3xl font-extrabold text-[#FFD24C]">
                  {highestScore}
                </div>
              </div>
            </div>

            {/* Admin-Only ElevenLabs Telugu MP3 Dialogue Asset Generator */}
            <div
              data-testid="admin-voice-generator"
              className="arcade-card rounded-2xl p-5 space-y-4 border border-[#F5B700]/35"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-[#F5B700] flex items-center gap-2">
                    <Mic className="w-4 h-4" />
                    <span>ElevenLabs Telugu MP3 Voice Asset Generator</span>
                  </h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Pre-generate fixed MP3 recordings on the server before gameplay so players experience zero-lag audio with zero runtime API calls.
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                    voiceManifest?.elevenLabsConfigured
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                      : 'bg-amber-500/15 text-amber-200 border border-amber-400/40'
                  }`}
                >
                  {voiceManifest?.elevenLabsConfigured
                    ? 'ElevenLabs Connected'
                    : 'Set ELEVENLABS_API_KEY in Secrets'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {VOICE_PACK_ORDER.map((pId) => {
                  const meta = VOICE_PACK_META[pId];
                  const stats = voiceManifest?.packs?.[pId];
                  return (
                    <div
                      key={pId}
                      className="rounded-xl bg-[#1D1714] border border-white/10 p-3 text-xs space-y-1"
                    >
                      <div className="font-bold text-white">{meta.name}</div>
                      <div className="text-[10px] font-mono-score text-[#38BDF8]">
                        {stats
                          ? `${stats.mp3CountTe} Telugu · ${stats.mp3CountTeEn} Tenglish cached`
                          : 'Loading counts…'}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {stats?.hasCustomVoiceId
                          ? 'Custom Voice ID active'
                          : `Secret: ${meta.envVarName}`}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-end gap-3 pt-1">
                <label className="text-xs text-slate-300 flex flex-col gap-1">
                  <span className="font-semibold">Voice Pack</span>
                  <select
                    value={genPack}
                    onChange={(e) => setGenPack(e.target.value as VoicePackId)}
                    className="px-3 py-2 rounded-lg bg-[#1D1714] border border-white/15 text-white text-xs"
                  >
                    {VOICE_PACK_ORDER.map((pId) => (
                      <option key={pId} value={pId}>
                        {VOICE_PACK_META[pId].name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs text-slate-300 flex flex-col gap-1">
                  <span className="font-semibold">Dialogue Style</span>
                  <select
                    value={genStyle}
                    onChange={(e) => setGenStyle(e.target.value as DialogueStyleId)}
                    className="px-3 py-2 rounded-lg bg-[#1D1714] border border-white/15 text-white text-xs"
                  >
                    {DIALOGUE_STYLE_ORDER.map((sId) => (
                      <option key={sId} value={sId}>
                        {DIALOGUE_STYLE_META[sId].name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs text-slate-300 flex flex-col gap-1">
                  <span className="font-semibold">Language</span>
                  <select
                    value={genLang}
                    onChange={(e) => setGenLang(e.target.value as VoiceLanguage)}
                    className="px-3 py-2 rounded-lg bg-[#1D1714] border border-white/15 text-white text-xs"
                  >
                    <option value="te">Pure Telugu</option>
                    <option value="te-en">Telugu + English</option>
                  </select>
                </label>

                <button
                  type="button"
                  data-testid="admin-generate-voice-btn"
                  disabled={generatingAssets}
                  onClick={handleGenerateVoicePack}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F5B700] to-[#FFD24C] hover:brightness-105 text-[#050C1B] font-display font-extrabold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {generatingAssets ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {generatingAssets
                      ? 'Generating MP3 Pack…'
                      : 'Generate Pre-Recorded Pack'}
                  </span>
                </button>
              </div>
            </div>

            {/* Global SKYFACE SAGA Branding Control */}
            <div className="arcade-card rounded-2xl p-5 space-y-4">
              <h2 className="font-display text-base font-bold text-[#F5B700]">
                Global SKYFACE SAGA Branding Assets
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    label: 'Official SKYFACE SAGA Emblem Logo',
                    kind: 'logo' as const,
                    val: officialLogoURL,
                    setVal: setOfficialLogoURL,
                  },
                  {
                    label: 'Official Sky Backdrop',
                    kind: 'bg' as const,
                    val: campusBgURL,
                    setVal: setCampusBgURL,
                  },
                  {
                    label: 'SKYFACE SAGA Title Wordmark',
                    kind: 'gamelogo' as const,
                    val: gameLogoURL,
                    setVal: setGameLogoURL,
                  },
                ].map((item) => (
                  <div
                    key={item.kind}
                    className="p-3 rounded-xl bg-[#1D1714] border border-white/10 space-y-2"
                  >
                    <div className="text-xs font-bold text-slate-200">
                      {item.label}
                    </div>
                    <input
                      type="url"
                      value={item.val}
                      onChange={(e) => item.setVal(e.target.value)}
                      placeholder="https://... (optional)"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#050C1B] border border-white/15 text-xs text-white"
                    />
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F2147] hover:bg-[#17326A] border border-[#38BDF8]/35 text-[11px] font-semibold text-[#38BDF8] cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {uploadingAsset === item.kind
                          ? 'Uploading...'
                          : 'Upload File'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadBrandingAsset(item.kind, f);
                        }}
                      />
                    </label>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  type="text"
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                  placeholder="Arcade Brand Name"
                  className="px-3 py-2 rounded-xl bg-[#050C1B] border border-white/15 text-xs text-white w-64"
                />
                <button
                  type="button"
                  onClick={handleSaveBranding}
                  className="px-4 py-2 rounded-xl bg-[#F5B700] hover:bg-[#FFD24C] text-[#050C1B] font-display font-bold text-xs cursor-pointer"
                >
                  Save Global Branding
                </button>
              </div>
            </div>

            {/* Player Moderation Table (Top Players) */}
            <div className="arcade-card rounded-2xl p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-white">
                Player Roster & Moderation (Top {Math.min(25, players.length)})
              </h2>
              {players.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No registered cloud players yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {players.slice(0, 25).map((p, idx) => (
                    <div
                      key={p.uid}
                      className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#1D1714] border border-white/10"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono-score text-xs text-slate-400 w-6">
                          #{idx + 1}
                        </span>
                        <img
                          src={sanitizeSafeImageSrc(p.photoURL) || DEFAULT_PILOT_AVATAR_URL}
                          alt={p.displayName}
                          className="w-8 h-8 rounded-full object-cover border border-[#38BDF8]/40"
                        />
                        <div className="min-w-0">
                          {editingUid === p.uid ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                maxLength={24}
                                value={editNameVal}
                                onChange={(e) => setEditNameVal(e.target.value)}
                                className="px-2 py-1 rounded bg-[#050C1B] border border-[#38BDF8] text-xs text-white"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  const cleaned = sanitizeTextInput(editNameVal, 24);
                                  if (cleaned.length < 2) return;
                                  await adminModeratePlayer({
                                    targetUid: p.uid,
                                    newDisplayName: cleaned,
                                  });
                                  setEditingUid(null);
                                  setStatusMessage(
                                    `Updated display name for ${p.uid}.`,
                                  );
                                  loadData();
                                }}
                                className="p-1 rounded bg-emerald-500 text-[#050C1B] cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="text-xs font-bold text-white truncate">
                              {p.displayName}
                            </div>
                          )}
                          <div className="text-[10px] text-slate-400 font-mono-score">
                            Best {p.bestScore} · {p.totalGames} games ·{' '}
                            {p.countryCode}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingUid(p.uid);
                            setEditNameVal(p.displayName);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#0F2147] hover:bg-[#17326A] border border-[#38BDF8]/30 text-[11px] font-semibold text-[#38BDF8] flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Rename</span>
                        </button>
                        {p.photoURL && (
                          <button
                            type="button"
                            onClick={async () => {
                              await adminModeratePlayer({
                                targetUid: p.uid,
                                clearPhoto: true,
                              });
                              setStatusMessage(
                                `Cleared profile photo for ${p.displayName}.`,
                              );
                              loadData();
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-[11px] font-semibold text-rose-200 flex items-center gap-1 cursor-pointer"
                          >
                            <ImageOff className="w-3 h-3" />
                            <span>Clear Photo</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Global Score Activity */}
            <div className="arcade-card rounded-2xl p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-white">
                Recent Verified Flight Activity
              </h2>
              {recentScores.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No verified flights logged yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {recentScores.slice(0, 12).map((s) => (
                    <div
                      key={s.scoreId}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#1D1714] border border-white/10 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          {s.displayName}
                        </div>
                        <div className="text-[10px] text-slate-400 capitalize">
                          {s.gameMode} · {s.difficulty} · {s.durationSeconds}s
                        </div>
                      </div>
                      <div className="font-mono-score text-sm font-extrabold text-[#FFD24C]">
                        {s.score} PTS
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
