import mongoose from 'mongoose';
import { IDEA_STATUSES, TYPES } from '../data/samples.js';

const mealIdeaSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 40,
    },
    type: {
      type: String,
      enum: TYPES,
      required: true,
    },
    cost: {
      type: Number,
      required: true,
      min: 0,
      max: 5000,
      validate: {
        validator: Number.isInteger,
        message: 'Cost must be a whole number.',
      },
    },
    calories: {
      type: Number,
      required: true,
      min: 50,
      max: 3000,
      validate: {
        validator: Number.isInteger,
        message: 'Calories must be a whole number.',
      },
    },
    prep: {
      type: Number,
      default: 0,
      min: 0,
      max: 240,
      validate: {
        validator: Number.isInteger,
        message: 'Prep time must be a whole number.',
      },
    },
    tags: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 5,
        message: 'At most 5 tags are allowed.',
      },
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 200,
    },
    status: {
      type: String,
      enum: IDEA_STATUSES,
      default: 'pending',
      required: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewNote: {
      type: String,
      default: '',
      trim: true,
      maxlength: 160,
    },
    timesPlanned: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

mealIdeaSchema.index({ status: 1, type: 1, cost: 1 });
mealIdeaSchema.index({ tags: 1 });

export function serializeIdea(doc, viewer) {
  const createdById =
    doc.createdBy && typeof doc.createdBy === 'object' && doc.createdBy._id
      ? doc.createdBy._id.toString()
      : doc.createdBy?.toString() || null;

  const authorName =
    doc.createdBy && typeof doc.createdBy === 'object' && doc.createdBy.displayName
      ? doc.createdBy.displayName
      : 'Student';

  const isAdmin = viewer?.role === 'admin';
  const isAuthor = Boolean(viewer && createdById && viewer._id.toString() === createdById);
  const canEdit = isAdmin || (isAuthor && doc.status === 'pending');

  return {
    id: doc._id.toString(),
    name: doc.name,
    type: doc.type,
    cost: doc.cost,
    calories: doc.calories,
    prep: doc.prep,
    tags: doc.tags || [],
    notes: doc.notes || '',
    status: doc.status,
    reviewNote: doc.reviewNote || '',
    timesPlanned: doc.timesPlanned || 0,
    author: {
      id: createdById,
      displayName: authorName,
    },
    can: {
      edit: canEdit,
      delete: canEdit,
      review: isAdmin,
      plan: doc.status === 'approved',
    },
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export const MealIdea = mongoose.models.MealIdea || mongoose.model('MealIdea', mealIdeaSchema);
