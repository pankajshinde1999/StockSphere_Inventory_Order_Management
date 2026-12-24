import { User } from '../../../core/auth/auth.models';
import { Auditable } from '../../../core/models';

export interface AppUser extends User, Auditable {
  /** only sent on create / password reset; never returned by the API */
  password?: string;
}
