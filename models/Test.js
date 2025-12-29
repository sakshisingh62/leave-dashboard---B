const mongoose = require('mongoose');

const testSchema = new mongoose.Schema({
  leaveRequest: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'LeaveRequest',
    required: true
  },
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  type: {
    type: String,
    enum: ['mcq', 'coding', 'explanation'],
    required: true
  },
  round: {
    type: Number,
    required: true
  },
  title: {
    type: String,
    required: true
  },
  description: String,
  subject: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Subject'
  },
  questions: [{
    question: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Question'
    },
    points: Number,
    order: Number
  }],
  totalPoints: {
    type: Number,
    default: 0
  },
  passingScore: {
    type: Number,
    required: true
  },
  duration: {
    type: Number,
    required: true // in minutes
  },
  difficulty: {
    type: String,
    enum: ['easy', 'medium', 'hard', 'adaptive'],
    default: 'medium'
  },
  adaptiveDifficulty: {
    enabled: {
      type: Boolean,
      default: false
    },
    currentLevel: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium'
    },
    adjustmentHistory: [{
      timestamp: Date,
      previousLevel: String,
      newLevel: String,
      reason: String
    }]
  },
  instructions: [String],
  allowedLanguages: [String],
  proctoring: {
    enabled: {
      type: Boolean,
      default: true
    },
    tabSwitchLimit: Number,
    copyPasteAllowed: {
      type: Boolean,
      default: false
    },
    screenshotInterval: Number,
    webcamRequired: {
      type: Boolean,
      default: false
    }
  },
  status: {
    type: String,
    enum: ['scheduled', 'active', 'in_progress', 'completed', 'expired'],
    default: 'scheduled'
  },
  scheduledAt: Date,
  startTime: Date,
  endTime: Date,
  expiresAt: Date,
  aiGenerated: {
    type: Boolean,
    default: false
  },
  generationMetadata: {
    model: String,
    prompt: String,
    timestamp: Date,
    topicsCovered: [String]
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Indexes
testSchema.index({ student: 1, status: 1 });
testSchema.index({ leaveRequest: 1 });

// Calculate total points
testSchema.methods.calculateTotalPoints = function() {
  this.totalPoints = this.questions.reduce((sum, q) => sum + (q.points || 0), 0);
  return this.totalPoints;
};

module.exports = mongoose.model('Test', testSchema);
