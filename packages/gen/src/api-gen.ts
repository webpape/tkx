import { camelCase, pascalCase, snakeCase } from './schema.js';

export type ApiGenTarget = 'ts' | 'js' | 'py' | 'go' | 'java' | 'cs' | 'rs' | 'php';

export interface ApiRoute {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  subPath: string; // e.g. "" or "/:id"
  handler: string;
}

export interface ApiResourceDef {
  name: string;
  basePath: string;
  auth: boolean;
  routes: ApiRoute[];
}

const CRUD_ROUTES = ['GET', 'GET/:id', 'POST', 'PATCH/:id', 'DELETE/:id'];

function parseRouteToken(token: string, resource: string): ApiRoute {
  const raw = token.trim();
  const slash = raw.indexOf('/');
  const method = (slash === -1 ? raw : raw.slice(0, slash)).toUpperCase();
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    throw new Error(`Invalid HTTP method "${method}" in route "${raw}"`);
  }
  const subPath = slash === -1 ? '' : raw.slice(slash);
  const hasId = subPath.includes(':id') || subPath.includes('{id}');

  const handler =
    method === 'GET' && !hasId
      ? `list${pascalCase(resource)}s`
      : method === 'GET'
        ? `get${pascalCase(resource)}`
        : method === 'POST'
          ? `create${pascalCase(resource)}`
          : method === 'DELETE'
            ? `delete${pascalCase(resource)}`
            : `update${pascalCase(resource)}`;

  return {
    method: method as ApiRoute['method'],
    subPath: subPath.replace(/\{id\}/g, ':id'),
    handler,
  };
}

/**
 * Parses compact TKX API specs:
 * ```
 * Order /api/orders CRUD auth
 * Invoice /api/invoices [GET, GET/:id, POST]
 * ```
 */
export function parseApiSpec(input: string): ApiResourceDef[] {
  const resources: ApiResourceDef[] = [];
  const lineRe =
    /^([A-Za-z_][A-Za-z0-9_]*)\s+(\/\S*)\s+(CRUD|\[[^\]]+\])(?:\s+(auth))?\s*$/i;

  for (const rawLine of input.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//') || line.startsWith('#')) continue;
    const m = lineRe.exec(line);
    if (!m) {
      throw new Error(
        `Invalid TKX API line "${line}". Example: Order /api/orders CRUD auth`
      );
    }
    const name = m[1];
    const basePath = m[2].replace(/\/+$/, '') || '/';
    const rawRoutes = m[3];
    const auth = Boolean(m[4]);
    const tokens =
      rawRoutes.toUpperCase() === 'CRUD'
        ? CRUD_ROUTES
        : rawRoutes
            .slice(1, -1)
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);
    resources.push({
      name,
      basePath,
      auth,
      routes: tokens.map((t) => parseRouteToken(t, name)),
    });
  }

  if (resources.length === 0) {
    throw new Error('No API resource found. Example: Order /api/orders CRUD auth');
  }
  return resources;
}

function toBracedPath(p: string): string {
  return p.replace(/:([A-Za-z_][A-Za-z0-9_]*)/g, '{$1}');
}

function genExpress(resources: ApiResourceDef[], isTs: boolean): string {
  const lines = isTs
    ? ["import { Router, type Request, type Response } from 'express';", '']
    : ["import { Router } from 'express';", ''];
  lines.push('export const router = Router();');
  for (const res of resources) {
    lines.push('');
    for (const r of res.routes) {
      const m = r.method.toLowerCase();
      const mw = res.auth ? 'requireAuth, ' : '';
      const fullPath = `${res.basePath}${r.subPath}`;
      const sig = isTs ? '(req: Request, res: Response)' : '(req, res)';
      lines.push(
        `router.${m}('${fullPath}', ${mw}async ${sig} => {`,
        `  // TODO: ${r.handler}`,
        `  res.status(${r.method === 'POST' ? 201 : r.method === 'DELETE' ? 204 : 200}).json({ ok: true });`,
        `});`
      );
    }
  }
  return lines.join('\n');
}

function genFastApi(resources: ApiResourceDef[]): string {
  const usesAuth = resources.some((r) => r.auth);
  const lines = [
    `from fastapi import APIRouter${usesAuth ? ', Depends' : ''}`,
    '',
    'router = APIRouter()',
  ];
  for (const res of resources) {
    const dep = res.auth ? ', dependencies=[Depends(require_auth)]' : '';
    for (const r of res.routes) {
      const path = toBracedPath(`${res.basePath}${r.subPath}`);
      const status = r.method === 'POST' ? ', status_code=201' : r.method === 'DELETE' ? ', status_code=204' : '';
      const idArg = r.subPath.includes(':id') ? 'id: str' : '';
      lines.push(
        '',
        `@router.${r.method.toLowerCase()}("${path}"${status}${dep})`,
        `async def ${snakeCase(r.handler)}(${idArg}):`,
        `    return {"ok": True}`
      );
    }
  }
  return lines.join('\n');
}

