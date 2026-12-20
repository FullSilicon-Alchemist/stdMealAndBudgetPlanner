import { Router } from 'express';
import { ok, validationError } from '../services/http.js';
import { requireAuth } from '../services/security.js';
import { buildSummary } from '../services/summary.js';
import { validateBudget } from '../services/validation.js';

export function createMeRouter(config) {
  const router = Router();
  router.use(requireAuth(config));

  router.get('/summary', async (req, res, next) => {
    try {
      const summary = await buildSummary(req.user);
      return ok(res, summary);
    } catch (err) {
      return next(err);
    }
  });

  router.put('/budget', async (req, res, next) => {
    try {
      const { data, fields } = validateBudget(req.body);
      if (Object.keys(fields).length > 0) return next(validationError(fields));

      req.user.weeklyBudget = data.budget;
      await req.user.save();
      return ok(res, { user: req.user.toPublic() });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
