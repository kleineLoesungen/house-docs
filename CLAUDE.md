# house-docs

Viewer for house documentation stored as YAML. Only room designs (`design/`, `assets/textures/`) are writable over HTTP; floor plans and electrical files are changed in the files only (ADR 0004). Human documentation is in German, code in English.

- **Privacy:** this repository is public. Real house data lives only in `house/` (git-ignored). Never commit it, never copy values from it into examples, tests, issues or pull requests.
- **Entering data:** follow `docs/dateiformat.md`, edit files in `HOUSE_DIR`, then run `npm run check`. Never invent positions, ratings or cable routes: leave them out or mark routes as `assumed`, and ask.
- **Commands:** `npm start`, `npm run dev` (second terminal), `npm run build`, `npm test`, `npm run lint`, `npm run typecheck`, `npm run lint:api`
- **Format changes** touch together: `src/house/schema.ts`, `docs/dateiformat.md`, `examples/demo-house/`, `openapi.yaml`, tests.
- Tests of the server need no build. Relative imports carry the `.ts` ending because Node runs the files directly.
