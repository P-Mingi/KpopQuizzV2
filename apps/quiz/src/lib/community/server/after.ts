// Runs a function after the answer has gone (Next `after`), so slow side work never makes a fan wait: the write is already saved.
// Outside a request (a unit test) it simply runs now. Never throws. Shared by the chat routes, the journal of automatic decisions
// and the other write routes; chat-http.ts re-exports it under its old place.

export async function afterAnswer(fn: () => Promise<unknown>): Promise<void> {
  const safe = async (): Promise<void> => { try { await fn(); } catch { /* the client catches up by seq */ } };
  try {
    const { after } = await import('next/server');
    after(safe);
  } catch {
    await safe();
  }
}
