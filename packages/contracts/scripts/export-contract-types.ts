import type { Surface } from '../render.ts'
import { renderDeclarations } from '../declarations.ts'
import { loadSurface } from '../load.ts'

// Read by the OpenAPI content mapper through `surfaces/*.openapi-types`.
const [surface, kind] = process.argv.slice(2) as [Surface, 'modules'?]
const rendered = loadSurface(surface)
const typescript = kind === 'modules' ? renderDeclarations(surface, rendered) : rendered.typescript
process.stdout.write(JSON.stringify({ typescript }))
