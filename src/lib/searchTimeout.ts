export const SEARCH_CLIENT_TIMEOUT_MS = 9500;
export const SEARCH_SERVER_TIMEOUT_MS = 8000;

export async function withTimeout<T>(operation: () => Promise<T>, timeoutMs: number, onTimeout = () => {}): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('Operation timed out'));
          onTimeout();
        }, timeoutMs);
      }),
      Promise.resolve().then(operation),
    ]);
    if (Date.now() >= deadline) {
      onTimeout();
      throw new Error('Operation timed out');
    }
    return result;
  } finally {
    clearTimeout(timer);
  }
}
