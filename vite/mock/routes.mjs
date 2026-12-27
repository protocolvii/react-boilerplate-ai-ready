import { authRoutes } from './auth.mjs';
import { ok } from './helpers.mjs';

const hello = () => ok({ msg: 'Hello World!' });

export const routes = [...authRoutes, { operationId: 'hello', method: 'GET', path: '/hello', handler: hello }];
