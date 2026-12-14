import {recordRuntimeError} from './runtime_monitor.js';
export function logError(scope, error) {
  recordRuntimeError(scope,error);
  console.error(
    JSON.stringify({
      time: new Date().toISOString(),
      scope,
      code: /^[A-Za-z0-9_-]{1,48}$/.test(String(error?.code??'')) ? String(error.code) : 'ERROR',
      type: /^[A-Za-z0-9_-]{1,48}$/.test(String(error?.name??'')) ? String(error.name) : 'Error'
    })
  );
}

export class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
