/**
 * Strict JSON-serializable type system.
 *
 * All service boundaries must use these types exclusively to guarantee
 * that any service can be exposed over HTTP without modification.
 */

export type JsonPrimitive = string | number | boolean | null;

export type JsonArray = ReadonlyArray<JsonValue>;

export type JsonObject = { readonly [key: string]: JsonValue };

export type JsonValue = JsonPrimitive | JsonArray | JsonObject;

/**
 * Branded type that marks a value as having been validated for JSON serialization.
 * Use `asSerializable()` to produce these from raw data.
 */
export type Serializable<T extends JsonValue> = T & { readonly __serializable: true };

export function asSerializable<T extends JsonValue>(value: T): Serializable<T> {
  return value as Serializable<T>;
}

/**
 * Round-trips a value through JSON to strip non-serializable properties
 * and verify the value survives serialization.
 */
export function ensureSerializable<T extends JsonValue>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
