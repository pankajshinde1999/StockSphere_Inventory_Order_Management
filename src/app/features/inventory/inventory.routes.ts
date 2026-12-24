import { Routes } from '@angular/router';

export const INVENTORY_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'stock' },
  { path: 'stock', title: 'Stock', loadComponent: () => import('./pages/stock/stock').then((m) => m.StockPage) },
  { path: 'movements', title: 'Stock movements', loadComponent: () => import('./pages/movements/movements').then((m) => m.MovementsPage) },
  { path: 'warehouses', title: 'Warehouses', loadComponent: () => import('./pages/warehouses/warehouses').then((m) => m.WarehousesPage) },
];
