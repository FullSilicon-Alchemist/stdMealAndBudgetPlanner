import { Router } from 'express';
import { Meal } from '../models/Meal.js';
import { MealIdea, serializeIdea } from '../models/MealIdea.js';
import { AppError, ok, validationError } from '../services/http.js';
import { requireAdmin, requireAuth } from '../services/security.js';
import {
  escapeRegex,
  isValidObjectId,
  validateIdea,
  validateIdeaFilters,
  validateIdeaPlan,
  validateIdeaReview,
} from '../services/validation.js';

function canViewIdea(idea, user) {
  if (user.role === 'admin') return true;
  if (idea.status === 'approved') return true;
  const authorId = idea.createdBy?._id ? idea.createdBy._id.toString() : idea.createdBy?.toString();
  return authorId === user._id.toString();
}

function canMutateIdea(idea, user) {
  if (user.role === 'admin') return true;
  const authorId = idea.createdBy?._id ? idea.createdBy._id.toString() : idea.createdBy?.toString();
  return authorId === user._id.toString() && idea.status === 'pending';
}

function buildIdeaSort(sortKey) {
  switch (sortKey) {
    case 'newest':
      return { createdAt: -1 };
    case 'cost-asc':
      return { cost: 1, name: 1 };
    case 'cost-desc':
      return { cost: -1, name: 1 };
    case 'calories-desc':
      return { calories: -1, name: 1 };
    case 'popular':
    default:
      return { timesPlanned: -1, createdAt: -1 };
  }
}

