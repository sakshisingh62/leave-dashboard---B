const mongoose = require('mongoose');

const lectureSchema = new mongoose.Schema({
  subject: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Subject',
    required: true
  },
  faculty: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  batch: {
    type: String,
    required: true
  },
  date: {
    type: Date,
    required: true
  },
  startTime: {
    type: String,
    required: true
  },
  endTime: {
    type: String,
    required: true
  },
  topics: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Topic'
  }],
  topicNames: [{
    type: String
  }],
  unit: {
    type: Number,
    required: true
  },
  lectureNumber: {
    type: Number,
    required: true
  },
  type: {
    type: String,
    enum: ['theory', 'practical', 'tutorial', 'seminar'],
    default: 'theory'
  },
  description: {
    type: String
  },
  resources: [{
    name: String,
    url: String,
    type: String
  }],
  attendees: [{
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    status: {
      type: String,
      enum: ['present', 'absent', 'leave'],
      default: 'absent'
    }
  }],
  isCompleted: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Index for efficient queries
lectureSchema.index({ subject: 1, batch: 1, date: 1 });
lectureSchema.index({ faculty: 1, date: 1 });

module.exports = mongoose.model('Lecture', lectureSchema);
