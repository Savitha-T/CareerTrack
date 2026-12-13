const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    nameSearch: {
      type: String,
      select: false,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address.'],
    },
    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false,
    },
    role: {
      type: String,
      enum: ['student', 'admin'],
      default: 'student',
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true },
);

userSchema.pre('validate', function () {
  if (typeof this.name === 'string') {
    this.nameSearch = this.name.trim().toLowerCase();
  }
});

userSchema.index({ role: 1, createdAt: -1 });
userSchema.index({ role: 1, nameSearch: 1 });
userSchema.index({ role: 1, isActive: 1, createdAt: 1, _id: 1 });

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
