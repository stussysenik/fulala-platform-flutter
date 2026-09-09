/**
 * Result<T, E> — the typed-error discipline from Stack A's Effect service,
 * distilled to its essence without the Effect runtime. Every fallible
 * operation returns a Result; callers branch on `ok`, never catch strings.
 *
 *   const result = await createIntent(input);
 *   if (!result.ok) return reply.code(402).send({ error: result.error });
 *   return reply.send(result.value);
 */
export type Result<T, E = ApiError> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

/** Discriminated API error — carries an HTTP status + machine-readable code. */
export type ApiError = {
  status: number;
  code: string;
  message: string;
  details?: unknown;
};

export function apiError(
  status: number,
  code: string,
  message: string,
  details?: unknown,
): ApiError {
  return { status, code, message, details };
}

/** Narrow a Result in a single expression; throws a typed sentinel otherwise. */
export function unwrap<T>(result: Result<T>): T {
  if (result.ok) return result.value;
  throw new Error(`Unwrap failed: ${result.error.code}`);
}
