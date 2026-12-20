import { Router } from 'express';
import { Meal } from '../models/Meal.js';
import { MealIdea } from '../models/MealIdea.js';
import { User } from '../models/User.js';
import { AppError, ok, validationError } from '../services/http.js';
import { requireAdmin, requireAuth } from '../services/security.js';
import {
  isValidObjectId,
  validateAdminOverviewFilters,
  validateRoleChange,
} from '../services/validation.js';

export function createAdminRouter(config) {
  const router = Router();
  router.use(requireAuth(config), requireAdmin);

  router.get('/overview', async (req, res, next) => {
    try {
      const { data, fields } = validateAdminOverviewFilters(req.query);
      if (Object.keys(fields).length > 0) return next(validationError(fields));

      const [allUsers, mealStats, ideaStats] = await Promise.all([
        User.find().lean(),
        Meal.aggregate([
          {
            $group: {
              _id: '$owner',
              meals: { $sum: 1 },
              planned: { $sum: '$cost' },
              calories: { $sum: '$calories' },
            },
          },
        ]),
        MealIdea.aggregate([
          {
            $group: {
              _id: '$status',
              count: { $sum: 1 },
            },
          },
        ]),
      ]);

      const statsByUser = new Map(mealStats.map((s) => [s._id.toString(), s]));
      const ideaCounts = { pending: 0, approved: 0, rejected: 0 };
      for (const row of ideaStats) {
        if (row._id in ideaCounts) ideaCounts[row._id] = row.count;
      }

      let totalMeals = 0;
      let overBudgetUsers = 0;

      const allRows = allUsers.map((u) => {
        const s = statsByUser.get(u._id.toString()) || { meals: 0, planned: 0, calories: 0 };
        const overBudget = s.planned > u.weeklyBudget;
        const pctUsed = u.weeklyBudget > 0 ? Math.round((s.planned / u.weeklyBudget) * 100) : 0;
        totalMeals += s.meals;
        if (overBudget) overBudgetUsers += 1;

        return {
          id: u._id.toString(),
          email: u.email,
          displayName: u.displayName,
          role: u.role,
          weeklyBudget: u.weeklyBudget,
          meals: s.meals,
          planned: s.planned,
          calories: s.calories,
          remaining: u.weeklyBudget - s.planned,
          pctUsed,
          overBudget,
          createdAt: u.createdAt,
        };
      });

      allRows.sort((a, b) => {
        if (a.overBudget !== b.overBudget) return a.overBudget ? -1 : 1;
        if (b.pctUsed !== a.pctUsed) return b.pctUsed - a.pctUsed;
        return a.displayName.localeCompare(b.displayName);
      });

      const qLower = data.q.toLowerCase();
      const filteredRows = allRows.filter((row) => {
        if (data.over && !row.overBudget) return false;
        if (qLower) {
          return (
            row.displayName.toLowerCase().includes(qLower) ||
            row.email.toLowerCase().includes(qLower)
          );
        }
        return true;
      });

      return ok(res, {
        totals: {
          users: allUsers.length,
          meals: totalMeals,
          ideas: ideaCounts,
          overBudgetUsers,
        },
        users: filteredRows,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/users/:id/role', async (req, res, next) => {
    try {
      if (!isValidObjectId(req.params.id)) {
        return next(new AppError(400, 'bad_id', 'Invalid user identifier.'));
      }
      const { data, fields } = validateRoleChange(req.body);
      if (Object.keys(fields).length > 0) return next(validationError(fields));

      if (req.params.id === req.user._id.toString()) {
        return next(new AppError(409, 'cannot_change_own_role', 'You cannot change your own role.'));
      }

      const target = await User.findById(req.params.id);
      if (!target) {
        return next(new AppError(404, 'not_found', 'User not found.'));
      }

      target.role = data.role;
      await target.save();
      return ok(res, { user: target.toPublic() });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
