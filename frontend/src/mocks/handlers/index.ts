import { authHandlers } from './auth';
import { catalogHandlers } from './catalog';
import { commerceHandlers } from './commerce';
import { partnerHandlers, proHandlers } from './workspaces';
import { adminHandlers } from './admin';
import { miscHandlers } from './misc';

export const handlers = [
  ...authHandlers,
  ...catalogHandlers,
  ...commerceHandlers,
  ...partnerHandlers,
  ...proHandlers,
  ...adminHandlers,
  ...miscHandlers,
];
