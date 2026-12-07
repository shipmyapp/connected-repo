# Packages Guidelines

## Architecture

### NO Barrel Exports
- NEVER create `index.ts` re-exporting everything
- Direct imports: `import { Button } from '@connected-repo/ui-mui/form/Button'`

### Tree-Shaking
- `"sideEffects": false` in package.json
- Direct file exports via `exports` field

### Internal Imports
- **Within package**: Relative imports (`./Component`, `../folder/Component`)
- **Between packages**: Package exports (`@connected-repo/package/path/Component`)

### Sharing between the apps
A component or client utility that both `apps/frontend` and `apps/superadmin` need lives in a shared package (`@connected-repo/ui-mui` for web pieces, `@connected-repo/zod-schemas` for schemas, env primitives and pure rules) and is imported by direct path. Neither app imports from the other, and neither keeps its own copy (root ADR-030).

## Available Packages

### @connected-repo/typescript-config
Shared TypeScript configs: `base.json`, `library.json`, `react-library.json`, `vite.json`

```json
{ "extends": "@connected-repo/typescript-config/library.json" }
```

### @connected-repo/zod-schemas
Entity schemas, validators, compliance (GSTIN, PAN)

📖 See [zod-schemas/AGENTS.md](./zod-schemas/AGENTS.md)

### @connected-repo/ui-mui
Material-UI components + RHF wrappers + the web pieces shared by every Vite app (confirm dialog, relative time, error screens, toasts, utils)

📖 See [ui-mui/AGENTS.md](./ui-mui/AGENTS.md)

## Adding Package

1. Create: `packages/my-package/`
2. Add package.json: `"sideEffects": false`, configure `exports`
3. Create tsconfig.json extending base
4. Add to root workspaces
5. A package that compiles against peer dependencies lists each of them in `devDependencies` too (same range), or a pruned Docker build of one app cannot build it.
6. A package with tests defines both `test` and `test:run` (`vitest run`): CI runs `yarn test:run`, and turbo skips a package without that script, so its tests would never run.
7. A source file's extension matches its folder's `types` pattern in `exports` (`.tsx` where the map says `.tsx`), or a clone without `dist/` cannot resolve its types.

```json
{
  "name": "@connected-repo/my-package",
  "type": "module",
  "sideEffects": false,
  "exports": {
    "./*": {
      "types": "./src/*.ts",
      "import": "./dist/*.js"
    }
  }
}
```

## Troubleshooting
- **"Cannot find module"**: Run `yarn build`, verify exports, restart TS server
- **Tree-shaking not working**: Check `"sideEffects": false`, use direct imports
