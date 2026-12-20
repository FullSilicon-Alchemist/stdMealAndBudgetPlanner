import { Router } from 'express';
import { DAY_ORDER, SAMPLE_MEALS, TYPE_ORDER } from '../data/samples.js';
import { Meal } from '../models/Meal.js';
import { AppError, ok, validationError } from '../services/http.js';
import { requireAuth } from '../services/security.js';
import {
  escapeRegex,
  isValidObjectId,
  validateMeal,
  validateMealFilters,
  validateSlotQuery,
} from '../services/validation.js';

function sortMeals(items, sortKey) {
  const sorted = [...items];
  if (sortKey === 'cost-asc') {
    sorted.sort((a, b) => a.cost - b.cost || DAY_ORDER[a.day] - DAY_ORDER[b.day]);
  } else if (sortKey === 'cost-desc') {
    sorted.sort((a, b) => b.cost - a.cost || DAY_ORDER[a.day] - DAY_ORDER[b.day]);
  } else if (sortKey === 'calories-desc') {
    sorted.sort((a, b) => b.calories - a.calories || DAY_ORDER[a.day] - DAY_ORDER[b.day]);
  } else {
    sorted.sort(
      (a, b) => DAY_ORDER[a.day] - DAY_ORDER[b.day] || TYPE_ORDER[a.type] - TYPE_ORDER[b.type]
    );
  }
  return sorted;
}

export function createMealsRouter(config) {
  const router = Router();
  router.use(requireAuth(config));

  router.get('/', async (req, res, next) => {
    try {
      const { data, fields } = validateMealFilters(req.query);
      if (Object.keys(fields).length > 0) return next(validationError(fields));

      const filter = { owner: req.user._id };
      if (data.q) filter.name = { $regex: escapeRegex(data.q), $options: 'i' };
      if (data.day !== 'all') filter.day = data.day;
      if (data.type !== 'all') filter.type = data.type;
      if (data.max !== null) filter.cost = { $lte: data.max };

      const [docs, allTotal] = await Promise.all([
        Meal.find(filter),
        Meal.countDocuments({ owner: req.user._id }),
      ]);

      const items = sortMeals(
        docs.map((m) => m.toPublic()),
        data.sort
      );

      return ok(res, { items, total: items.length, allTotal });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/slot', async (req, res, next) => {
    try {
      const { data, fields } = validateSlotQuery(req.query);
      if (Object.keys(fields).length > 0) return next(validationError(fields));

      const existing = await Meal.findOne({
        owner: req.user._id,
        day: data.day,
        type: data.type,
      });

      return ok(res, {
        free: !existing,
        existing: existing ? existing.toPublic() : null,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/sample', async (req, res, next) => {
    try {
      await Meal.deleteMany({ owner: req.user._id });
      const created = await Meal.insertMany(
        SAMPLE_MEALS.map((m) => ({ ...m, owner: req.user._id }))
      );
      const items = sortMeals(
        created.map((m) => m.toPublic()),
        'week'
      );
      return ok(res, { items, total: items.length });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const { data, fields } = validateMeal(req.body);
      if (Object.keys(fields).length > 0) return next(validationError(fields));

      const existing = await Meal.findOne({
        owner: req.user._id,
        day: data.day,
        type: data.type,
      });

      if (existing) {
        if (!data.replace) {
          return next(
            new AppError(
              409,
              'slot_taken',
              `${data.day} ${data.type} already has "${existing.name}". Enable replace to swap it.`,
              { existing: existing.toPublic() }
            )
          );
        }
        existing.name = data.name;
        existing.cost = data.cost;
        existing.calories = data.calories;
        existing.prep = data.prep;
        existing.sourceIdea = null;
        await existing.save();
        return ok(res, existing.toPublic(), 201);
      }

      const meal = await Meal.create({
        owner: req.user._id,
        name: data.name,
        day: data.day,
        type: data.type,
        cost: data.cost,
        calories: data.calories,
        prep: data.prep,
      });

      return ok(res, meal.toPublic(), 201);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      if (!isValidObjectId(req.params.id)) {
        return next(new AppError(400, 'bad_id', 'Invalid meal identifier.'));
      }
      const meal = await Meal.findOne({ _id: req.params.id, owner: req.user._id });
      if (!meal) {
        return next(new AppError(404, 'not_found', 'Meal not found.'));
      }
      return ok(res, meal.toPublic());
    } catch (err) {
      return next(err);
    }
  });

  router.put('/:id', async (req, res, next) => {
    try {
      if (!isValidObjectId(req.params.id)) {
        return next(new AppError(400, 'bad_id', 'Invalid meal identifier.'));
      }
      const { data, fields } = validateMeal(req.body);
      if (Object.keys(fields).length > 0) return next(validationError(fields));

      const meal = await Meal.findOne({ _id: req.params.id, owner: req.user._id });
      if (!meal) {
        return next(new AppError(404, 'not_found', 'Meal not found.'));
      }

      const clash = await Meal.findOne({
        owner: req.user._id,
        day: data.day,
        type: data.type,
        _id: { $ne: meal._id },
      });

      if (clash) {
        if (!data.replace) {
          return next(
            new AppError(
              409,
              'slot_taken',
              `${data.day} ${data.type} already has "${clash.name}". Enable replace to swap it.`,
              { existing: clash.toPublic() }
            )
          );
        }
        await Meal.deleteOne({ _id: clash._id });
      }

      meal.name = data.name;
      meal.day = data.day;
      meal.type = data.type;
      meal.cost = data.cost;
      meal.calories = data.calories;
      meal.prep = data.prep;
      await meal.save();

      return ok(res, meal.toPublic());
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      if (!isValidObjectId(req.params.id)) {
        return next(new AppError(400, 'bad_id', 'Invalid meal identifier.'));
      }
      const deleted = await Meal.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
      if (!deleted) {
        return next(new AppError(404, 'not_found', 'Meal not found.'));
      }
      return res.status(204).end();
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/', async (req, res, next) => {
    try {
      if (req.query.all !== 'true') {
        return next(new AppError(400, 'missing_confirmation', 'Pass ?all=true to clear all meals.'));
      }
      const result = await Meal.deleteMany({ owner: req.user._id });
      return ok(res, { deleted: result.deletedCount });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
