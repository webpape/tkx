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

function getSignature(node: Parser.SyntaxNode, source: string, maxLen = 140): string {
  const body = node.childForFieldName('body');
  let raw: string;
  if (body && body.startIndex > node.startIndex) {
    raw = source.slice(node.startIndex, body.startIndex);
  } else {
    const firstNewline = node.text.indexOf('\n');
    raw = firstNewline === -1 ? node.text : node.text.slice(0, firstNewline);
  }
  // Remove trailing block/assignment punctuation cleanly.
  raw = collapseWs(raw).replace(/[\s{:;=]+$/, '');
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
      ).replace(/[\s=>]+$/, '');
      const range = getOuterRange(declNode);
      symbols.push({
        kind: 'function',
        name,
        qualifiedName,
        signature: rawSig.length > 140 ? `${rawSig.slice(0, 139)}…` : rawSig,
        ...range,
        children: [],
      });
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
    symbols.push({
      kind: node.type.replace(/_(declaration|definition|specifier|item|spec)$/, ''),
      name: name || qualifiedName,
      qualifiedName,
      signature:
        node.parent?.type === 'export_statement' && !sig.startsWith('export ')
          ? `export ${sig}`
          : sig,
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
    const finalSig =
      node.parent?.type === 'export_statement' && !sig.startsWith('export ')
        ? `export ${sig}`
        : sig;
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
    const finalSig =
      node.parent?.type === 'export_statement' && !sig.startsWith('export ')
        ? `export ${sig}`
        : sig;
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

export async function outlineSource(
  source: string,
  lang: SupportedLanguage,
  file = '<stdin>'
): Promise<OutlineResult> {
  if (lang === 'sql') {
    return outlineSql(source, file);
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
