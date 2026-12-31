/** Reflect only confirmed batches locally, even if a later request fails. */
export async function applyBatches(
  ids: string[],
  request: (batch: string[]) => Promise<unknown>,
  commit: (batch: string[]) => void
) {
  for (let i = 0; i < ids.length; i += 100) {
    const batch = ids.slice(i, i + 100);
    await request(batch);
    commit(batch);
  }
}

/** The function stops after its time budget. Repeating the same selection skips rows already deleted. */
export async function finishDeletion(request: () => Promise<{ isDone: boolean }>) {
  for (;;) {
    const { isDone } = await request();
    if (isDone) return;
  }
}
