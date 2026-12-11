import { notesRepository } from './notes.repository.js';
import {
  addItemsToNote,
  createNote,
  getNoteById,
  listNotes,
  payOrderNote,
  previewWhatsappOrder,
} from './notes.service.js';

export function createNotesControllers(repo = notesRepository) {
  return {
    async catalog(_req, res, next) {
      try {
        const products = await repo.getActiveProducts();
        res.status(200).json({ success: true, data: products });
      } catch (err) {
        next(err);
      }
    },
    async parseWhatsapp(req, res, next) {
      try {
        const preview = await previewWhatsappOrder(req.body.text, repo);
        res.status(200).json({ success: true, data: preview });
      } catch (err) {
        next(err);
      }
    },

    async list(req, res, next) {
      try {
        const { status, sessionId } = req.query;
        const notes = await listNotes({ status, sessionId }, repo);
        res.status(200).json({ success: true, data: notes });
      } catch (err) {
        next(err);
      }
    },

    async getById(req, res, next) {
      try {
        const note = await getNoteById(req.params.id, repo);
        res.status(200).json({ success: true, data: note });
      } catch (err) {
        next(err);
      }
    },

    async create(req, res, next) {
      try {
        const note = await createNote(req.body, req.user, repo);
        res.status(201).json({ success: true, data: note });
      } catch (err) {
        next(err);
      }
    },

    async addItems(req, res, next) {
      try {
        const note = await addItemsToNote(req.params.id, req.body, repo);
        res.status(200).json({ success: true, data: note });
      } catch (err) {
        next(err);
      }
    },

    async pay(req, res, next) {
      try {
        const result = await payOrderNote(req.params.id, req.body, repo);
        res.status(200).json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },
  };
}
