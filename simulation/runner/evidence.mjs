export function employeeCompleted({exitCode,timedOut,summary,observed,acted,before,after}){
 return exitCode===0&&!timedOut&&!!summary&&observed>0&&acted>0&&
  Number(after?.committedChanges)>Number(before?.committedChanges);
}
