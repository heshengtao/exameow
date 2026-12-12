// Test-only module resolver.
//
// The app is bundled by Vite, so its source uses the `@/` alias and extension-less
// relative imports. Node's native runner needs concrete file URLs, so this hook
// resolves those two forms to real `.ts` files. It only affects `node --test`
// runs and never ships with the app.
import { register } from 'node:module'

register('./test-resolver-hooks.mjs', import.meta.url)
