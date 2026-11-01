import test from 'node:test';
import assert from 'node:assert/strict';
import {employeeCompleted} from '../runner/evidence.mjs';
test('plausible summary and successful clicks are insufficient without saved work',()=>{
 const r={exitCode:0,timedOut:false,summary:'Saved the note',observed:2,acted:6,before:{committedChanges:0},after:{committedChanges:0}};
 assert.equal(employeeCompleted(r),false);
 assert.equal(employeeCompleted({...r,after:{committedChanges:2}}),true);
 assert.equal(employeeCompleted({...r,before:{committedChanges:2},after:{committedChanges:2}}),false);
 assert.equal(employeeCompleted({...r,after:{committedChanges:2},exitCode:1}),false);
 assert.equal(employeeCompleted({...r,after:undefined}),false);
});
