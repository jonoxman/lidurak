import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/preact';

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    checkServerHealth: vi.fn(async () => true),
  };
});

vi.mock('../api/sessionClient', () => ({
  getOrCreateSession: vi.fn(async () => ({
    playerId: 'guest-abcd1234',
    displayName: 'Guest-AB12',
    isGuest: true,
  })),
  updateGuestName: vi.fn(),
}));

vi.mock('../api/lobbyClient', () => ({
  fetchLobbyRooms: vi.fn(async () => []),
  connectLobbySocket: vi.fn(() => ({
    status: 'connected',
    close: vi.fn(),
  })),
  joinQuickPair: vi.fn(),
  cancelQuickPair: vi.fn(),
  joinRoom: vi.fn(),
  createRoom: vi.fn(),
  seedLobbyPreset: vi.fn(),
  createActiveMatchPreset: vi.fn(),
  createSpectatorMatchPreset: vi.fn(),
  triggerQaQuickPairOpponent: vi.fn(),
  launchQaSmallHandMatch: vi.fn(),
}));

import * as client from '../api/client';
import { LobbyPage } from '../pages/LobbyPage';

const checkServerHealth = client.checkServerHealth as unknown as ReturnType<typeof vi.fn>;

const M1_PRESET_LABELS = [
  'Table Collapse (Edge & Row)',
  'Active Surrender & Timer',
  '6-Card 10s & Actions',
  '14-Card Expand Box',
  '30-Card Compress & Part',
  '1-Card Hand (No Part)',
  'Fast Bots (75% Faster)',
];

describe('LobbyPage', () => {
  beforeEach(() => {
    checkServerHealth.mockReset();
    checkServerHealth.mockResolvedValue(true);
    window.history.replaceState(null, '', '/');
    window.location.hash = '';
  });

  it('renders no Local game section, heading, details or local-game submit button', () => {
    render(<LobbyPage initialServerReady />);

    expect(screen.queryByRole('heading', { name: /Local game/i })).toBeNull();
    expect(document.querySelector('.local-game-section')).toBeNull();
    expect(document.querySelector('details')).toBeNull();
    expect(document.querySelector('section[aria-label="Local game"]')).toBeNull();
    expect(screen.queryByLabelText('Players')).toBeNull();
    expect(screen.queryByTestId('transparent-mode-checkbox')).toBeNull();
    expect(screen.queryByTestId('dev-mode-checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Create Game$/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Creating/ })).toBeNull();
  });

  it('renders no Milestone 1 QA scenario panel or preset buttons', () => {
    render(<LobbyPage initialServerReady />);

    expect(screen.queryByTestId('qa-scenarios')).toBeNull();
    expect(document.querySelector('.qa-scenario-panel')).toBeNull();
    expect(document.querySelector('.qa-scenario-button')).toBeNull();
    expect(document.querySelectorAll('[data-preset]')).toHaveLength(0);
    for (const label of M1_PRESET_LABELS) {
      expect(screen.queryByRole('button', { name: label })).toBeNull();
    }
  });

  it('keeps the Milestone 2 tabs and Milestone 2 QA lobby presets', async () => {
    render(<LobbyPage initialServerReady />);

    expect(screen.getByRole('tab', { name: 'Quick Pairing' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Lobby Pool/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Create a Game' })).toBeTruthy();

    const presets = screen.getByTestId('qa-lobby-presets');
    expect(presets.textContent).toContain('Seed open lobby pool');
    expect(screen.getByTestId('qa-seed-lobby')).toBeTruthy();
    expect(screen.getByTestId('qa-invite-room')).toBeTruthy();
    expect(screen.getByTestId('qa-active-match')).toBeTruthy();
    expect(screen.getByTestId('qa-spectator-match')).toBeTruthy();
    expect(screen.getByTestId('qa-quick-pair-opponent')).toBeTruthy();
    expect(screen.getByTestId('qa-quick-pair-52-opponent')).toBeTruthy();
    expect(screen.getByTestId('qa-small-hand-match')).toBeTruthy();
    await waitFor(() => expect(checkServerHealth).not.toHaveBeenCalled());
  });

  it('shows the M2 lobby and presets after the health probe succeeds', async () => {
    checkServerHealth.mockResolvedValue(true);
    render(<LobbyPage />);

    await waitFor(() => expect(screen.getByTestId('m2-lobby')).toBeTruthy());
    expect(screen.getByTestId('qa-lobby-presets')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Local game/i })).toBeNull();
    expect(screen.queryByTestId('qa-scenarios')).toBeNull();
  });
});
