// Validates tool arguments against the subset of JSON Schema used in contract/tools.json.
type Schema = {
  type?: string; properties?: Record<string, Schema>; required?: string[]; additionalProperties?: boolean;
  items?: Schema; minItems?: number; maxItems?: number; enum?: unknown[]; maxLength?: number; pattern?: string;
  format?: string; contentEncoding?: string; minimum?: number; maximum?: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const B64 = /^[A-Za-z0-9+/\r\n]*={0,2}$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/**
 * Every way the arguments break the tool's input schema (contract/tools.json), each a short message naming its path; none when they are
 * valid. Base64 file content is checked on its first 4,096 characters only: the tools check the decoded files themselves.
 */
export function validateArgs(schema: Schema, value: unknown, path = ''): string[] {
  const errs: string[] = [];
  const at = path || 'arguments';
  if (schema.type === 'object') {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return [`${at}: must be an object`];
    const obj = value as Record<string, unknown>;
    for (const r of schema.required ?? []) if (obj[r] === undefined) errs.push(`${path ? path + '.' : ''}${r}: is required`);
    for (const [k, v] of Object.entries(obj)) {
      const sub = schema.properties?.[k];
      if (!sub) {
        if (schema.additionalProperties === false) errs.push(`${path ? path + '.' : ''}${k}: is not allowed`);
        continue;
      }
      errs.push(...validateArgs(sub, v, path ? `${path}.${k}` : k));
    }
  } else if (schema.type === 'array') {
    if (!Array.isArray(value)) return [`${at}: must be an array`];
    if (schema.minItems !== undefined && value.length < schema.minItems) errs.push(`${at}: needs at least ${schema.minItems} item(s)`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errs.push(`${at}: allows at most ${schema.maxItems} item(s)`);
    value.forEach((v, i) => { if (schema.items) errs.push(...validateArgs(schema.items, v, `${at}[${i}]`)); });
  } else if (schema.type === 'string') {
    if (typeof value !== 'string') return [`${at}: must be a string`];
    if (schema.enum && !schema.enum.includes(value)) errs.push(`${at}: must be one of ${schema.enum.join(', ')}`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) errs.push(`${at}: is longer than ${schema.maxLength} characters`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errs.push(`${at}: has an invalid format`);
    if (schema.format === 'uuid' && !UUID.test(value)) errs.push(`${at}: must be a UUID`);
    if (schema.format === 'date-time' && !DATE_TIME.test(value)) errs.push(`${at}: must be an ISO 8601 date and time`);
    if (schema.contentEncoding === 'base64' && (value.length === 0 || !B64.test(value.slice(0, 4096)))) errs.push(`${at}: must be base64 file content`);
  } else if (schema.type === 'boolean') {
    if (typeof value !== 'boolean') errs.push(`${at}: must be true or false`);
  } else if (schema.type === 'integer' || schema.type === 'number') {
    if (typeof value !== 'number' || (schema.type === 'integer' && !Number.isInteger(value))) errs.push(`${at}: must be a ${schema.type}`);
    else {
      if (schema.enum && !schema.enum.includes(value)) errs.push(`${at}: must be one of ${schema.enum.join(', ')}`);
      if (schema.minimum !== undefined && value < schema.minimum) errs.push(`${at}: must be at least ${schema.minimum}`);
      if (schema.maximum !== undefined && value > schema.maximum) errs.push(`${at}: must be at most ${schema.maximum}`);
    }
  }
  return errs;
}
