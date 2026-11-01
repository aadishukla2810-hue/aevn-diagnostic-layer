// Output cadence is a target; protection completion/acquisition is audited
// separately. Never label duplicated CFR frames as fresh screen observations.
export const DEFAULT_RECORDING_FPS = 5;
export function recordingFPS(value = DEFAULT_RECORDING_FPS) {
  const fps = Number(value);
  if (!Number.isInteger(fps) || fps < 1 || fps > 10) throw Error('Recording FPS must be an integer from 1 to 10');
  return fps;
}
export function probedFPS(stream) {
  const match = /^(\d+)\/(\d+)$/.exec(stream?.avg_frame_rate || '');
  const fps = match && Number(match[2]) > 0 ? Number(match[1]) / Number(match[2]) : NaN;
  return recordingFPS(fps);
}
export function encoderArguments(outputPattern, target = DEFAULT_RECORDING_FPS) {
  const fps=recordingFPS(target);
  return ['-hide_banner','-loglevel','warning','-use_wallclock_as_timestamps','1',
    '-f','image2pipe','-framerate',String(fps),'-vcodec','png','-i','pipe:0','-an',
    '-c:v','libx264','-preset','ultrafast','-crf','20','-threads','1','-pix_fmt','yuv420p',
    '-r',String(fps),'-fps_mode','cfr','-g',String(fps*2),'-f','segment',
    '-segment_time','60','-reset_timestamps','1',outputPattern];
}
export function captureTiming(previousAcquiredAt, audit, completedAt, fps) {
  const acquired = Date.parse(audit.capturedAt);
  const previous = Date.parse(previousAcquiredAt);
  return {
    targetFps: recordingFPS(fps),
    acquisitionIntervalMs: Number.isFinite(acquired) && Number.isFinite(previous) ? acquired - previous : null,
    protectedFrameAgeMs: Number.isFinite(acquired) ? Math.max(0, completedAt - acquired) : null,
    processingOverTargetMs: Math.max(0, audit.elapsedMs - 1000 / fps),
  };
}
