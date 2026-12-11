import express from 'express';
import { createAuthenticateMiddleware, requireRole } from '../../shared/auth.middleware.js';
import { validateBody } from '../../shared/validate.js';
import { createNotesControllers } from './notes.controller.js';
import {
  AddNoteItemsSchema,
  CreateNoteSchema,
  ParseWhatsappSchema,
  PayNoteSchema,
} from './notes.schema.js';

export function createNotesRouter({ repo, jwtSecret } = {}) {
  const router = express.Router();
  const authenticate = createAuthenticateMiddleware({ jwtSecret });
  const controllers = createNotesControllers(repo);

  router.use(authenticate, requireRole('owner', 'employee'));

  router.get('/catalog', controllers.catalog);
  router.post('/parse-whatsapp', validateBody(ParseWhatsappSchema), controllers.parseWhatsapp);
  router.get('/', controllers.list);
  router.get('/:id', controllers.getById);
  router.post('/', validateBody(CreateNoteSchema), controllers.create);
  router.post('/:id/items', validateBody(AddNoteItemsSchema), controllers.addItems);
  router.post('/:id/pay', validateBody(PayNoteSchema), controllers.pay);

  return router;
}
