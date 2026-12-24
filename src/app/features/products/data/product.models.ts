import { Auditable, Identifiable } from '../../../core/models';
import { Category } from '../../categories/data/category.models';

export type ProductStatus = 'ACTIVE' | 'INACTIVE' | 'DISCONTINUED';
export const PRODUCT_STATUSES: readonly ProductStatus[] = ['ACTIVE', 'INACTIVE', 'DISCONTINUED'];

export const UNITS = ['PCS', 'BOX', 'KG', 'LTR', 'MTR', 'SET'] as const;
export type Unit = (typeof UNITS)[number];

export const GST_RATES = [0, 5, 12, 18, 28] as const;

export interface Product extends Identifiable, Auditable {
  sku: string;
  name: string;
  categoryId: number;
  unit: Unit;
  hsnCode: string;
  gstRate: number;
  costPrice: number;
  sellingPrice: number;
  mrp: number;
  reorderLevel: number;
  status: ProductStatus;
  description: string;
  imageUrl: string;
  category?: Category;
}

export type ProductInput = Omit<Product, 'id' | 'category'>;
