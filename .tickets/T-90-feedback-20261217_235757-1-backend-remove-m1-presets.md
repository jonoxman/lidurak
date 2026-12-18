<!-- WAVE:1 -->
# Ticket T-90-feedback-20261217_235757-1: Remove Backend Milestone 1 Presets

## Context & Goal
The human requested removal of the legacy `"Local game"` lobby section and **all Milestone 1 presets**, which are no longer needed now that Milestone 2 multiplayer rooms, quick pairing, lobby pool, and Milestone 2 QA presets (`QaPresetRoutes`) are in place.

This Wave 1 backend ticket removes all Milestone 1 preset routes, preset builders, and preset listings from the Scala backend (`backend/src/main/scala/durak/server/GameRoutes.scala` and `backend/src/main/scala/durak/server/GameManager.scala`), while preserving `GET /api/health`, core `GameEngine`/`GameActor`/`RoomManager` functionality, `SessionRoutes`, `MultiplayerRoutes`, and Milestone 2's `QaPresetRoutes`.

> **STRICT SCOPE BOUNDARY:** Touch ONLY `backend/**` files in this ticket so it executes safely in parallel with Wave 1 frontend changes. NEVER touch `frontend/**`, `README.md`, `ARCHITECTURE.md`, `agent-orchestration/`, or host scripts.

## Technical Implementation Details

1. **Inspect Existing Preset Routes (`GameRoutes.scala`, `GameManager.scala`, `QaPresetRoutes.scala`, `Main.scala`):**
   - Start by running `git status` and `git diff`.
   - Inspect `backend/src/main/scala/durak/server/GameRoutes.scala` and `backend/src/main/scala/durak/server/GameManager.scala` to locate all Milestone 1 preset definitions, preset registry/catalog lists, and HTTP endpoints (such as `GET /api/presets`, `GET /api/games/presets`, `POST /api/presets/:id`, `POST /api/games/preset/:id`, or `POST /api/games/presets/:id`).
   - Also inspect `backend/src/main/scala/durak/http/QaPresetRoutes.scala` (`QaPresetRoutes.routes(sessions, rooms, quickPairing)` wired in `Main.scala`):
     - Keep all Milestone 2 multiplayer lobby/room QA presets in `QaPresetRoutes.scala` intact.
     - Only if any legacy Milestone 1 single-browser hotseat preset was copied into `QaPresetRoutes.scala`, remove that Milestone 1 preset while preserving all Milestone 2 multiplayer presets.

2. **Remove Milestone 1 Preset Endpoints & Factories:**
   - Delete all Milestone 1 preset HTTP route handlers, DTOs/encoders exclusively used for Milestone 1 presets, and Milestone 1 preset state builders from `GameRoutes.scala` and `GameManager.scala`.
   - **CRITICAL:** Do **NOT** remove `GET /api/health` (used by `LobbyPage.tsx` to detect server readiness), and do **NOT** break non-preset routes/actors tested by `GameActorSuite.scala`, `ThrowInClockSuite.scala`, `GameRoutesSuite.scala`, `MultiplayerRoutesSpec.scala`, or `SessionRoutesSpec.scala`.

3. **Update Backend Test Suites:**
   - Update `backend/src/test/scala/durak/server/PresetSuite.scala` (and any Milestone 1 preset assertions in `backend/src/test/scala/durak/server/GameRoutesSuite.scala` or `backend/src/test/scala/durak/MainSuite.scala`) to remove assertions expecting Milestone 1 presets to exist and replace them with regression tests verifying that legacy Milestone 1 preset endpoints return HTTP `404 NotFound`, while `GET /api/health` and Milestone 2 routes continue returning expected `200`/`201` responses.

## Mandatory Acceptance Criteria Checklist

- [ ] **Verbatim User Feedback (`ITEM-3c` — New #1):**
  > "1. Remove the "Local game" section in the lobby as well as all of the Milestone 1 presets; they are no longer needed."
- [ ] **Backend Wiring (`GameRoutes.scala`, `GameManager.scala`, `Main.scala`):**
  - All Milestone 1 preset endpoints and Milestone 1 preset state factories in `backend/src/main/scala/durak/server/GameRoutes.scala` and `backend/src/main/scala/durak/server/GameManager.scala` are completely removed and return `404 NotFound` if requested.
  - `GET /api/health` remains wired and returns ready (`200 OK`) as before.
  - `durak.http.QaPresetRoutes.routes(sessions, rooms, quickPairing)`, `MultiplayerRoutes.routes`, and `SessionRoutes.routes` in `backend/src/main/scala/durak/Main.scala` remain functional.
- [ ] **15-Second Live Testability Check:**
  - Starting the stack via `./play-local.sh` boots the backend cleanly on `:8080`, `GET /api/health` responds `200 OK`, legacy Milestone 1 preset endpoints are unmounted (`404`), and Milestone 2 lobby/preset endpoints remain immediately usable at `http://localhost:5173/`.
- [ ] **Automated Verification & Workflow Rules:**
  - Run `cd backend && sbt -batch test` and ensure 100% of Scala test suites compile and pass with zero errors.
  - Never run `git commit`, `git checkout`, or `git branch`, and never edit `README.md` or `ARCHITECTURE.md`.
  - Write a concise implementation summary to `.reviews/agent_notes.md`, and as your final command run `echo "DONE" > .tickets/STATUS`.
