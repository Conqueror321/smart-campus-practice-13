# Verification commands

Run these in `project/` with Node 22.23.2 and npm 10.9.8.

```sh
npm ci --ignore-scripts
npm test -- --reporter=verbose
npm test -- src/App.test.tsx -t '121-minute duration boundary'
npm run typecheck
npm run lint
npm run build -- --base=./
git diff --check main...fix/duration-feedback
git diff --exit-code main...fix/duration-feedback -- src/lib/availability.ts src/data/campus.ts
```

The focused test used the same 120-to-121-minute sequence on the baseline and
feature. It failed on the baseline exact-copy assertion. The full baseline
suite passed with the original wording. The full feature suite passed with
the revised wording and the new regression.

The browser harness checks unchanged booking text after each request. The
public demo uses the static production build with the existing browser-side
explanation fallback. The local Vite server provides the mock API route.
