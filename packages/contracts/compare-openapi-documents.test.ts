import { expect, it } from 'vite-plus/test'
import {
  commentMarker,
  compareDocuments,
  formatReport,
} from './scripts/compare-openapi-documents.ts'

type Schemas = Record<string, unknown>

const reference = (name: string) => ({ $ref: `#/components/schemas/${name}` })
const json = (schema: unknown) => ({ content: { 'application/json': { schema } } })

/** One operation that sends `Input` and returns `Output`. */
function documents(schemas: Schemas, operation: Record<string, unknown> = {}) {
  return {
    'console-openapi.json': {
      paths: {
        '/apps': {
          post: {
            requestBody: { ...json(reference('Input')), required: true },
            responses: { 200: json(reference('Output')) },
            ...operation,
          },
        },
      },
      components: {
        schemas: { Input: { type: 'object' }, Output: { type: 'object' }, ...schemas },
      },
    },
  }
}

const compare = (before: Schemas, after: Schemas) =>
  compareDocuments(documents(before), documents(after)).flatMap(({ entries }) =>
    entries.map(({ text, breaking }) => [text, breaking]),
  )
const fields = (properties: Schemas, required: string[] = []) => ({
  type: 'object',
  properties,
  required,
})
const text = { type: 'string' }

it('ignores documentation, source locations, and the order of alternatives', () => {
  const before = { anyOf: [text, { type: 'null' }], description: 'Old', title: 'A' }
  const after = { anyOf: [{ type: 'null' }, text], 'x-source-location': { line: 2 } }
  expect(compare({ Output: fields({ a: before }) }, { Output: fields({ a: after }) })).toEqual([])
})

it('judges a property by whether clients send or receive it', () => {
  const none = fields({})
  const required = fields({ name: text }, ['name'])
  const optional = fields({ name: text })
  expect(compare({ Input: none }, { Input: required })).toEqual([
    ['Input.name: added, required string', true],
  ])
  expect(compare({ Output: none }, { Output: required })).toEqual([
    ['Output.name: added, required string', false],
  ])
  expect(compare({ Input: required }, { Input: optional })).toEqual([
    ['Input.name: now optional', false],
  ])
  expect(compare({ Output: required }, { Output: optional })).toEqual([
    ['Output.name: now optional', true],
  ])
  expect(compare({ Output: required }, { Output: none })).toEqual([['Output.name: removed', true]])
})

it('judges accepted values by direction', () => {
  const short = fields({ mode: { enum: ['a'] } })
  const long = fields({ mode: { enum: ['a', 'b'] } })
  expect(compare({ Input: short }, { Input: long })).toEqual([
    ['Input.mode: "a" → "a" | "b"', false],
  ])
  expect(compare({ Input: long }, { Input: short })).toEqual([
    ['Input.mode: "a" | "b" → "a"', true],
  ])
  expect(compare({ Output: short }, { Output: long })).toEqual([
    ['Output.mode: "a" → "a" | "b"', true],
  ])
})

it('reports tighter request limits as breaking', () => {
  const limit = (maxLength: number) => ({ Input: fields({ name: { ...text, maxLength } }) })
  expect(compare(limit(10), limit(5))).toEqual([['Input.name: maxLength 10 → 5', true]])
  expect(compare(limit(5), limit(10))).toEqual([['Input.name: maxLength 5 → 10', false]])
})

it('compares the content of renamed and recursive schemas', () => {
  const node = (name: string, value: unknown) =>
    fields({ value, children: { type: 'array', items: reference(name) } })
  expect(
    compare(
      { Output: fields({ tree: reference('Old') }), Old: node('Old', text) },
      { Output: fields({ tree: reference('New') }), New: node('New', { type: 'integer' }) },
    ),
  ).toEqual([
    ['Output.tree: type name Old → New', false],
    ['Output.tree.value: string → integer', true],
  ])
})

it('reports operations, parameters, and responses', () => {
  const parameter = { in: 'query', name: 'page', schema: { type: 'integer' }, required: true }
  const before = documents({})
  const after = documents({}, { parameters: [parameter], responses: { 204: {} } })
  const [report] = compareDocuments(before, after)
  expect(report?.entries.map((entry) => [entry.text, entry.breaking])).toEqual([
    ['request.query.page: added, required integer', true],
    ['response.200 (application/json): removed', true],
    ['response.204: added, required "no content"', false],
  ])
  expect(compareDocuments(before, {})[0]?.entries).toEqual([
    { subject: 'POST /apps', text: 'removed', breaking: true },
  ])
})

it('formats a comment within the limit and drops other changes first', () => {
  const entries = Array.from({ length: 50 }, (_, index) => ({
    subject: 'GET /`x`',
    text: `field ${index} @someone`,
    breaking: index === 49,
  }))
  const report = formatReport([{ name: 'console', entries }], 700)
  expect(report.startsWith(commentMarker)).toBe(true)
  expect(report.length).toBeLessThan(800)
  expect(report).toContain('**1** potentially breaking, **49** other')
  expect(report).toContain("- `GET /'x'` — `field 49 @someone`")
  expect(report).toMatch(/\d+ more changes are listed in the job summary/)
})
