/**
 * Generates docs/openapi.json for the backend team, from the same code the UI runs:
 * - Operations: every function in src/services is called once with placeholder arguments while
 *   api() is in recording mode, capturing path, method and the exact Zod response schema.
 * - Component schemas: every exported Zod schema in src/contracts.
 * - Routes the mock API implements but no service calls are listed too (untyped), so nothing is missed.
 * Run: npm run openapi
 */
import fs from 'node:fs';
import path from 'node:path';
import { ZodType, type ZodTypeAny } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import * as contracts from '../src/contracts';
import { recordApiCalls } from '../src/services/http';

const toJson = (s: ZodTypeAny) => {
  const j = zodToJsonSchema(s, { target: 'openApi3', $refStrategy: 'none' }) as Record<string, unknown>;
  delete j.$schema;
  return j;
};
const schemas: Record<string, unknown> = {};
for (const [name, value] of Object.entries(contracts))
  if (value instanceof ZodType && /^[A-Z]/.test(name)) schemas[name] = toJson(value);

const PLACEHOLDER = 'ID';
const toOpenApiPath = (p: string) =>
  p
    .split('?')[0]
    .replace(/:(\w+)/g, '{$1}')
    .split('/')
    .map((seg) => (seg === PLACEHOLDER || seg === encodeURIComponent(PLACEHOLDER) ? '{id}' : seg))
    .join('/');

type Op = { method: string; path: string; schema: ZodTypeAny; hasBody: boolean; service: string };
const ops: Op[] = [];
async function main() {
  const dir = 'src/services';
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.ts') && f !== 'http.ts')) {
    const mod = await import(path.resolve(dir, file));
    for (const [svcName, svc] of Object.entries(mod)) {
      if (!svc || typeof svc !== 'object') continue;
      for (const [fnName, fn] of Object.entries(svc as Record<string, unknown>)) {
        if (typeof fn !== 'function') continue;
        recordApiCalls((c) =>
          ops.push({
            method: c.method.toLowerCase(),
            path: toOpenApiPath(c.path),
            schema: c.schema,
            hasBody: c.hasBody,
            service: `${svcName}.${fnName}`,
          }),
        );
        try {
          await (fn as (...a: unknown[]) => unknown)(PLACEHOLDER, PLACEHOLDER, PLACEHOLDER, PLACEHOLDER);
        } catch {
          /* functions that need structured args still recorded their call before failing, or are skipped */
        } finally {
          recordApiCalls(null);
        }
      }
    }
  }

  const named = new Map<ZodTypeAny, string>(
    Object.entries(contracts)
      .filter(([, v]) => v instanceof ZodType)
      .map(([k, v]) => [v as ZodTypeAny, k]),
  );
  const schemaRef = (s: ZodTypeAny) =>
    named.has(s) ? { $ref: `#/components/schemas/${named.get(s)}` } : toJson(s);

  const paths: Record<string, Record<string, unknown>> = {};
  const add = (method: string, p: string, op: Record<string, unknown>) => {
    const key = `/v1${p}`;
    if (paths[key]?.[method]) return;
    (paths[key] ??= {})[method] = op;
  };
  const params = (p: string) =>
    [...p.matchAll(/\{(\w+)\}/g)].map((x) => ({
      name: x[1],
      in: 'path',
      required: true,
      schema: { type: 'string' },
    }));
  const errors = {
    default: {
      description: 'Error (bilingual message)',
      content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiErrorBody' } } },
    },
  };

  for (const o of ops) {
    add(o.method, o.path, {
      tags: [o.path.split('/')[1]],
      operationId: o.service,
      ...(params(o.path).length ? { parameters: params(o.path) } : {}),
      ...(o.hasBody
        ? { requestBody: { content: { 'application/json': { schema: { type: 'object' } } } } }
        : {}),
      responses: {
        200: { description: 'OK', content: { 'application/json': { schema: schemaRef(o.schema) } } },
        ...errors,
      },
    });
  }
  const norm = (p: string) => p.replace(/\{[^}]+\}/g, '{}');
  const known = new Set(
    Object.entries(paths).flatMap(([p, m]) => Object.keys(m).map((k) => `${k} ${norm(p)}`)),
  );
  const mockSrc = fs
    .readdirSync('src/mocks/handlers')
    .map((f) => fs.readFileSync(path.join('src/mocks/handlers', f), 'utf8'))
    .join('\n');
  for (const m of mockSrc.matchAll(/route\(\s*'(get|post|put|patch|delete)',\s*'([^']+)'/g)) {
    const p = toOpenApiPath(m[2]);
    if (known.has(`${m[1]} ${norm(`/v1${p}`)}`)) continue;
    add(m[1], p, {
      tags: [p.split('/')[1]],
      ...(params(p).length ? { parameters: params(p) } : {}),
      responses: { 200: { description: 'OK' }, ...errors },
    });
  }

  const doc = {
    openapi: '3.0.3',
    info: {
      title: 'DigiTiles API (as called by the frontend)',
      version: '0.1.0',
      description:
        'Generated from src/services and src/contracts. Money is integer paisa. Sessions are HTTP-only cookies. Every error body carries a bilingual message. Mutations that create commercial records accept an Idempotency-Key header.',
    },
    servers: [{ url: '/' }],
    paths: Object.fromEntries(Object.entries(paths).sort(([a], [b]) => a.localeCompare(b))),
    components: {
      schemas,
      securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'dt_session' } },
    },
    security: [{ session: [] }],
  };
  fs.mkdirSync('docs', { recursive: true });
  fs.writeFileSync('docs/openapi.json', JSON.stringify(doc, null, 2) + '\n');
  const typed = ops.length;
  console.log(
    `docs/openapi.json: ${Object.keys(paths).length} paths, ${typed} typed operations, ${Object.keys(schemas).length} schemas`,
  );
}
main();
