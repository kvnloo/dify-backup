import type { RenderedSurface, Surface } from './render.ts'

/**
 * Declares every module of a surface under its public specifier. TypeScript prefers these ambient
 * modules to the file that `package.json` names for all of them, so each offers only its own names.
 */
export function renderDeclarations(
  surface: Surface,
  { exports }: Pick<RenderedSurface, 'exports'>,
) {
  const directory = surface.startsWith('enterprise') ? surface : `api/${surface}`
  return Object.entries(exports)
    .map(([module, { names, declarations }]) => {
      const body = [
        names.length ? `export { ${names.join(', ')} } from '#surfaces/${surface}'` : 'export {}',
        ...(declarations
          ? [`import type * as surface from '#surfaces/${surface}'`, declarations]
          : []),
      ]
      return `declare module '@dify/contracts/${directory}/${module}' {\n${body.join('\n')}\n}\n`
    })
    .join('')
}
