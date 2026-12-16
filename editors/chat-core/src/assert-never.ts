/** Ends a `switch` over a union: a case left out is a type error here. At run time
 *  (a message from a newer host or view) it throws with the value it did not know. */
export function assertNever(value: never, what = 'value'): never {
  throw new Error(`unknown ${what}: ${JSON.stringify(value)}`);
}
