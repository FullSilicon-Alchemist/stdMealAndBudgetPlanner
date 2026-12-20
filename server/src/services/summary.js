import { DAYS, TYPES } from '../data/samples.js';
import { Meal } from '../models/Meal.js';
import { MealIdea } from '../models/MealIdea.js';

/**
 * Computes weekly totals, per-day and per-type aggregations via MongoDB $facet,
 * budget status indicators, and smart budget-saving swap suggestions from
 * approved Community Meal Ideas.
 */
export async function buildSummary(user) {
  const [agg] = await Meal.aggregate([
    { $match: { owner: user._id } },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              meals: { $sum: 1 },
              cost: { $sum: '$cost' },
              calories: { $sum: '$calories' },
              prep: { $sum: '$prep' },
            },
          },
        ],
        byDay: [
          {
            $group: {
              _id: '$day',
              meals: { $sum: 1 },
              cost: { $sum: '$cost' },
              calories: { $sum: '$calories' },
            },
          },
        ],
        byType: [
          {
            $group: {
              _id: '$type',
              meals: { $sum: 1 },
              cost: { $sum: '$cost' },
              calories: { $sum: '$calories' },
            },
          },
        ],
      },
    },
  ]);

  const rawTotals = agg?.totals?.[0] || { meals: 0, cost: 0, calories: 0, prep: 0 };
  const dayMap = new Map((agg?.byDay || []).map((d) => [d._id, d]));
  const typeMap = new Map((agg?.byType || []).map((t) => [t._id, t]));

  const days = DAYS.map((day) => {
    const row = dayMap.get(day);
    return {
      day,
      meals: row?.meals || 0,
      cost: row?.cost || 0,
      calories: row?.calories || 0,
    };
  });

  const types = TYPES.map((type) => {
    const row = typeMap.get(type);
    return {
      type,
      meals: row?.meals || 0,
      cost: row?.cost || 0,
      calories: row?.calories || 0,
    };
  });

  const budget = user.weeklyBudget;
  const remaining = budget - rawTotals.cost;
  const pctUsed = budget > 0 ? Math.round((rawTotals.cost / budget) * 100) : 0;
  const dailyAllowance = Math.round(budget / 7);
  const avgCalories = rawTotals.meals > 0 ? Math.round(rawTotals.calories / rawTotals.meals) : 0;

  let status = 'on-track';
  if (rawTotals.cost > budget) {
    status = 'over-budget';
  } else if (pctUsed >= 85) {
    status = 'near-limit';
  }

  // Smart budget-swap suggestions: match priciest planned meals against cheaper approved ideas of same type
  const userMeals = await Meal.find({ owner: user._id }).sort({ cost: -1 }).lean();
  const approvedIdeas = await MealIdea.find({ status: 'approved' }).sort({ cost: 1, timesPlanned: -1 }).lean();

  const swaps = [];
  const usedIdeaIds = new Set();

  for (const meal of userMeals) {
    if (swaps.length >= 4) break;
    const candidate = approvedIdeas.find(
      (idea) =>
        idea.type === meal.type &&
        idea.cost <= meal.cost - 20 &&
        idea.name.toLowerCase() !== meal.name.toLowerCase() &&
        !usedIdeaIds.has(idea._id.toString())
    );
    if (candidate) {
      usedIdeaIds.add(candidate._id.toString());
      swaps.push({
        mealId: meal._id.toString(),
        mealName: meal.name,
        day: meal.day,
        type: meal.type,
        currentCost: meal.cost,
        ideaId: candidate._id.toString(),
        ideaName: candidate.name,
        ideaCost: candidate.cost,
        ideaCalories: candidate.calories,
        savings: meal.cost - candidate.cost,
      });
    }
  }

  return {
    budget,
    remaining,
    pctUsed,
    dailyAllowance,
    avgCalories,
    status,
    totals: {
      meals: rawTotals.meals,
      cost: rawTotals.cost,
      calories: rawTotals.calories,
      prep: rawTotals.prep,
    },
    days,
    types,
    swaps,
  };
}
