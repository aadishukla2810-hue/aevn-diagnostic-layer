// The native recorder owns elapsed time; pause/resume must never use wall time.
export function recordingElapsed(snapshot, now = Date.now()) {
  const seconds = Number(snapshot.elapsedSeconds)
  if (snapshot.elapsedSeconds != null && Number.isFinite(seconds)) {
    const updated = Date.parse(snapshot.updatedAt)
    const tick = snapshot.status === 'recording' && Number.isFinite(updated)
      ? Math.min(2, Math.max(0, (now - updated) / 1000)) : 0
    return Math.max(0, Math.floor(seconds + tick))
  }
  // Older builds do not publish a pause-aware timer. Avoid an invented value.
  return 0
}
