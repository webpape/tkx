import { parseModelSpec, type ModelDef } from './schema.js';
import { generateModels, resolveGenTarget, type GenTarget, type GenerateOptions } from './generators.js';

export {
  parseModelSpec,
  pascalCase,
  camelCase,
  snakeCase,
  enumMemberName,
  type FieldType,
  type DefaultValue,
  type ModelField,
  type ModelDef,
} from './schema.js';

export {
  generateModels,
  resolveGenTarget,
  type GenTarget,
  type GenerateOptions,
} from './generators.js';

export function genFromSpec(spec: string, target: string, variant?: string): { target: GenTarget; models: ModelDef[]; code: string } {
  const resolved = resolveGenTarget(target);
  if (!resolved) {
    throw new Error(`Unsupported target "${target}". Use: ts, js, py, java, cs, go, rs, php, sql, c, cpp`);
  }
  const models = parseModelSpec(spec);
  const code = generateModels(models, { target: resolved, variant });
  return { target: resolved, models, code };
}