export function createIdeasRouter(config) {
  const router = Router();
  router.use(requireAuth(config));

  router.get('/', async (req, res, next) => {
    try {
      const { data, fields } = validateIdeaFilters(req.query);
      if (Object.keys(fields).length > 0) return next(validationError(fields));

      const visibility =
        req.user.role === 'admin'
          ? {}
          : { $or: [{ status: 'approved' }, { createdBy: req.user._id }] };

      const conditions = [];
      if (Object.keys(visibility).length > 0) conditions.push(visibility);
      if (data.status !== 'all') conditions.push({ status: data.status });
      if (data.type !== 'all') conditions.push({ type: data.type });
      if (data.tag) conditions.push({ tags: data.tag });
      if (data.max !== null) conditions.push({ cost: { $lte: data.max } });
      if (data.q) {
        const rx = { $regex: escapeRegex(data.q), $options: 'i' };
        conditions.push({ $or: [{ name: rx }, { notes: rx }, { tags: rx }] });
      }

      const queryFilter = conditions.length > 0 ? { $and: conditions } : {};
      const skip = (data.page - 1) * data.limit;

      const [docs, total, distinctTags] = await Promise.all([
        MealIdea.find(queryFilter)
          .sort(buildIdeaSort(data.sort))
          .skip(skip)
          .limit(data.limit)
          .populate('createdBy', 'displayName'),
        MealIdea.countDocuments(queryFilter),
        MealIdea.distinct('tags', visibility),
      ]);

      const pages = Math.max(1, Math.ceil(total / data.limit));

      return ok(res, {
        items: docs.map((d) => serializeIdea(d, req.user)),
        total,
        page: data.page,
        limit: data.limit,
        pages,
        tags: distinctTags.filter(Boolean).sort(),
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const { data, fields } = validateIdea(req.body);
      if (Object.keys(fields).length > 0) return next(validationError(fields));

      const isAdmin = req.user.role === 'admin';
      const created = await MealIdea.create({
        ...data,
        status: isAdmin ? 'approved' : 'pending',
        createdBy: req.user._id,
        reviewedBy: isAdmin ? req.user._id : null,
      });

      await created.populate('createdBy', 'displayName');
      return ok(res, serializeIdea(created, req.user), 201);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      if (!isValidObjectId(req.params.id)) {
        return next(new AppError(400, 'bad_id', 'Invalid meal idea identifier.'));
      }
      const idea = await MealIdea.findById(req.params.id).populate('createdBy', 'displayName');
      if (!idea || !canViewIdea(idea, req.user)) {
        return next(new AppError(404, 'not_found', 'Meal idea not found.'));
      }
      return ok(res, serializeIdea(idea, req.user));
    } catch (err) {
      return next(err);
    }
  });

  router.put('/:id', async (req, res, next) => {
    try {
      if (!isValidObjectId(req.params.id)) {
        return next(new AppError(400, 'bad_id', 'Invalid meal idea identifier.'));
      }
      const idea = await MealIdea.findById(req.params.id).populate('createdBy', 'displayName');
      if (!idea || !canViewIdea(idea, req.user)) {
        return next(new AppError(404, 'not_found', 'Meal idea not found.'));
      }
      if (!canMutateIdea(idea, req.user)) {
        return next(
          new AppError(403, 'forbidden', 'Only admins can edit approved or other users’ meal ideas.')
        );
      }

      const { data, fields } = validateIdea(req.body);
      if (Object.keys(fields).length > 0) return next(validationError(fields));

      idea.name = data.name;
      idea.type = data.type;
      idea.cost = data.cost;
      idea.calories = data.calories;
      idea.prep = data.prep;
      idea.tags = data.tags;
      idea.notes = data.notes;
      await idea.save();

      return ok(res, serializeIdea(idea, req.user));
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      if (!isValidObjectId(req.params.id)) {
        return next(new AppError(400, 'bad_id', 'Invalid meal idea identifier.'));
      }
      const idea = await MealIdea.findById(req.params.id);
      if (!idea || !canViewIdea(idea, req.user)) {
        return next(new AppError(404, 'not_found', 'Meal idea not found.'));
      }
      if (!canMutateIdea(idea, req.user)) {
        return next(
          new AppError(403, 'forbidden', 'Only admins can delete approved or other users’ meal ideas.')
        );
      }

      await MealIdea.deleteOne({ _id: idea._id });
      return res.status(204).end();
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id/review', requireAdmin, async (req, res, next) => {
    try {
      if (!isValidObjectId(req.params.id)) {
        return next(new AppError(400, 'bad_id', 'Invalid meal idea identifier.'));
      }
      const { data, fields } = validateIdeaReview(req.body);
      if (Object.keys(fields).length > 0) return next(validationError(fields));

      const idea = await MealIdea.findById(req.params.id).populate('createdBy', 'displayName');
      if (!idea) {
        return next(new AppError(404, 'not_found', 'Meal idea not found.'));
      }

      idea.status = data.status;
      idea.reviewNote = data.note;
      idea.reviewedBy = req.user._id;
      await idea.save();

      return ok(res, serializeIdea(idea, req.user));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:id/plan', async (req, res, next) => {
    try {
      if (!isValidObjectId(req.params.id)) {
        return next(new AppError(400, 'bad_id', 'Invalid meal idea identifier.'));
      }
      const { data, fields } = validateIdeaPlan(req.body);
      if (Object.keys(fields).length > 0) return next(validationError(fields));

      const idea = await MealIdea.findById(req.params.id);
      if (!idea || !canViewIdea(idea, req.user)) {
        return next(new AppError(404, 'not_found', 'Meal idea not found.'));
      }
      if (idea.status !== 'approved') {
        return next(
          new AppError(409, 'idea_not_approved', 'Only approved meal ideas can be added to a plan.')
        );
      }

      const existing = await Meal.findOne({
        owner: req.user._id,
        day: data.day,
        type: idea.type,
      });

      let meal;
      if (existing) {
        if (!data.replace) {
          return next(
            new AppError(
              409,
              'slot_taken',
              `${data.day} ${idea.type} already has "${existing.name}". Choose Replace to swap it.`,
              { existing: existing.toPublic() }
            )
          );
        }
        existing.name = idea.name;
        existing.cost = idea.cost;
        existing.calories = idea.calories;
        existing.prep = idea.prep;
        existing.sourceIdea = idea._id;
        meal = await existing.save();
      } else {
        meal = await Meal.create({
          owner: req.user._id,
          name: idea.name,
          day: data.day,
          type: idea.type,
          cost: idea.cost,
          calories: idea.calories,
          prep: idea.prep,
          sourceIdea: idea._id,
        });
      }

      await MealIdea.updateOne({ _id: idea._id }, { $inc: { timesPlanned: 1 } });
      return ok(res, meal.toPublic(), 201);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
