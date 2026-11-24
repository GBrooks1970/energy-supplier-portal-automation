import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import Ajv, { type ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';

interface OpenApiDocument {
  components: {
    schemas: Record<string, Record<string, unknown>>;
  };
}

const specPath = path.resolve(__dirname, '../../openapi/energy-portal.v1.yaml');
const rawSpec = yaml.load(fs.readFileSync(specPath, 'utf8')) as OpenApiDocument;

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

for (const [name, schema] of Object.entries(rawSpec.components.schemas)) {
  ajv.addSchema(schema, `#/components/schemas/${name}`);
}

const validators = new Map<string, ValidateFunction>();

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
