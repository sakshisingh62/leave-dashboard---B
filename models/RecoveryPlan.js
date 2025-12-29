const mongoose = require('mongoose');

const recoveryPlanSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  leaveRequest: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'LeaveRequest',
    required: true
  },
  generatedAt: {
    type: Date,
    default: Date.now
  },
  weakTopics: [{
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject'
    },
    topicName: String,
    currentUnderstanding: {
      type: String,
      enum: ['poor', 'weak', 'average', 'good', 'excellent'],
      default: 'weak'
    },
    scoreInTest: Number,
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium'
    }
  }],
  revisionTasks: [{
    topic: String,
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject'
    },
    taskType: {
      type: String,
      enum: ['reading', 'video', 'practice', 'assignment', 'quiz']
    },
    description: String,
    estimatedTime: Number, // in minutes
    resources: [{
      title: String,
      url: String,
      type: String
    }],
    deadline: Date,
    completed: {
      type: Boolean,
      default: false
    },
    completedAt: Date
  }],
  practiceProblems: [{
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject'
    },
    topic: String,
    question: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Question'
    },
    difficulty: String,
    points: Number,
    completed: {
      type: Boolean,
      default: false
    },
    score: Number
  }],
  recommendedResources: [{
    title: String,
    type: {
      type: String,
      enum: ['video', 'article', 'book', 'tutorial', 'course', 'documentation']
    },
    url: String,
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject'
    },
    topics: [String],
    duration: String,
    description: String,
    aiRecommended: {
      type: Boolean,
      default: false
    }
  }],
  studySchedule: [{
    date: Date,
    tasks: [{
      taskId: mongoose.Schema.Types.ObjectId,
      time: String,
      duration: Number
    }]
  }],
  milestones: [{
    title: String,
    description: String,
    targetDate: Date,
    completed: {
      type: Boolean,
      default: false
    },
    completedAt: Date
  }],
  overallProgress: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  estimatedCompletionTime: Number, // in hours
  aiInsights: {
    learningStyle: String,
    recommendedApproach: String,
    strengthAreas: [String],
    focusAreas: [String],
    motivationalMessage: String
  },
  status: {
    type: String,
    enum: ['active', 'in_progress', 'completed', 'abandoned'],
    default: 'active'
  },
  completedAt: Date,
  facultyFeedback: [{
    faculty: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    comment: String,
    timestamp: Date
  }],
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Calculate overall progress
recoveryPlanSchema.methods.calculateProgress = function() {
  const totalTasks = this.revisionTasks.length + this.practiceProblems.length;
  if (totalTasks === 0) return 0;
  
  const completedTasks = this.revisionTasks.filter(t => t.completed).length + 
                        this.practiceProblems.filter(p => p.completed).length;
  
  this.overallProgress = (completedTasks / totalTasks) * 100;
  return this.overallProgress;
};

module.exports = mongoose.model('RecoveryPlan', recoveryPlanSchema);
