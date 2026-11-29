// Development only: React's "There was an error during concurrent rendering but React was able to recover…" warning
// hides the real error in `error.cause`. Print the cause (message + first stack lines) next to it, so the Metro log
// says which component actually failed. No effect in production builds.
type WithCause = Error & { cause?: unknown };

if (__DEV__) {
  const withCause = (log: (...a: unknown[]) => void) => (...args: unknown[]) => {
    log(...args);
    for (const a of args) {
      const c = a instanceof Error ? (a as WithCause).cause : undefined;
      if (c) {
        const e = c instanceof Error ? c : new Error(String(c));
        log('[cause]', e.message, '\n' + (e.stack ?? '').split('\n').slice(0, 8).join('\n'));
      }
    }
  };
  console.warn = withCause(console.warn.bind(console));
  console.error = withCause(console.error.bind(console));
}

export {};
