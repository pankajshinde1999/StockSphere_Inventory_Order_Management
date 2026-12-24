import { Auditable, Identifiable } from '../../../core/models';

export interface Category extends Identifiable, Auditable {
  name: string;
  code: string;
  description: string;
  /** present when fetched with `_embed=products` */
  products?: { id: number }[];
}
