import { useEffect, useState, type FormEvent } from 'react';
import { RefreshCw, X } from 'lucide-react';
import type { SyncStatus, SyncUser } from './sync';

export interface SyncModalProps {
  configured: boolean;
  user: SyncUser | null;
  status: SyncStatus;
  error: string;
  lastSyncedAt: number | null;
  isOnline: boolean;
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (email: string, password: string) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}

function formatRelativeTime(ts: number | null): string {
  if (!ts) return 'not synced yet';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 15) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(ts).toLocaleDateString();
}

export function SyncModal({
  configured,
  user,
  status,
  error,
  lastSyncedAt,
  isOnline,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onSyncNow,
  onSignOut,
  onClose,
}: SyncModalProps) {
  const [entered, setEntered] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const handleClose = () => {
    if (isClosing) return;
    setIsClosing(true);
    window.setTimeout(onClose, 200);
  };

  const handleGoogle = async () => {
    setLocalError('');
    setBusy(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || password.length < 6) {
      setLocalError('Enter a valid email and a password of at least 6 characters.');
      return;
    }
    setLocalError('');
    setBusy(true);
    try {
      if (authMode === 'signin') await onEmailSignIn(cleanEmail, password);
      else await onEmailSignUp(cleanEmail, password);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const visible = entered && !isClosing;
  const activeError = localError || error;
  const initial = (user?.displayName || user?.email || 'U').slice(0, 1).toUpperCase();

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 transition-opacity duration-200 ease-out sm:items-center sm:p-6 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        className={`flex max-h-[88dvh] w-full max-w-sm flex-col overflow-hidden rounded-3xl border border-white/[0.1] bg-[#18191C] shadow-2xl transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-3 scale-[0.97]'
        }`}
      >
        {/* Header — plain crisp title, zero icon clutter */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#F3F3F3]">
            Cloud Sync
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-lg text-[#75757C] transition-colors hover:bg-white/[0.07] hover:text-[#F3F3F3]"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body — flat hairlined hierarchy, zero nested cards */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {!configured ? (
            <div className="px-5 py-5 text-xs leading-relaxed text-[#A1A1AA]">
              <p className="font-medium text-[#F3F3F3]">Firebase is not configured yet</p>
              <p className="mt-1.5 text-[#8E8E93]">
                Add <code className="text-[#D5D5D8]">VITE_FIREBASE_*</code> in{' '}
                <code className="text-[#D5D5D8]">.env.local</code> or Cloudflare Pages environment
                variables to enable account sync.
              </p>
            </div>
          ) : user ? (
            <div>
              {/* Account Identity directly on surface */}
              <div className="flex items-center gap-3.5 px-5 py-5">
                {user.photoURL && user.photoURL.startsWith('https://') ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/[0.09] text-sm font-semibold text-[#F3F3F3]">
                    {initial}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  {user.displayName && (
                    <p className="truncate text-sm font-medium text-[#F3F3F3]">
                      {user.displayName}
                    </p>
                  )}
                  <p className="truncate text-xs text-[#8E8E93]">{user.email}</p>
                </div>
              </div>

              {/* Single quiet status row */}
              <div className="flex items-center justify-between border-t border-white/[0.07] px-5 py-3.5 text-xs">
                <span className="text-[#75757C]">Status</span>
                <span
                  className={`tabular-nums ${
                    !isOnline
                      ? 'text-[#E5C687]'
                      : status === 'syncing'
                        ? 'text-[#9EC5E5]'
                        : status === 'error'
                          ? 'text-[#E8A69E]'
                          : 'text-[#A3C9A8]'
                  }`}
                >
                  {!isOnline
                    ? 'Offline, saved locally'
                    : status === 'syncing'
                      ? 'Syncing…'
                      : status === 'error'
                        ? 'Sync failed'
                        : `Synced ${formatRelativeTime(lastSyncedAt)}`}
                </span>
              </div>

              {activeError && (
                <p className="border-t border-white/[0.07] px-5 py-3 text-xs text-[#E8A69E]">
                  {activeError}
                </p>
              )}

              {/* Quiet horizontal footer actions */}
              <div className="flex items-center justify-between gap-3 border-t border-white/[0.07] px-5 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onSignOut();
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="text-xs text-[#8E8E93] transition-colors hover:text-[#F3F3F3]"
                >
                  Sign out
                </button>

                <button
                  type="button"
                  disabled={!isOnline || status === 'syncing'}
                  onClick={() => void onSyncNow()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#F3F3F3] px-4 text-xs font-semibold text-[#121214] transition-opacity hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <RefreshCw size={13} className={status === 'syncing' ? 'animate-spin' : ''} />
                  <span>{status === 'syncing' ? 'Syncing…' : 'Sync now'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4 px-5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <p className="text-xs leading-relaxed text-[#8E8E93]">
                Sync your decks and study progress across phone and laptop. Your local data stays
                intact and works offline.
              </p>

              {!isOnline && (
                <p className="text-xs text-[#E5C687]">
                  Connect to the internet to sign in.
                </p>
              )}

              {/* Google Sign-In */}
              <button
                type="button"
                disabled={busy || !isOnline}
                onClick={handleGoogle}
                className="flex h-10 w-full items-center justify-center gap-2.5 rounded-xl bg-[#F3F3F3] text-xs font-semibold text-[#121214] transition-opacity hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-white/[0.07]" />
                <span className="text-[11px] text-[#5C5C63]">or</span>
                <div className="h-px flex-1 bg-white/[0.07]" />
              </div>

              {/* Email & Password Form */}
              <form onSubmit={handleEmailSubmit} className="space-y-2.5">
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#121316] px-3.5 py-2.5 text-sm text-[#F3F3F3] outline-none placeholder:text-[#5C5C63] focus:border-white/25"
                />
                <input
                  type="password"
                  autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (min. 6 chars)"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#121316] px-3.5 py-2.5 text-sm text-[#F3F3F3] outline-none placeholder:text-[#5C5C63] focus:border-white/25"
                />

                {activeError && <p className="text-xs text-[#E8A69E]">{activeError}</p>}

                <button
                  type="submit"
                  disabled={busy || !isOnline || !email.trim() || password.length < 6}
                  className="flex h-10 w-full items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.06] text-xs font-medium text-[#F3F3F3] transition-colors hover:bg-white/[0.11] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  {busy
                    ? 'Please wait…'
                    : authMode === 'signin'
                      ? 'Sign in with email'
                      : 'Create account'}
                </button>
              </form>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setLocalError('');
                    setAuthMode((m) => (m === 'signin' ? 'signup' : 'signin'));
                  }}
                  className="text-xs text-[#8E8E93] transition-colors hover:text-[#F3F3F3]"
                >
                  {authMode === 'signin'
                    ? 'New here? Create an account'
                    : 'Already have an account? Sign in'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
