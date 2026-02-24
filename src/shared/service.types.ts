import type { JsonObject, JsonValue } from "./json.types.ts";

/**
 * A service method takes a JSON-serializable input and returns a JSON-serializable output.
 * This constraint ensures every service method can be exposed over HTTP, WebSocket, IPC, etc.
 */
export type ServiceMethod<
  TInput extends JsonObject = JsonObject,
  TOutput extends JsonValue = JsonValue,
> = (input: TInput) => Promise<TOutput>;

/**
 * A service definition: a named collection of methods with serializable contracts.
 */
export type ServiceDefinition = Readonly<Record<string, ServiceMethod>>;

/**
 * Result envelope for service responses. Every service method returns this shape
 * to provide consistent error handling across transport layers.
 */
export type ServiceResult<T extends JsonValue> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: ServiceError };

export type ServiceError = {
  readonly code: string;
  readonly message: string;
  readonly details?: JsonObject;
};

export function ok<T extends JsonValue>(data: T): ServiceResult<T> {
  return { ok: true, data };
}

export function err<T extends JsonValue>(
  code: string,
  message: string,
  details?: JsonObject,
): ServiceResult<T> {
  return { ok: false, error: { code, message, ...(details !== undefined ? { details } : {}) } };
}
