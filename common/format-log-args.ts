/**
 * Both loggers used to build a line with `args.join(" ")`, which turns every
 * object into "[object Object]" and every Error into a message without its
 * stack. Serialize properly instead so the log window has something to show.
 */
const formatLogArg = (arg: unknown): string => {
  if (typeof arg === "string") return arg;
  if (arg instanceof Error) {
    return arg.stack ?? `${arg.name}: ${arg.message}`;
  }
  if (arg === null || typeof arg !== "object") return String(arg);

  try {
    return JSON.stringify(arg, null, 2);
  } catch {
    // Circular references, BigInt, and friends.
    return String(arg);
  }
};

export const formatLogArgs = (args: unknown[]): string =>
  args.map(formatLogArg).join(" ");

export default formatLogArgs;
