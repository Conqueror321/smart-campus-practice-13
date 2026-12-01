# Smart Campus Room Availability Checker

Practice 11 continues the final Practice 10 project at commit `64cecf1`.
The demo uses one fictional room, three fixed bookings, and a fixed local demo
clock of 27 October 2026 at 10:00. It has no login, database or booking writes.

## Run locally

Use Node.js 22 and npm from this directory.

```sh
npm ci --ignore-scripts
npm test -- --reporter=verbose
npm run typecheck
npm run lint
npm run build
npm run dev -- --host 127.0.0.1 --port 5191 --strictPort
```

Open http://127.0.0.1:5191. Check the default interval and select **Explain
availability**. Try 11:00 to 11:15 on the same date for an overlap. The
status is calculated by the existing checker before the optional explanation.
Start with `EXPLANATION_MODE=timeout`, `error` or `unconfigured` to verify
fallback. The default is `mock`. Vite preview serves the same route after build.

## Feature contract

From a completed check, the browser sends only `roomLabel`, `start`, `end`,
`isAvailable` and `reasonCode` to `POST /api/explain-availability`.
The room is fixed. Start and end are local ISO minutes. The server validates
the request and passes the structured facts and a system instruction to the
local mock adapter. A successful response is `{ "explanation": "…" }`.
Both the server and UI require approved wording for the original reason code.
A 350 ms adapter deadline and 1.2 s browser deadline bound waits. Timeout, API
error, missing configuration and rejected responses use the local fallback.
The explanation panel is distinct from the confirmed checker result.

The source of truth is `src/lib/availability.ts`. The UI entry point is
`src/App.tsx`. The optional feature is in `src/AvailabilityExplanation.tsx`
and the local server boundary in `server/`.

## Practice workflow

This repository starts from the final Practice 11 source. Use the feature
branch for duration feedback changes and run the complete local check suite
before asking for review. The optional explanation API is provided by Vite
on localhost. A static build can demonstrate the room availability check
and local explanation fallback.
