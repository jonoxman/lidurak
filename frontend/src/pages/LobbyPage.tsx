import { useEffect, useRef, useState } from 'preact/hooks';
import { checkServerHealth } from '../api/client';
import {
  cancelQuickPair,
  connectLobbySocket,
  fetchLobbyRooms,
  joinQuickPair,
  type LobbySocket,
} from '../api/lobbyClient';
import { getOrCreateSession } from '../api/sessionClient';
import { CreateInviteTab } from '../components/lobby/CreateInviteTab';
import { LobbyPoolTab } from '../components/lobby/LobbyPoolTab';
import { QaLobbyPresets } from '../components/lobby/QaLobbyPresets';
import { QuickPairingTab } from '../components/lobby/QuickPairingTab';
import { navigateToGame } from '../router/useRoute';
import type {
  GuestSession,
  LobbyRoomSummary,
  QuickPairRequest,
  QuickPairSearching,
  SocketStatus,
} from '../types/multiplayer';
import '../styles/table.css';
import '../styles/lobby.css';

/** How often an unready backend is re-probed before the lobby unlocks. */
const HEALTH_POLL_MS = 1000;

type LobbyTabId = 'quick' | 'pool' | 'invite';

const LOBBY_TABS: ReadonlyArray<{ id: LobbyTabId; label: string }> = [
  { id: 'quick', label: 'Quick Pairing' },
  { id: 'pool', label: 'Lobby Pool' },
  { id: 'invite', label: 'Create a Game' },
];

export interface LobbyPageProps {
  /**
   * Start with the lobby already unlocked, skipping the readiness probe. Used by
   * tests (and any caller that already knows the backend is up).
   */
  initialServerReady?: boolean;
}

/**
 * Opens a live M2 room at `/g/:gameId` through the History-API router, so the
 * URL matches the backend's `inviteUrl` and survives a direct reload. A repeat
 * call for the room already on screen never pushes a duplicate entry.
 */
function openGame(gameId: string): void {
  const target = `/g/${encodeURIComponent(gameId)}`;
  if (typeof window !== 'undefined' && window.location.pathname === target) return;
  navigateToGame(gameId);
}

/**
 * The homepage lobby.
 *
 * The M2 shell provides Quick Pairing, the live Lobby Pool, the invite
 * configurator and the Milestone 2 QA lobby presets.
 */
