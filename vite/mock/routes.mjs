import { authRoutes } from './auth.mjs';
import { equipmentRoutes } from './equipment.mjs';

export const routes = [...authRoutes, ...equipmentRoutes];
