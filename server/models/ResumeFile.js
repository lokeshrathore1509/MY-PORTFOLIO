const mongoose = require('mongoose');

const resumeFileDataSchema = new mongoose.Schema({
  type: {
    type: String,
    required: true,
    unique: true,
    enum: ['frontend', 'fullstack'],
  },
  data: {
    type: Buffer,
    required: true,
  },
  contentType: {
    type: String,
    default: 'application/pdf',
  },
  originalName: {
    type: String,
    default: 'resume.pdf',
  },
  size: {
    type: Number,
    default: 0,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('ResumeFile', resumeFileDataSchema);
