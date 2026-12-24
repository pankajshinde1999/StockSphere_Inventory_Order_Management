import { ErrorHandler, Injectable } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';

/** FR-33: logs unexpected client errors. Swap console for a logging API later. */
@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  handleError(error: unknown): void {
    // HTTP errors are already surfaced by errorInterceptor
    if (error instanceof HttpErrorResponse) return;
    const entry = {
      at: new Date().toISOString(),
      url: typeof location !== 'undefined' ? location.href : '',
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    };
    console.error('[StockSphere] Unhandled error', entry, error);
  }
}
