import { Injectable } from '@angular/core';
import { BaseApiService } from '../../../core/http/base-api.service';
import { AuditLog } from './audit.models';

@Injectable({ providedIn: 'root' })
export class AuditLogApi extends BaseApiService<AuditLog> {
  protected readonly resource = 'auditLogs';
}
