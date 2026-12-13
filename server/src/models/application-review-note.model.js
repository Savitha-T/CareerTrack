const mongoose = require('mongoose');

const applicationReviewNoteSchema = new mongoose.Schema(
  {
    application: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    note: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 2000,
    },
  },
  { timestamps: true },
);

applicationReviewNoteSchema.index(
  { application: 1, createdAt: -1, _id: -1 },
  { name: 'application_review_notes_by_date' },
);

module.exports =
  mongoose.models.ApplicationReviewNote ||
  mongoose.model('ApplicationReviewNote', applicationReviewNoteSchema);
