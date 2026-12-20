# Contributing

Use Node.js 24 and install from the lockfile with `npm ci`. Run `npm test` and `npm run build` before opening a pull request.

For physics changes, include the seed, gravity, course, genome and before/after results from `npm run benchmark`. For routing changes, include the obstacle coordinates and tick that reproduce the issue. Test both vertex collisions and reverse-edge swaps.

For interface changes, check a narrow mobile viewport and desktop Chrome. Verify pause, resume, reset and navigation between the laboratory and mission view. For wallet changes, extend the mock transaction tests and decode the resulting instructions. No mainnet funds are required to contribute.
