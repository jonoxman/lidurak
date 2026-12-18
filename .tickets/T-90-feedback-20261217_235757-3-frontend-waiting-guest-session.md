<!-- WAVE:2 -->
# Ticket T-90-feedback-20261217_235757-3: Show Generic `Guest` Tag While Waiting for Server and Consistent `Guest-XXXX` Once Server Loads

## Context & Goal
In the previous round, `ensureGuestSession()` (`frontend/src/api/sessionClient.ts`) fell back to generating a random local `Guest-XXXX` name (`localFallbackGuestSession()` / `generateGuestName()`) whenever `GET /api/session` failed. When a user opened `http://localhost:5173/` while the backend server was still starting up ("waiting for server" page), `GET /api/session` failed, causing `HeaderBar` to display a fake local `Guest-XXXX` name on the waiting-for-server page — and then switch to a *different*, backend-issued `Guest-YYYY` name as soon as the backend finished loading and the main lobby rendered!

The human gave the following exact requirement:
> `1. The Guest-XXXX name on first load is not the same when on the waiting for server page as on the main lobby page after the server has loaded. Since the user should never be able to access the site before the server has loaded, display a generic Guest tag for this situation specifically.`

This Wave 2 ticket fixes the session and server-readiness boot lifecycle across `frontend/src/api/sessionClient.ts`, `frontend/src/main.tsx`, `frontend/src/components/HeaderBar.tsx`, `frontend/src/pages/LobbyPage.tsx`, and `frontend/src/app.tsx`.

## Technical Implementation Details

1. **Eliminate Random `Guest-XXXX` Fallback When Server Is Unreachable (`frontend/src/api/sessionClient.ts`):**
   - Start by running `git status` and `git diff` to see Wave 1 changes in `LobbyPage.tsx` and `app.tsx`.
   - Inspect `frontend/src/api/sessionClient.ts`.
   - Remove or change `localFallbackGuestSession()` so that when `GET /api/session` (`credentials: 'include'`) fails (network error, Vite proxy `502`/`500`, or non-OK response because the server has not loaded yet):
     - It MUST **NOT** generate a random `Guest-XXXX` display name into `cachedGuestSession`!
     - It MUST **NOT** read a stale `Guest-XXXX` display name from `localStorage`/`sessionStorage` before the live server confirms `/api/session` (since the backend uses `SessionStore.inMemory[IO]`, a restarting server issues a fresh session).
