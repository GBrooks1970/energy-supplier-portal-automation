import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import Ajv2020, { type ValidateFunction } from 'ajv/dist/2020';
import addFormats from 'ajv-formats';

interface OpenApiMediaType {
  schema?: Record<string, unknown>;
}

interface OpenApiResponseObject {
  $ref?: string;
  description?: string;
  content?: Record<string, OpenApiMediaType>;
}

interface OpenApiOperation {
  responses?: Record<string, OpenApiResponseObject>;
}

interface OpenApiDocument {
  paths: Record<string, Record<string, OpenApiOperation>>;
  components: {
    responses?: Record<string, OpenApiResponseObject>;
    schemas: Record<string, Record<string, unknown>>;
  };
}

const specPath = path.resolve(__dirname, '../../openapi/energy-portal.v1.yaml');
const rawSpec = yaml.load(fs.readFileSync(specPath, 'utf8')) as OpenApiDocument;

const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);
// Register OpenAPI 3.1 annotation-only keyword while keeping Ajv strict mode enabled.
ajv.addKeyword('example');

for (const [name, schema] of Object.entries(rawSpec.components.schemas)) {
  ajv.addSchema(schema, `#/components/schemas/${name}`);
}

const validators = new Map<string, ValidateFunction>();

export function listComponentSchemas(): string[] {
  return Object.keys(rawSpec.components.schemas);
}

export function assertMatchesSchema(schemaName: string, payload: unknown): void {
  const ref = `#/components/schemas/${schemaName}`;
  let validate = validators.get(ref);
  if (!validate) {
    validate = ajv.getSchema(ref);
    if (!validate) {
      throw new Error(`OpenAPI schema '${schemaName}' not found in ${specPath}`);
    }
    validators.set(ref, validate);
  }

  const valid = validate(payload);
  if (!valid) {
    throw new Error(
      `Payload failed OpenAPI schema '${schemaName}': ${ajv.errorsText(validate.errors)}`,
    );
  }
}

function resolveResponseSpec(responseObj: OpenApiResponseObject): OpenApiResponseObject {
  if (!responseObj.$ref) {
    return responseObj;
  }
  const prefix = '#/components/responses/';
  if (!responseObj.$ref.startsWith(prefix)) {
    throw new Error(`Unsupported response $ref '${responseObj.$ref}' in ${specPath}`);
  }
  const name = responseObj.$ref.slice(prefix.length);
  const resolved = rawSpec.components.responses?.[name];
  if (!resolved) {
    throw new Error(`OpenAPI component response '${name}' not found in ${specPath}`);
  }
  return resolved;
}

export function assertMatchesOperationResponse(
  method: string,
  pathTemplate: string,
  status: number,
  contentType: string | undefined,
  payload?: unknown,
): void {
  const normalizedMethod = method.toLowerCase();
  const pathItem = rawSpec.paths[pathTemplate];
  if (!pathItem) {
    throw new Error(`OpenAPI path '${pathTemplate}' not found in ${specPath}`);
  }

  const operation = pathItem[normalizedMethod];
  if (!operation) {
    throw new Error(`OpenAPI operation '${method.toUpperCase()} ${pathTemplate}' not found in ${specPath}`);
  }

  const rawResponse = operation.responses?.[String(status)];
  if (!rawResponse) {
    throw new Error(
      `HTTP status ${status} is not declared for '${method.toUpperCase()} ${pathTemplate}' in ${specPath}`,
    );
  }

  const responseSpec = resolveResponseSpec(rawResponse);
  if (!responseSpec.content) {
    return;
  }

  const normalizedContentType = (contentType ?? '').split(';')[0].trim().toLowerCase();
  const mediaTypeSpec = responseSpec.content[normalizedContentType];
  if (!mediaTypeSpec) {
    const allowed = Object.keys(responseSpec.content).join(', ');
    throw new Error(
      `Content-Type '${normalizedContentType || '(missing)'}' is not declared for '${method.toUpperCase()} ${pathTemplate}' (${status}); expected one of: ${allowed}`,
    );
  }

  const schema = mediaTypeSpec.schema;
  if (!schema) {
    return;
  }

  const ref = typeof schema.$ref === 'string' ? schema.$ref : null;
  if (ref && ref.startsWith('#/components/schemas/')) {
    const schemaName = ref.slice('#/components/schemas/'.length);
    assertMatchesSchema(schemaName, payload);
    return;
  }

  const inlineKey = `${normalizedMethod}:${pathTemplate}:${status}:${normalizedContentType}`;
  let validate = validators.get(inlineKey);
  if (!validate) {
    validate = ajv.compile(schema);
    validators.set(inlineKey, validate);
  }
  if (!validate(payload)) {
    throw new Error(
      `Payload failed inline OpenAPI schema for '${method.toUpperCase()} ${pathTemplate}' (${status}): ${ajv.errorsText(validate.errors)}`,
    );
  }
}
