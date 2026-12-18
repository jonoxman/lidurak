<!-- WAVE:1 -->
# Ticket T-90-feedback-20261217_235757-2: Remove Lobby "Local game" Section and All Frontend Milestone 1 Presets

## Context & Goal
The human requested:
> `Remove the "Local game" section in the lobby as well as all of the Milestone 1 presets; they are no longer needed.`

This Wave 1 frontend ticket removes the legacy `"Local game"` section from `LobbyPage.tsx` and removes **all Milestone 1 presets** across the frontend (`LobbyPage.tsx`, `GamePage.tsx`, `app.tsx`, `QaLobbyPresets.tsx` if any Milestone 1 presets appear there, and `frontend/src/api/client.ts`), while keeping the Milestone 2 multiplayer lobby tabs (`Quick Pairing`, `Lobby Pool`, `Create a Game`) and Milestone 2 multiplayer QA presets (`QaLobbyPresets.tsx`) intact.

> **STRICT SCOPE BOUNDARY:** Touch ONLY `frontend/**` files in this ticket so it executes safely in parallel with Wave 1 backend changes. NEVER touch `backend/**`, `README.md`, `ARCHITECTURE.md`, `agent-orchestration/`, or host scripts.

## Technical Implementation Details

1. **Remove the `"Local game"` Section from `LobbyPage.tsx`:**
   - Start by running `git status` and `git diff`.
   - In `frontend/src/pages/LobbyPage.tsx`, remove the entire `"Local game"` section/panel/collapsible block (including local hotseat player count selectors, seat type selectors, player name fields, local rule toggles, and the local game start handler/props).
   - If `frontend/src/app.tsx` passes local-game creation callbacks/state into `LobbyPage.tsx` that are no longer used anywhere else, remove that dead wiring cleanly.

2. **Remove All Milestone 1 Presets Across the Frontend (`LobbyPage.tsx`, `GamePage.tsx`, `QaLobbyPresets.tsx`, `app.tsx`, `client.ts`):**
   - In `frontend/src/pages/LobbyPage.tsx`: remove all Milestone 1 preset lists, cards, dropdowns, or buttons (e.g., Milestone 1 QA scenario triggers calling `fetchPresets` / `createPresetGame` / M1 `QA_PRESETS`).
   - In `frontend/src/pages/GamePage.tsx` (`[data-zone="sidebar-left"]`) and `frontend/src/app.tsx`: inspect the left sidebar and remove any Milestone 1 QA Scenario / preset trigger buttons or preset-loading callbacks (`onSelectPreset`, `onLoadPreset`, etc.) that launch Milestone 1 preset games. Keep the `"How to Play"` panel and any non-preset multiplayer/game controls in `[data-zone="sidebar-left"]` intact, preserving the CSS Grid 3-column zero-overlap layout.
   - In `frontend/src/components/lobby/QaLobbyPresets.tsx`: inspect all items rendered by `QaLobbyPresets.tsx`:
     - Keep Milestone 2 multiplayer QA presets (those calling `QaPresetRoutes` endpoints to seed open rooms in the Lobby Pool, quick-pairing scenarios, multiplayer rooms, etc.).
     - If any Milestone 1 local-game presets were included in `QaLobbyPresets.tsx`, remove only those Milestone 1 presets.
   - In `frontend/src/api/client.ts` (and `frontend/src/types.ts` if applicable): remove unused Milestone 1 preset API helpers, constants, and types (`fetchPresets`, `createPresetGame`, hardcoded M1 preset arrays, etc.), while keeping `checkHealth` / `fetchHealth` and any shared client types still used by `LobbyPage.tsx` or `GamePage.tsx`.
   - In `frontend/src/styles/lobby.css` (and `frontend/src/app.css` if applicable): remove orphaned CSS rules that exclusively styled the removed `"Local game"` section or Milestone 1 preset list, taking care not to alter `.m2-panel`, `.segmented`, `.segmented-option`, `QuickPairingTab`, `LobbyPoolTab`, `CreateInviteTab`, or Milestone 2 `QaLobbyPresets` styles.

3. **Update Frontend Test Suites:**
   - Update `frontend/src/__tests__/LobbyPage.test.tsx`, `frontend/src/pages/LobbyPage.test.tsx`, `frontend/src/__tests__/GamePage.test.tsx`, and `frontend/src/__tests__/app.test.tsx`:
     - Remove obsolete unit tests that tested the deleted `"Local game"` section or Milestone 1 presets.
     - Add explicit regression tests asserting:
       1. `LobbyPage` renders NO `"Local game"` heading, `<details>`, `<section>`, or local-game submit button.
       2. Neither `LobbyPage` nor `GamePage` (`[data-zone="sidebar-left"]`) renders any Milestone 1 preset buttons or Milestone 1 preset sections.
       3. `LobbyPage` continues to render the Milestone 2 tabs (`Quick Pairing`, `Lobby Pool`, `Create a Game`) and any Milestone 2 `QaLobbyPresets` cleanly once `/api/health` is ready.

## Mandatory Acceptance Criteria Checklist

- [ ] **Verbatim User Feedback (`ITEM-3a`, `ITEM-3b` — New #1):**
  > "1. Remove the "Local game" section in the lobby as well as all of the Milestone 1 presets; they are no longer needed."
- [ ] **End-to-End Frontend Wiring (`LobbyPage.tsx`, `GamePage.tsx`, `QaLobbyPresets.tsx`, `app.tsx`, `client.ts`):**
  - `frontend/src/pages/LobbyPage.tsx` no longer renders the `"Local game"` section or any local hotseat game creation controls.
  - `frontend/src/pages/LobbyPage.tsx`, `frontend/src/pages/GamePage.tsx` (`[data-zone="sidebar-left"]`), `frontend/src/components/lobby/QaLobbyPresets.tsx`, and `frontend/src/app.tsx` render zero Milestone 1 presets, and Milestone 1 preset client functions in `frontend/src/api/client.ts` are removed.
  - Milestone 2 multiplayer lobby tabs (`QuickPairingTab`, `LobbyPoolTab`, `CreateInviteTab`) and Milestone 2 multiplayer QA presets (`QaLobbyPresets.tsx` -> `QaPresetRoutes.scala`) remain wired and functional.
- [ ] **15-Second Live UI Testability Check:**
  - Opening `http://localhost:5173/` immediately shows the clean Milestone 2 Lobby without any `"Local game"` section and without any Milestone 1 presets (observable in <5 seconds on first load, and entering any room via `Create a Game` -> `Create room` shows zero Milestone 1 presets in `[data-zone="sidebar-left"]` of `GamePage.tsx`).
- [ ] **Automated Verification & Workflow Rules:**
  - Run `cd frontend && npm test -- --run` (and `cd frontend && npm run build`) and fix all test or TypeScript errors.
  - Never run `git commit`, `git checkout`, or `git branch`, and never edit `README.md` or `ARCHITECTURE.md`.
  - Write a concise implementation summary to `.reviews/agent_notes.md`, and as your final command run `echo "DONE" > .tickets/STATUS`.
