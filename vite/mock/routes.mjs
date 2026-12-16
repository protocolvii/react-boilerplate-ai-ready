import { authRoutes } from './auth.mjs';
import { equipmentCategoryRoutes } from './equipment-category.mjs';

export const routes = [...authRoutes, ...equipmentCategoryRoutes];
