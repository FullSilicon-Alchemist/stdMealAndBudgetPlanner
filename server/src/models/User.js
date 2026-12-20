import mongoose from 'mongoose';
import { ROLES } from '../data/samples.js';

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 5,
      maxlength: 120,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 40,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ROLES,
      default: 'student',
      required: true,
    },
    weeklyBudget: {
      type: Number,
      default: 2000,
      min: 100,
      max: 100000,
      validate: {
        validator: Number.isInteger,
        message: 'Weekly budget must be a whole number.',
      },
    },
  },
  {
    timestamps: true,
  }
);

userSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    email: this.email,
    displayName: this.displayName,
    role: this.role,
    weeklyBudget: this.weeklyBudget,
    createdAt: this.createdAt,
  };
};

export const User = mongoose.models.User || mongoose.model('User', userSchema);
