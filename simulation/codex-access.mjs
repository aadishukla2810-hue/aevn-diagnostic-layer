// Independent of Command Center: the coordinator manages only its own runs;
// employee credentials permit only computer actions in one running workspace.
export const CODEX_OWNER = 'codex-simulation';
export function coordinatorRequest(input) {
  if (!['health','create','start','stop','status','finish'].includes(input.action))
    throw Error('Coordinator cannot use employee computer tools');
  return {...input, owner: CODEX_OWNER};
}
export function checkEmployeeRequest(input, run, employee, now = Date.now()) {
  if (run.owner !== CODEX_OWNER || input.action !== 'computer' ||
      !employee || employee.status !== 'running' || now > employee.expiresAt)
    throw Error('Unauthorized or expired employee access');
}