export function LobbyPage({ initialServerReady = false }: LobbyPageProps = {}) {
  const [serverReady, setServerReady] = useState(initialServerReady);

  // --- M2 identity, tabs and live lobby state -----------------------------
  // T-90-4 ITEM-2: the guest name is edited from the global `HeaderBar`, so the
  // page only hydrates the session for its API calls and the creator's seat.
  const [session, setSession] = useState<GuestSession | null>(null);
  const [tab, setTab] = useState<LobbyTabId>('quick');
  const [poolOpened, setPoolOpened] = useState(false);
  const [rooms, setRooms] = useState<LobbyRoomSummary[]>([]);
  const [poolStatus, setPoolStatus] = useState<SocketStatus | 'idle'>('idle');

  // --- Quick Pairing queue (owned here so it survives tab switches) --------
  const [searching, setSearching] = useState<QuickPairSearching | null>(null);
  const [quickPairPending, setQuickPairPending] = useState(false);
  const [quickPairError, setQuickPairError] = useState<string | null>(null);
  // Bumped by Cancel, a re-tile click or a match, so stale responses are inert.
  const quickPairAttempt = useRef(0);
  const quickPairPendingRef = useRef(false);
  const searchingRef = useRef<QuickPairSearching | null>(null);

  // Probe `GET /api/health` until the backend answers, then unlock the page so
  // a click can never land on a proxy 500 while the server is still booting.
  useEffect(() => {
    if (serverReady) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const probe = async () => {
      let ready = false;
      try {
        ready = await checkServerHealth();
      } catch {
        // An unreachable (or unmocked) health check simply is not ready yet.
        ready = false;
      }
      if (cancelled) return;
      if (ready) {
        setServerReady(true);
      } else {
        timer = setTimeout(probe, HEALTH_POLL_MS);
      }
    };

    void probe();
    return () => {
      cancelled = true;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [serverReady]);

  // Hydrate the guest session first, then the initial pool count. Both calls
  // fail silently: the page stays usable, and the live socket retries on its
  // own. Waiting for `serverReady` keeps cold loads from firing at a backend
  // that is still booting.
  useEffect(() => {
    if (!serverReady) return undefined;
    let cancelled = false;

    const hydrate = async () => {
      try {
        const hydrated = await getOrCreateSession();
        if (!cancelled) setSession(hydrated);
      } catch {
        // Session unavailable: `HeaderBar` keeps its generated Guest-XXXX.
      }

      // T-90-feedback ITEM-1b: only now may the lobby REST calls run. Racing
      // `/api/session` with `/api/lobby` on a cold visit let the backend mint
      // two guest cookies, so the name changed after a reload.
      try {
        const open = await fetchLobbyRooms();
        // A QA seed or the live socket may already have delivered fresher
        // rooms while this initial request was in flight; never clobber them.
        if (!cancelled) setRooms((current) => (current.length > 0 ? current : open));
      } catch {
        // The Lobby Pool tab hydrates again when it opens.
      }
    };

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, [serverReady]);

  // One `/ws/lobby` subscription for the whole lobby page: a waiting quick-pair
  // player receives `quickPairMatched` immediately, and the Lobby Pool stays
  // live no matter which tab is on screen.
  useEffect(() => {
    let cancelled = false;
    let socket: LobbySocket | null = null;

    const clearSearching = () => {
      quickPairAttempt.current += 1;
      quickPairPendingRef.current = false;
      searchingRef.current = null;
      setSearching(null);
      setQuickPairPending(false);
    };

    const navigateMatched = (gameId: string) => {
      // A Cancel (or an earlier navigation) already resolved this attempt.
      if (cancelled || searchingRef.current === null) return;
      clearSearching();
      if (typeof window === 'undefined' || window.location.pathname === '/') {
        openGame(gameId);
      }
    };

    try {
      socket = connectLobbySocket({
        onSnapshot: (next) => {
          if (!cancelled) setRooms(next);
        },
        onUpdated: (next) => {
          if (!cancelled) setRooms(next);
        },
        onQuickPairMatched: (gameId) => navigateMatched(gameId),
        // Legacy `matchFound` frame; the deferred queue uses `quickPairMatched`.
        onMatchFound: (gameId) => navigateMatched(gameId),
        onStatusChange: (status) => {
          if (!cancelled) setPoolStatus(status);
        },
      });
    } catch {
      // A browser without a WebSocket still gets the REST hydration.
    }

    return () => {
      cancelled = true;
      // Leaving the page invalidates any in-flight pairing response.
      quickPairAttempt.current += 1;
      socket?.close();
    };
  }, []);

  const beginQuickPair = async (preset: QuickPairRequest) => {
    if (quickPairPendingRef.current) return;
    const attemptId = ++quickPairAttempt.current;
    quickPairPendingRef.current = true;
    setQuickPairPending(true);
    setQuickPairError(null);

    try {
      // Clicking another tile while queued leaves the previous bucket first.
      if (searchingRef.current !== null) {
        searchingRef.current = null;
        setSearching(null);
        try {
          await cancelQuickPair();
        } catch {
          // The previous bucket may already be gone.
        }
        if (quickPairAttempt.current !== attemptId) return;
      }

      const result = await joinQuickPair(preset);
      if (quickPairAttempt.current !== attemptId) {
        // Cancelled while in flight: drop the queue entry that just landed.
        if (result.status === 'searching') void cancelQuickPair().catch(() => {});
        return;
      }

      if (result.status === 'matched') {
        searchingRef.current = null;
        setSearching(null);
        openGame(result.gameId);
      } else {
        searchingRef.current = result;
        setSearching(result);
      }
    } catch (reason) {
      if (quickPairAttempt.current === attemptId) {
        setQuickPairError(reason instanceof Error ? reason.message : String(reason));
      }
    } finally {
      if (quickPairAttempt.current === attemptId) {
        quickPairPendingRef.current = false;
        setQuickPairPending(false);
      }
    }
  };

  const cancelSearch = () => {
    quickPairAttempt.current += 1;
    quickPairPendingRef.current = false;
    searchingRef.current = null;
    setSearching(null);
    setQuickPairPending(false);
    setQuickPairError(null);
    void cancelQuickPair().catch(() => {
      // A failed cancel only means the queue entry was already gone.
    });
  };

  const selectTab = (next: LobbyTabId) => {
    setTab(next);
    // The pool panel mounts on first open; its rooms stay live through the
    // page-level socket even while another tab is visible.
    if (next === 'pool') setPoolOpened(true);
  };

  const handleSeeded = (seededRooms: LobbyRoomSummary[]) => {
    setRooms(seededRooms);
    setPoolOpened(true);
    setTab('pool');
  };

  const liveLabel =
    poolStatus === 'connected'
      ? 'Lobby live'
      : poolStatus === 'reconnecting'
        ? 'Reconnecting'
        : poolStatus === 'disconnected'
          ? 'Lobby offline'
          : 'Lobby idle';

  return (
    <section class="page lobby-page" aria-label="Lobby">
      {serverReady ? (
        <div class="m2-lobby" data-testid="m2-lobby">
          {/* T-90-4 ITEM-2: `HeaderBar` is the app's only header. The lobby
              keeps its tab row with the live-pool status beside it. */}
          <div class="m2-lobby-topline">
            <nav class="m2-lobby-tabs" role="tablist" aria-label="Lobby sections">
              {LOBBY_TABS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  role="tab"
                  class={`m2-lobby-tab${tab === entry.id ? ' active' : ''}`}
                  aria-selected={tab === entry.id}
                  onClick={() => selectTab(entry.id)}
                >
                  {entry.label}
                  {entry.id === 'pool' && rooms.length > 0 ? (
                    <span class="m2-tab-count">{rooms.length}</span>
                  ) : null}
                </button>
              ))}
            </nav>

            <span
              class="m2-lobby-indicator"
              data-status={poolStatus}
              data-testid="lobby-connection"
            >
              <span class="m2-lobby-indicator-dot" aria-hidden="true" />
              {liveLabel}
            </span>
          </div>

          {tab === 'quick' ? (
            <QuickPairingTab
              searching={searching}
              pending={quickPairPending}
              error={quickPairError}
              onSearch={(preset) => void beginQuickPair(preset)}
              onCancel={cancelSearch}
            />
          ) : null}
          {tab === 'invite' ? (
            <CreateInviteTab guestName={session?.displayName} onCreated={openGame} />
          ) : null}
          {poolOpened ? (
            <div class="m2-tab-panel" hidden={tab !== 'pool'}>
              <LobbyPoolTab
                rooms={rooms}
                onRoomsChange={setRooms}
                onJoin={openGame}
                onCreateRoom={() => setTab('invite')}
              />
            </div>
          ) : null}

          <QaLobbyPresets onSeeded={handleSeeded} onOpenGame={openGame} />
        </div>
      ) : (
        <div class="server-loading-page" data-testid="server-loading" role="status">
          <span
            class="lobby-loading-spinner"
            data-testid="lobby-loading-spinner"
            aria-hidden="true"
          />
          <p class="server-loading-message">Starting game server, please wait…</p>
        </div>
      )}
    </section>
  );
}