function genGoMux(resources: ApiResourceDef[]): string {
  const lines = ['func RegisterRoutes(mux *http.ServeMux) {'];
  for (const res of resources) {
    for (const r of res.routes) {
      const path = toBracedPath(`${res.basePath}${r.subPath}`);
      const pattern = `${r.method} ${path}`;
      const handler = res.auth ? `requireAuth(${camelCase(r.handler)})` : camelCase(r.handler);
      lines.push(`\tmux.HandleFunc("${pattern}", ${handler})`);
    }
  }
  lines.push('}');
  for (const res of resources) {
    for (const r of res.routes) {
      lines.push(
        '',
        `func ${camelCase(r.handler)}(w http.ResponseWriter, r *http.Request) {`,
        `\tw.WriteHeader(${r.method === 'POST' ? 'http.StatusCreated' : r.method === 'DELETE' ? 'http.StatusNoContent' : 'http.StatusOK'})`,
        `}`
      );
    }
  }
  return lines.join('\n');
}

function genLaravel(resources: ApiResourceDef[]): string {
  const lines = ['<?php', 'declare(strict_types=1);', '', 'use Illuminate\\Support\\Facades\\Route;'];
  for (const res of resources) {
    const ctrl = `${pascalCase(res.name)}Controller`;
    const mw = res.auth ? "Route::middleware('auth:sanctum')->group(function () {" : null;
    lines.push('');
    if (mw) lines.push(mw);
    const pad = mw ? '    ' : '';
    for (const r of res.routes) {
      const path = toBracedPath(`${res.basePath}${r.subPath}`);
      lines.push(
        `${pad}Route::${r.method.toLowerCase()}('${path}', [${ctrl}::class, '${camelCase(r.handler)}']);`
      );
    }
    if (mw) lines.push('});');
  }
  return lines.join('\n');
}

function genSpring(resources: ApiResourceDef[]): string {
  return resources
    .map((res) => {
      const methods = res.routes.map((r) => {
        const ann =
          r.method === 'GET'
            ? 'GetMapping'
            : r.method === 'POST'
              ? 'PostMapping'
              : r.method === 'PUT'
                ? 'PutMapping'
                : r.method === 'PATCH'
                  ? 'PatchMapping'
                  : 'DeleteMapping';
        const sub = toBracedPath(r.subPath);
        const mapping = sub ? `@${ann}("${sub}")` : `@${ann}`;
        const param = sub.includes('{id}') ? '@PathVariable String id' : '';
        return `    ${mapping}\n    public ResponseEntity<?> ${camelCase(r.handler)}(${param}) {\n        return ResponseEntity.ok().build();\n    }`;
      });
      return `@RestController\n@RequestMapping("${toBracedPath(res.basePath)}")\npublic class ${pascalCase(res.name)}Controller {\n${methods.join('\n\n')}\n}`;
    })
    .join('\n\n');
}

function genAspNet(resources: ApiResourceDef[]): string {
  const lines = ['public static void MapApiEndpoints(IEndpointRouteBuilder app)', '{'];
  for (const res of resources) {
    for (const r of res.routes) {
      const verb = pascalCase(r.method.toLowerCase());
      const path = toBracedPath(`${res.basePath}${r.subPath}`);
      const idArg = path.includes('{id}') ? 'string id' : '';
      const auth = res.auth ? '.RequireAuthorization()' : '';
      lines.push(`    app.Map${verb}("${path}", (${idArg}) => Results.Ok())${auth};`);
    }
  }
  lines.push('}');
  return lines.join('\n');
}

function genAxum(resources: ApiResourceDef[]): string {
  const lines = ['pub fn router() -> axum::Router {'];
  lines.push('    axum::Router::new()');
  for (const res of resources) {
    for (const r of res.routes) {
      const path = `${res.basePath}${r.subPath}`;
      const m = r.method.toLowerCase();
      lines.push(`        .route("${path}", axum::routing::${m}(${snakeCase(r.handler)}))`);
    }
  }
  lines.push('}');
  return lines.join('\n');
}

export function genApiFromSpec(spec: string, target: ApiGenTarget): { resources: ApiResourceDef[]; code: string } {
  const resources = parseApiSpec(spec);
  let code: string;
  switch (target) {
    case 'ts':
      code = genExpress(resources, true);
      break;
    case 'js':
      code = genExpress(resources, false);
      break;
    case 'py':
      code = genFastApi(resources);
      break;
    case 'go':
      code = genGoMux(resources);
      break;
    case 'php':
      code = genLaravel(resources);
      break;
    case 'java':
      code = genSpring(resources);
      break;
    case 'cs':
      code = genAspNet(resources);
      break;
    case 'rs':
      code = genAxum(resources);
      break;
  }
  return { resources, code };
}
