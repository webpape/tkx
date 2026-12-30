import type Parser from 'web-tree-sitter';
import { parseSource } from './parser.js';
import { SHORT_LANG, type SupportedLanguage } from './languages.js';
import { countLines } from '../../core/src/index.js';

export interface SymbolEntry {
  kind: string;
  name: string;
  qualifiedName: string;
  signature: string;
  startLine: number;
  endLine: number;
  startIndex: number;
  endIndex: number;
  children: SymbolEntry[];
}

export interface OutlineResult {
  file: string;
  language: SupportedLanguage;
  totalLines: number;
  imports: string[];
  symbols: SymbolEntry[];
  formatted: string;
}

const IMPORT_TYPES = new Set([
  'import_statement',
  'import_from_statement',
  'import_declaration',
  'using_directive',
  'preproc_include',
  'use_declaration',
  'namespace_use_declaration',
  'package_clause',
  'package_declaration',
  'namespace_declaration',
]);

const WRAPPER_TYPES = new Set([
  'export_statement',
  'decorated_definition',
  'program',
  'module',
  'translation_unit',
  'declaration_list',
  'class_body',
  'interface_body',
  'object_type',
  'block',
  'compound_statement',
  'field_declaration_list',
  'enum_body',
  'enum_declaration_body',
  'trait_body',
  'php_tag',
  'text',
  'statement_block',
]);

const CONTAINER_TYPES = new Set([
  'class_declaration',
  'class_definition',
  'class_specifier',
  'abstract_class_declaration',
  'interface_declaration',
  'trait_declaration',
  'struct_specifier',
  'struct_declaration',
  'struct_item',
  'enum_declaration',
  'enum_specifier',
  'enum_item',
  'record_declaration',
  'impl_item',
  'trait_item',
  'mod_item',
  'type_spec',
]);

const CALLABLE_TYPES = new Set([
  'function_declaration',
  'function_definition',
  'generator_function_declaration',
  'method_definition',
  'method_declaration',
  'constructor_declaration',
  'function_item',
  'arrow_function',
  'function_signature',
  'method_signature',
  'function_static_declaration',
]);

const TYPE_ALIAS_TYPES = new Set([
  'type_alias_declaration',
  'type_declaration',
  'type_definition',
  'type_item',
]);

const VAR_DECL_TYPES = new Set([
  'lexical_declaration',
  'variable_declaration',
]);

function collapseWs(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function unwrapDeclaratorName(node: Parser.SyntaxNode | null): string | null {
  if (!node) return null;
  if (
    node.type === 'identifier' ||
    node.type === 'type_identifier' ||
    node.type === 'field_identifier' ||
    node.type === 'property_identifier' ||
    node.type === 'name' ||
    node.type === 'qualified_identifier' ||
    node.type === 'scoped_identifier'
  ) {
    return node.text;
  }
  const inner = node.childForFieldName('declarator') ?? node.childForFieldName('name');
  if (inner) return unwrapDeclaratorName(inner);
  for (const child of node.namedChildren) {
    const found = unwrapDeclaratorName(child);
    if (found) return found;
  }
  return null;
}

function getNodeName(node: Parser.SyntaxNode, lang: SupportedLanguage): string {
  if (node.type === 'impl_item') {
    const trait = node.childForFieldName('trait');
    const type = node.childForFieldName('type');
    if (trait && type) return `${type.text}`;
    return type?.text ?? 'impl';
  }
  if (lang === 'go' && node.type === 'method_declaration') {
    const receiver = node.childForFieldName('receiver');
    const name = node.childForFieldName('name')?.text ?? 'method';
    if (receiver) {
      const m = receiver.text.match(/\*?\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)$/);
      if (m) return `${m[1]}.${name}`;
    }
    return name;
  }
  if (node.type === 'constructor_declaration') {
    return node.childForFieldName('name')?.text ?? 'constructor';
  }
  const direct = node.childForFieldName('name');
  if (direct) return collapseWs(direct.text);
  const decl = node.childForFieldName('declarator');
  if (decl) {
    const found = unwrapDeclaratorName(decl);
    if (found) return found;
  }
  return '';
}

function getSignature(node: Parser.SyntaxNode, source: string, maxLen = 90): string {
  const body = node.childForFieldName('body');
  let raw: string;
  if (body && body.startIndex > node.startIndex) {
    raw = source.slice(node.startIndex, body.startIndex);
  } else {
    const firstNewline = node.text.indexOf('\n');
    raw = firstNewline === -1 ? node.text : node.text.slice(0, firstNewline);
  }
  // Remove trailing block/assignment punctuation and tighten inner paren/brace spaces.
  raw = collapseWs(raw)
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/,\s+/g, ', ')
    .replace(/[\s{:;=]+$/, '');
  if (raw.length > maxLen) raw = `${raw.slice(0, maxLen - 1)}…`;
  return raw;
}

