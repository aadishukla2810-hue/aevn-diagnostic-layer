// Child-process errors contain full command arguments, which can include credentials.
export function publicError(error) {
  if (error?.cmd || error?.stdout !== undefined || error?.stderr !== undefined || error?.syscall) {
    return 'Workspace operation failed; recording segments are preserved. Check the service locally.';
  }
  return String(error?.message || 'Workspace operation failed').slice(0, 300);
}

export function checkViewerAction(input) {
  if (input.action !== 'computer' || input.command?.action !== 'observe') {
    throw Error('Viewer access is read only');
  }
}
