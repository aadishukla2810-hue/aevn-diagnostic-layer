import test from 'node:test';
import assert from 'node:assert/strict';
import {CODEX_OWNER,coordinatorRequest,checkEmployeeRequest} from '../codex-access.mjs';
test('coordinator has no employee computer tool and cannot choose another owner',()=>{
 assert.equal(coordinatorRequest({action:'create',owner:'someone-else'}).owner,CODEX_OWNER);
 assert.throws(()=>coordinatorRequest({action:'computer'}));
});
test('worker access is computer-only, time-limited and revoked on stop',()=>{
 const run={owner:CODEX_OWNER},employee={status:'running',expiresAt:100};
 assert.doesNotThrow(()=>checkEmployeeRequest({action:'computer'},run,employee,50));
 for(const action of ['start','finish','create','status'])assert.throws(()=>checkEmployeeRequest({action},run,employee,50));
 assert.throws(()=>checkEmployeeRequest({action:'computer'},{owner:'other'},employee,50));
 assert.throws(()=>checkEmployeeRequest({action:'computer'},run,employee,101));
 assert.throws(()=>checkEmployeeRequest({action:'computer'},run,{...employee,status:'stopped'},50));
});
