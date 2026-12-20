import mongoose from 'mongoose';
import { DAYS, TYPES } from '../data/samples.js';

const mealSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 40,
    },
    day: {
      type: String,
      enum: DAYS,
      required: true,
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
    sourceIdea: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MealIdea',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Enforces one meal per (owner, day, type) slot — mirrors SQLite UNIQUE(user_id, day, meal_type)
mealSchema.index({ owner: 1, day: 1, type: 1 }, { unique: true });

mealSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    name: this.name,
    day: this.day,
    type: this.type,
    cost: this.cost,
    calories: this.calories,
    prep: this.prep,
    sourceIdea: this.sourceIdea ? this.sourceIdea.toString() : null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

export const Meal = mongoose.models.Meal || mongoose.model('Meal', mealSchema);