function getBodyNode(node: Parser.SyntaxNode): Parser.SyntaxNode | null {
  const byField = node.childForFieldName('body');
  if (byField) return byField;
  for (const child of node.namedChildren) {
    if (
      child.type === 'declaration_list' ||
      child.type === 'class_body' ||
      child.type === 'interface_body' ||
      child.type === 'enum_body' ||
      child.type === 'field_declaration_list'
    ) {
      return child;
    }
  }
  return null;
}

function extractImportSummary(node: Parser.SyntaxNode): string {
  const text = collapseWs(node.text).replace(/;$/, '');
  const fromMatch = text.match(/\bfrom\s+['"]([^'"]+)['"]/);
  if (fromMatch) return fromMatch[1];
  const pyFrom = text.match(/^from\s+(\S+)\s+import/);
  if (pyFrom) return pyFrom[1];
  const pyImp = text.match(/^import\s+([^,;]+)/);
  if (pyImp) return pyImp[1].trim();
  const cInc = text.match(/#include\s+[<"]([^>"]+)[>"]/);
  if (cInc) return cInc[1];
  const goImp = text.match(/import\s+['"]([^'"]+)['"]/);
  if (goImp) return goImp[1];
  const javaCs = text.match(/^(?:import|using|use)\s+([^;{]+)/);
  if (javaCs) return javaCs[1].trim();
  return text.length > 48 ? `${text.slice(0, 47)}…` : text;
}

function getOuterRange(node: Parser.SyntaxNode): {
  startLine: number;
  endLine: number;
  startIndex: number;
  endIndex: number;
} {
  let target = node;
  if (
    target.parent &&
    (target.parent.type === 'export_statement' || target.parent.type === 'decorated_definition')
  ) {
    target = target.parent;
  }
  return {
    startLine: target.startPosition.row + 1,
    endLine: target.endPosition.row + 1,
    startIndex: target.startIndex,
    endIndex: target.endIndex,
  };
}

function findExportedCallables(
  declNode: Parser.SyntaxNode,
  source: string,
  parentQual: string | null,
  symbols: SymbolEntry[]
): void {
  for (const child of declNode.namedChildren) {
    if (child.type !== 'variable_declarator') continue;
    const nameNode = child.childForFieldName('name');
    const valueNode = child.childForFieldName('value');
    if (!nameNode || !valueNode) continue;
    if (
      valueNode.type === 'arrow_function' ||
      valueNode.type === 'function_expression' ||
      valueNode.type === 'function'
    ) {
      const name = collapseWs(nameNode.text);
      const qualifiedName = parentQual ? `${parentQual}.${name}` : name;
      const body = valueNode.childForFieldName('body');
      const sigEnd = body ? body.startIndex : valueNode.endIndex;
      const prefix = declNode.parent?.type === 'export_statement' ? 'export ' : '';
      const rawSig = collapseWs(
        `${prefix}const ${source.slice(child.startIndex, sigEnd)}`
      )
        .replace(/\(\s+/g, '(')
        .replace(/\s+\)/g, ')')
        .replace(/[\s=>]+$/, '');
      const range = getOuterRange(declNode);
      symbols.push({
        kind: 'function',
        name,
        qualifiedName,
        signature: rawSig.length > 90 ? `${rawSig.slice(0, 89)}…` : rawSig,
        ...range,
        children: [],
      });
      continue;
    }

    // Detect Vue Router top-level `const routes = [{ path: '/foo', component: Bar }, ...]`
    if (/routes/i.test(nameNode.text) && valueNode.type === 'array') {
      for (const obj of valueNode.descendantsOfType('object')) {
        let routePath = '';
        let comp = '';
        for (const pair of obj.namedChildren) {
          if (pair.type !== 'pair') continue;
          const k = pair.childForFieldName('key')?.text;
          const v = pair.childForFieldName('value');
          if (!k || !v) continue;
          if (k === 'path' && (v.type === 'string' || v.type === 'template_string')) {
            routePath = v.text.replace(/^['"`]|['"`]$/g, '');
          } else if (k === 'component') {
            comp = v.text.length > 32 ? `${v.text.slice(0, 31)}…` : v.text;
          }
        }
        if (routePath && (routePath.startsWith('/') || comp)) {
          const range = getOuterRange(obj);
          const label = comp ? `route ${routePath} → ${comp}` : `route ${routePath}`;
          symbols.push({
            kind: 'route',
            name: routePath,
            qualifiedName: `route:${routePath}`,
            signature: label,
            ...range,
            children: [],
          });
        }
      }
      continue;
    }

    // Detect Pinia stores & React HOC wrappers (memo, forwardRef, lazy, React.memo, React.forwardRef, React.lazy)
    if (valueNode.type === 'call_expression') {
      const fnNode = valueNode.childForFieldName('function');
      const fnText = fnNode?.text ?? '';

      if (
        fnText === 'memo' ||
        fnText === 'React.memo' ||
        fnText === 'forwardRef' ||
        fnText === 'React.forwardRef' ||
        fnText === 'lazy' ||
        fnText === 'React.lazy'
      ) {
        const name = collapseWs(nameNode.text);
        const qualifiedName = parentQual ? `${parentQual}.${name}` : name;
        const range = getOuterRange(declNode);
        const prefix = declNode.parent?.type === 'export_statement' ? 'export ' : '';
        const wrapper = fnText.replace(/^React\./, '');
        symbols.push({
          kind: 'component',
          name,
          qualifiedName,
          signature: `${prefix}const ${name} = ${wrapper}(...)`,
          ...range,
          children: [],
        });
        continue;
      }

      if (fnText === 'createRouter' || fnText === 'defineRoutes') {
        const routeObjs = valueNode.descendantsOfType('object');
        for (const obj of routeObjs) {
          let routePath = '';
          let comp = '';
          for (const pair of obj.namedChildren) {
            if (pair.type !== 'pair') continue;
            const k = pair.childForFieldName('key')?.text;
            const v = pair.childForFieldName('value');
            if (!k || !v) continue;
            if (k === 'path' && (v.type === 'string' || v.type === 'template_string')) {
              routePath = v.text.replace(/^['"`]|['"`]$/g, '');
            } else if (k === 'component') {
              comp = v.text.length > 32 ? `${v.text.slice(0, 31)}…` : v.text;
            }
          }
          if (routePath && (routePath.startsWith('/') || comp)) {
            const range = getOuterRange(obj);
            const label = comp ? `route ${routePath} → ${comp}` : `route ${routePath}`;
            symbols.push({
              kind: 'route',
              name: routePath,
              qualifiedName: `route:${routePath}`,
              signature: label,
              ...range,
              children: [],
            });
          }
        }
        continue;
      }

      if (fnText === 'defineStore') {
        const name = collapseWs(nameNode.text);
        const qualifiedName = parentQual ? `${parentQual}.${name}` : name;
        const range = getOuterRange(declNode);
        const args = valueNode.childForFieldName('arguments')?.namedChildren ?? [];
        const idArg = args[0]?.text ?? '';
        const implArg = args[1];
        const children: SymbolEntry[] = [];

        if (implArg && (implArg.type === 'arrow_function' || implArg.type === 'function_expression')) {
          const body = implArg.childForFieldName('body');
          if (body) {
            for (const stmt of body.namedChildren) {
              walkNode(stmt, source, 'typescript', qualifiedName, [], children);
            }
          }
        } else if (implArg && implArg.type === 'object') {
          for (const prop of implArg.namedChildren) {
            if (prop.type !== 'pair') continue;
            const key = prop.childForFieldName('key')?.text;
            const val = prop.childForFieldName('value');
            if ((key === 'actions' || key === 'getters') && val?.type === 'object') {
              for (const member of val.namedChildren) {
                if (member.type === 'method_definition') {
                  const mName = member.childForFieldName('name')?.text;
                  if (!mName) continue;
                  const mSig = getSignature(member, source);
                  const mRange = getOuterRange(member);
                  children.push({
                    kind: key === 'actions' ? 'method' : 'getter',
                    name: mName,
                    qualifiedName: `${qualifiedName}.${mName}`,
                    signature: mSig,
                    ...mRange,
                    children: [],
                  });
                } else if (member.type === 'pair') {
                  const mName = member.childForFieldName('key')?.text;
                  const mVal = member.childForFieldName('value');
                  if (!mName || !mVal) continue;
                  if (mVal.type === 'arrow_function' || mVal.type === 'function_expression') {
                    const mRange = getOuterRange(member);
                    children.push({
                      kind: key === 'actions' ? 'method' : 'getter',
                      name: mName,
                      qualifiedName: `${qualifiedName}.${mName}`,
                      signature: `${mName}(...)`,
                      ...mRange,
                      children: [],
                    });
                  }
                }
              }
            }
          }
        }

        const prefix = declNode.parent?.type === 'export_statement' ? 'export ' : '';
        symbols.push({
          kind: 'store',
          name,
          qualifiedName,
          signature: `${prefix}store ${name}(${idArg})`,
          ...range,
          children,
        });
      }
    }
  }
}

function walkNode(
  node: Parser.SyntaxNode,
  source: string,
  lang: SupportedLanguage,
  parentQual: string | null,
  imports: string[],
  symbols: SymbolEntry[]
): void {
  // Handle Go multi-import blocks cleanly.
  if (lang === 'go' && node.type === 'import_declaration') {
    const specs = node.descendantsOfType('import_spec');
    if (specs.length > 0) {
      for (const spec of specs) {
        const pathNode = spec.childForFieldName('path');
        if (pathNode) imports.push(pathNode.text.replace(/^["`]|["`]$/g, ''));
      }
      return;
    }
  }

  if (IMPORT_TYPES.has(node.type) && !parentQual) {
    // Only capture actual imports/usings/includes as imports summary.
    if (
      node.type !== 'package_clause' &&
      node.type !== 'package_declaration' &&
      node.type !== 'namespace_declaration'
    ) {
      imports.push(extractImportSummary(node));
    } else if (node.type === 'namespace_declaration') {
      // C#/PHP namespaces contain classes and functions — recurse into body.
      const body = getBodyNode(node);
      if (body) {
        for (const child of body.namedChildren) {
          walkNode(child, source, lang, parentQual, imports, symbols);
        }
      }
      return;
    }
    return;
  }

  // Go `type Foo struct { ... }` / `type Bar interface { ... }`
  if (lang === 'go' && node.type === 'type_declaration') {
    const specs = node.namedChildren.filter((c) => c.type === 'type_spec');
    if (specs.length > 0) {
      for (const spec of specs) {
        walkNode(spec, source, lang, parentQual, imports, symbols);
      }
      return;
    }
  }

  if (CONTAINER_TYPES.has(node.type)) {
    const name = getNodeName(node, lang);
    const sig = getSignature(node, source);
    const range = getOuterRange(node);
    const qualifiedName = parentQual && name ? `${parentQual}.${name}` : name || sig;
    const children: SymbolEntry[] = [];
    const body = getBodyNode(node);
    if (body) {
      const nextQual = name || parentQual;
      for (const child of body.namedChildren) {
        walkNode(child, source, lang, nextQual, imports, children);
      }
    }
    const angularDecorators: string[] = [];
    if (lang === 'typescript' || lang === 'tsx') {
      const decNodes = node.namedChildren.filter((c) => c.type === 'decorator');
      const parentDecs =
        node.parent?.type === 'export_statement'
          ? node.parent.namedChildren.filter((c) => c.type === 'decorator')
          : [];
      for (const dec of [...parentDecs, ...decNodes]) {
        const m = /^@(Component|Injectable|Directive|Pipe|NgModule)\b/.exec(dec.text);
        if (!m) continue;
        const decKind = m[1];
        const sel = dec.text.match(/\bselector\s*:\s*['"]([^'"]+)['"]/)?.[1];
        const pipeName = dec.text.match(/\bname\s*:\s*['"]([^'"]+)['"]/)?.[1];
        const standalone = /\bstandalone\s*:\s*true\b/.test(dec.text) ? ' standalone' : '';
        const meta = sel ? ` "${sel}"` : pipeName ? ` "${pipeName}"` : '';
        angularDecorators.push(`@${decKind}${meta}${standalone}`);
      }
    }

    const baseSig =
      node.parent?.type === 'export_statement' && !sig.startsWith('export ')
        ? `export ${sig}`
        : sig;
    const finalSig =
      angularDecorators.length > 0
        ? `${angularDecorators.join(' ')} ${baseSig}`
        : baseSig;

    symbols.push({
      kind: node.type.replace(/_(declaration|definition|specifier|item|spec)$/, ''),
      name: name || qualifiedName,
      qualifiedName,
      signature: finalSig,
      ...range,
      children,
    });
    return;
  }

  if (CALLABLE_TYPES.has(node.type)) {
    // Skip anonymous arrow functions nested in expressions.
    if (node.type === 'arrow_function') return;
    const name = getNodeName(node, lang);
    if (!name && node.type !== 'constructor_declaration') return;
    const sig = getSignature(node, source);
    const range = getOuterRange(node);
    const qualifiedName =
      lang === 'go' && node.type === 'method_declaration'
        ? name
        : parentQual
          ? `${parentQual}.${name}`
          : name;
    const pythonRoutePrefix =
      lang === 'python' && node.parent?.type === 'decorated_definition'
        ? (() => {
            const dec = node.parent.namedChildren.find(
              (c) => c.type === 'decorator' && /\.(get|post|put|patch|delete|api_route)\s*\(/i.test(c.text)
            );
            if (!dec) return '';
            const rm = /\.(get|post|put|patch|delete|api_route)\s*\(\s*['"]([^'"]+)['"]/i.exec(dec.text);
            return rm ? `${rm[1].toUpperCase()} ${rm[2]} ` : '';
          })()
        : '';

    const finalSig =
      `${pythonRoutePrefix}${node.parent?.type === 'export_statement' && !sig.startsWith('export ') ? `export ${sig}` : sig}`;
    symbols.push({
      kind: node.type.includes('method')
        ? 'method'
        : node.type.includes('constructor')
          ? 'constructor'
          : 'function',
      name: name.includes('.') ? name.split('.').pop()! : name,
      qualifiedName,
      signature: finalSig,
      ...range,
      children: [],
    });
    return;
  }

  if (TYPE_ALIAS_TYPES.has(node.type)) {
    const name = getNodeName(node, lang);
    const sig = getSignature(node, source);
    const range = getOuterRange(node);
    const qualifiedName = parentQual && name ? `${parentQual}.${name}` : name || sig;
    const pythonRoutePrefix =
      lang === 'python' && node.parent?.type === 'decorated_definition'
        ? (() => {
            const dec = node.parent.namedChildren.find(
              (c) => c.type === 'decorator' && /\.(get|post|put|patch|delete|api_route)\s*\(/i.test(c.text)
            );
            if (!dec) return '';
            const rm = /\.(get|post|put|patch|delete|api_route)\s*\(\s*['"]([^'"]+)['"]/i.exec(dec.text);
            return rm ? `${rm[1].toUpperCase()} ${rm[2]} ` : '';
          })()
        : '';

    const finalSig =
      `${pythonRoutePrefix}${node.parent?.type === 'export_statement' && !sig.startsWith('export ') ? `export ${sig}` : sig}`;
    symbols.push({
      kind: 'type',
      name: name || qualifiedName,
      qualifiedName,
      signature: finalSig,
      ...range,
      children: [],
    });
    return;
  }

  if (VAR_DECL_TYPES.has(node.type) && !parentQual) {
    findExportedCallables(node, source, parentQual, symbols);
    return;
  }

  // Also capture helper functions declared inside Pinia setup stores.
  if (VAR_DECL_TYPES.has(node.type) && parentQual && (lang === 'typescript' || lang === 'tsx' || lang === 'javascript')) {
    findExportedCallables(node, source, parentQual, symbols);
    return;
  }

  // Detect Express/Router/Hono route registrations: `app.get('/path', ...)`
  if (
    node.type === 'expression_statement' &&
    (lang === 'javascript' || lang === 'typescript' || lang === 'tsx')
  ) {
    const call = node.namedChildren[0];
    if (call && call.type === 'call_expression') {
      const fn = call.childForFieldName('function');
      if (fn && fn.type === 'member_expression') {
        const methodProp = fn.childForFieldName('property')?.text?.toLowerCase();
        if (methodProp && ['get', 'post', 'put', 'patch', 'delete', 'all'].includes(methodProp)) {
          const args = call.childForFieldName('arguments')?.namedChildren ?? [];
          const firstArg = args[0];
          if (firstArg && (firstArg.type === 'string' || firstArg.type === 'template_string')) {
            const routePath = firstArg.text.replace(/^['"`]|['"`]$/g, '');
            if (routePath.startsWith('/')) {
              const range = getOuterRange(node);
              const label = `${methodProp.toUpperCase()} ${routePath}`;
              symbols.push({
                kind: 'route',
                name: label,
                qualifiedName: label,
                signature: label,
                ...range,
                children: [],
              });
              return;
            }
          }
        }
      }
      // Detect Vue Router: `createRouter({ routes: [ { path: '/foo', component: Bar }, ... ] })`
      if (fn && (fn.text === 'createRouter' || fn.text === 'defineRoutes')) {
        const routeObjs = call.descendantsOfType('object');
        let added = 0;
        for (const obj of routeObjs) {
          let routePath = '';
          let comp = '';
          for (const pair of obj.namedChildren) {
            if (pair.type !== 'pair') continue;
            const k = pair.childForFieldName('key')?.text;
            const v = pair.childForFieldName('value');
            if (!k || !v) continue;
            if (k === 'path' && (v.type === 'string' || v.type === 'template_string')) {
              routePath = v.text.replace(/^['"`]|['"`]$/g, '');
            } else if (k === 'component') {
              comp = v.text.length > 32 ? `${v.text.slice(0, 31)}…` : v.text;
            }
          }
          if (routePath && (routePath.startsWith('/') || comp)) {
            const range = getOuterRange(obj);
            const label = comp ? `route ${routePath} → ${comp}` : `route ${routePath}`;
            symbols.push({
              kind: 'route',
              name: routePath,
              qualifiedName: `route:${routePath}`,
              signature: label,
              ...range,
              children: [],
            });
            added++;
          }
        }
        if (added > 0) return;
      }
    }
  }

  // Detect Vue Router top-level `const routes = [ { path: '/foo', component: Bar }, ... ]`
  if (
    (lang === 'typescript' || lang === 'javascript' || lang === 'tsx') &&
    (node.type === 'lexical_declaration' || node.type === 'variable_declaration') &&
    !parentQual
  ) {
    for (const declarator of node.namedChildren) {
      if (declarator.type !== 'variable_declarator') continue;
      const dName = declarator.childForFieldName('name')?.text ?? '';
      const dVal = declarator.childForFieldName('value');
      if (/routes/i.test(dName) && dVal?.type === 'array') {
        let added = 0;
        for (const obj of dVal.descendantsOfType('object')) {
          let routePath = '';
          let comp = '';
          for (const pair of obj.namedChildren) {
            if (pair.type !== 'pair') continue;
            const k = pair.childForFieldName('key')?.text;
            const v = pair.childForFieldName('value');
            if (!k || !v) continue;
            if (k === 'path' && (v.type === 'string' || v.type === 'template_string')) {
              routePath = v.text.replace(/^['"`]|['"`]$/g, '');
            } else if (k === 'component') {
              comp = v.text.length > 32 ? `${v.text.slice(0, 31)}…` : v.text;
            }
          }
          if (routePath && (routePath.startsWith('/') || comp)) {
            const range = getOuterRange(obj);
            const label = comp ? `route ${routePath} → ${comp}` : `route ${routePath}`;
            symbols.push({
              kind: 'route',
              name: routePath,
              qualifiedName: `route:${routePath}`,
              signature: label,
              ...range,
              children: [],
            });
            added++;
          }
        }
        if (added > 0) return;
      }
    }
  }

  // Detect Laravel PHP routes: `Route::get('/api/orders', [OrderController::class, 'index']);`
  if (lang === 'php' && node.type === 'expression_statement') {
    const m = /Route::(get|post|put|patch|delete|any|resource|apiResource)\s*\(\s*['"]([^'"]+)['"]/i.exec(node.text);
    if (m) {
      const range = getOuterRange(node);
      const label = `${m[1].toUpperCase()} ${m[2]}`;
      symbols.push({
        kind: 'route',
        name: label,
        qualifiedName: label,
        signature: label,
        ...range,
        children: [],
      });
      return;
    }
  }

  // Recurse through transparent wrappers (export_statement, decorated_definition, program, etc.)
  if (WRAPPER_TYPES.has(node.type)) {
    for (const child of node.namedChildren) {
      walkNode(child, source, lang, parentQual, imports, symbols);
    }
    return;
  }

  // Handle C# file-scoped namespace declarations (recurse into child declarations if nested)
  if (lang === 'c_sharp' && node.type === 'file_scoped_namespace_declaration') {
    for (const child of node.namedChildren) {
      walkNode(child, source, lang, parentQual, imports, symbols);
    }
    return;
  }
}

function outlineSql(source: string, file: string): OutlineResult {
  const lines = source.split(/\r?\n/);
  const symbols: SymbolEntry[] = [];
  const stmtRe =
    /^\s*(CREATE(?:\s+OR\s+REPLACE)?\s+(?:TEMP(?:ORARY)?\s+)?(?:TABLE|VIEW|INDEX|UNIQUE\s+INDEX|FUNCTION|PROCEDURE|TRIGGER|TYPE|SCHEMA)(?:\s+IF\s+NOT\s+EXISTS)?\s+([A-Za-z0-9_."`[\]]+))/i;

  // Build line-start byte offsets once.
  const offsets: number[] = [];
  let cursor = 0;
  for (const line of lines) {
    offsets.push(cursor);
    cursor += line.length + 1;
  }

  for (let i = 0; i < lines.length; i++) {
    const m = stmtRe.exec(lines[i]);
    if (!m) continue;
    const header = collapseWs(m[1]);
    const rawName = m[2].replace(/["`[\]]/g, '');
    let end = i;
    while (end < lines.length && !lines[end].includes(';')) end++;
    if (end >= lines.length) end = lines.length - 1;
    const startIndex = offsets[i];
    const endIndex = offsets[end] + lines[end].length;
    symbols.push({
      kind: header.toLowerCase().includes('table')
        ? 'table'
        : header.toLowerCase().includes('view')
          ? 'view'
          : header.toLowerCase().includes('function') || header.toLowerCase().includes('procedure')
            ? 'function'
            : 'sql',
      name: rawName,
      qualifiedName: rawName,
      signature: header,
      startLine: i + 1,
      endLine: end + 1,
      startIndex,
      endIndex,
      children: [],
    });
    i = end;
  }

  const formatted = formatOutline(file, 'sql', lines.length, [], symbols);
  return { file, language: 'sql', totalLines: lines.length, imports: [], symbols, formatted };
}

function formatSymbolLines(entries: SymbolEntry[], indent = 0): string[] {
  const pad = '  '.repeat(indent);
  const out: string[] = [];
  for (const sym of entries) {
    const range = sym.startLine === sym.endLine ? `L${sym.startLine}` : `L${sym.startLine}-L${sym.endLine}`;
    out.push(`${pad}${sym.signature} ${range}`);
    if (sym.children.length > 0) {
      out.push(...formatSymbolLines(sym.children, indent + 1));
    }
  }
  return out;
}

function formatOutline(
  file: string,
  lang: SupportedLanguage,
  totalLines: number,
  imports: string[],
  symbols: SymbolEntry[]
): string {
  const header = `# ${file} (${SHORT_LANG[lang]}, ${totalLines}L)`;
  const lines = [header];
  if (imports.length > 0) {
    const unique = Array.from(new Set(imports));
    const shown = unique.slice(0, 8).join(', ');
    const more = unique.length > 8 ? `, +${unique.length - 8}` : '';
    lines.push(`imports: ${imports.length} (${shown}${more})`);
  }
  lines.push(...formatSymbolLines(symbols));
  return lines.join('\n');
}

function offsetSymbolLines(entries: SymbolEntry[], lineOffset: number, byteOffset: number): SymbolEntry[] {
  return entries.map((e) => ({
    ...e,
    startLine: e.startLine + lineOffset,
    endLine: e.endLine + lineOffset,
    startIndex: e.startIndex + byteOffset,
    endIndex: e.endIndex + byteOffset,
    children: offsetSymbolLines(e.children, lineOffset, byteOffset),
  }));
}

async function outlineVue(source: string, file: string): Promise<OutlineResult> {
  const totalLines = countLines(source);
  const imports: string[] = [];
  const symbols: SymbolEntry[] = [];

  const lineOfIndex = (idx: number): number => {
    let line = 1;
    for (let i = 0; i < idx && i < source.length; i++) {
      if (source.charCodeAt(i) === 10) line++;
    }
    return line;
  };
  const sections: string[] = [];

  // Capture top-level <template> span safely (handles nested <template v-if> inside SFC).
  const tplOpenMatch = /^<template\b[^>]*>/im.exec(source);
  const tplCloseIdx = source.lastIndexOf('</template>');
  const templateComponents: string[] = [];
  if (tplOpenMatch && tplCloseIdx > tplOpenMatch.index) {
    const tplEnd = tplCloseIdx + '</template>'.length - 1;
    sections.push(`template L${lineOfIndex(tplOpenMatch.index)}-L${lineOfIndex(tplEnd)}`);
    const tplInner = source.slice(tplOpenMatch.index + tplOpenMatch[0].length, tplCloseIdx);
    const seen = new Set<string>();
    for (const tm of tplInner.matchAll(/<([A-Z][A-Za-z0-9]+|[a-z]+-[a-z0-9-]+)\b/g)) {
      const comp = tm[1];
      if (!seen.has(comp)) {
        seen.add(comp);
        templateComponents.push(comp);
      }
    }
  }

  // Match top-level SFC <script> and <style> blocks.
  const blockRe = /^<(script|style)\b([^>]*)>([\s\S]*?)^<\/\1>/gim;
  let m: RegExpExecArray | null;

  while ((m = blockRe.exec(source)) !== null) {
    const tag = m[1].toLowerCase();
    const attrs = m[2] ?? '';
    const inner = m[3] ?? '';
    const blockStartLine = lineOfIndex(m.index);
    const blockEndLine = lineOfIndex(m.index + m[0].length - 1);

    if (tag === 'style') {
      const scoped = /\bscoped\b/.test(attrs) ? ' scoped' : '';
      sections.push(`style${scoped} L${blockStartLine}-L${blockEndLine}`);
      continue;
    }

    // <script> or <script setup lang="ts">
    const innerStartIdx = m.index + m[0].indexOf('>') + 1;
    const innerStartLine = lineOfIndex(innerStartIdx);
    const isTs = /\blang\s*=\s*["']tsx?["']/i.test(attrs);
    const isTsx = /\blang\s*=\s*["']tsx["']/i.test(attrs);
    const scriptLang: SupportedLanguage = isTsx ? 'tsx' : isTs ? 'typescript' : 'javascript';
    const setupTag = /\bsetup\b/.test(attrs) ? ' setup' : '';
    sections.push(`script${setupTag}${isTs ? ' ts' : ''} L${blockStartLine}-L${blockEndLine}`);

    const parsed = await outlineSource(inner, scriptLang, file);
    imports.push(...parsed.imports);
    symbols.push(...offsetSymbolLines(parsed.symbols, innerStartLine - 1, innerStartIdx));
  }

  const header = `# ${file} (vue, ${totalLines}L)`;
  const lines = [header];
  if (sections.length > 0) lines.push(`sfc: ${sections.join(' · ')}`);
  if (templateComponents.length > 0) {
    const shown = templateComponents.slice(0, 10).join(', ');
    const more = templateComponents.length > 10 ? `, +${templateComponents.length - 10}` : '';
    lines.push(`uses: ${shown}${more}`);
  }
  if (imports.length > 0) {
    const unique = Array.from(new Set(imports));
    const shown = unique.slice(0, 8).join(', ');
    const more = unique.length > 8 ? `, +${unique.length - 8}` : '';
    lines.push(`imports: ${imports.length} (${shown}${more})`);
  }
  lines.push(...formatSymbolLines(symbols));

  return { file, language: 'vue', totalLines, imports, symbols, formatted: lines.join('\n') };
}

function outlineAngularHtml(source: string, file: string): OutlineResult {
  const lines = source.split(/\r?\n/);
  const symbols: SymbolEntry[] = [];
  const tags = new Set<string>();
  let controlBlocks = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/@(?:if|else|for|switch|defer)\b/.test(line)) controlBlocks++;
    const tagMatches = line.matchAll(/<((?:app|mat|nz|p)-[a-z0-9-]+)\b/gi);
    for (const m of tagMatches) tags.add(m[1].toLowerCase());
  }

  const out: string[] = [`# ${file} (ng-html, ${lines.length}L)`];
  if (tags.size > 0) out.push(`components: ${Array.from(tags).slice(0, 12).join(', ')}`);
  if (controlBlocks > 0) out.push(`control-flow: ${controlBlocks} block(s) (@if/@for/@switch/@defer)`);
  const events = Array.from(source.matchAll(/\(([a-zA-Z0-9._-]+)\)\s*=/g)).map((m) => `(${m[1]})`);
  const uniqueEvents = Array.from(new Set(events)).slice(0, 10);
  if (uniqueEvents.length > 0) out.push(`events: ${uniqueEvents.join(', ')}`);

  return { file, language: 'angular_html', totalLines: lines.length, imports: [], symbols, formatted: out.join('\n') };
}

export async function outlineSource(
  source: string,
  lang: SupportedLanguage,
  file = '<stdin>'
): Promise<OutlineResult> {
  if (lang === 'sql') {
    return outlineSql(source, file);
  }
  if (lang === 'vue') {
    return outlineVue(source, file);
  }
  if (lang === 'angular_html') {
    return outlineAngularHtml(source, file);
  }

  const tree = await parseSource(source, lang);
  const imports: string[] = [];
  const symbols: SymbolEntry[] = [];

  for (const child of tree.rootNode.namedChildren) {
    walkNode(child, source, lang, null, imports, symbols);
  }

  tree.delete();

  const totalLines = countLines(source);
  const formatted = formatOutline(file, lang, totalLines, imports, symbols);

  return { file, language: lang, totalLines, imports, symbols, formatted };
}

export function flattenSymbols(entries: SymbolEntry[]): SymbolEntry[] {
  const out: SymbolEntry[] = [];
  for (const entry of entries) {
    out.push(entry);
    if (entry.children.length > 0) {
      out.push(...flattenSymbols(entry.children));
    }
  }
  return out;
}
