const mongoose = require('mongoose');

const testAttemptSchema = new mongoose.Schema({
  test: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Test',
    required: true
  },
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
  answers: [{
    question: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Question'
    },
    // For MCQ
    selectedOption: String,
    isCorrect: Boolean,
    
    // For Coding
    code: String,
    language: String,
    testCaseResults: [{
      testCase: Number,
      passed: Boolean,
      input: String,
      expectedOutput: String,
      actualOutput: String,
      executionTime: Number,
      memoryUsed: Number,
      error: String
    }],
    
    // For Explanation
    explanationText: String,
    
    pointsEarned: Number,
    timeSpent: Number, // in seconds
    attempts: Number,
    submittedAt: Date
  }],
  codeExplanations: [{
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Question'
    },
    code: String,
    explanation: String,
    aiEvaluation: {
      score: Number,
      feedback: String,
      clarityScore: Number,
      logicScore: Number,
      completenessScore: Number,
      plagiarismRisk: Number
    }
  }],
  score: {
    obtained: {
      type: Number,
      default: 0
    },
    total: {
      type: Number,
      required: true
    },
    percentage: {
      type: Number,
      default: 0
    }
  },
  passed: {
    type: Boolean,
    default: false
  },
  status: {
    type: String,
    enum: ['in_progress', 'submitted', 'evaluated', 'expired'],
    default: 'in_progress'
  },
  startedAt: {
    type: Date,
    default: Date.now
  },
  submittedAt: Date,
  evaluatedAt: Date,
  timeTaken: Number, // in seconds
  proctorData: {
    tabSwitches: [{
      timestamp: Date,
      duration: Number
    }],
    copyPasteEvents: [{
      timestamp: Date,
      type: String,
      content: String
    }],
    inactivityPeriods: [{
      startTime: Date,
      endTime: Date,
      duration: Number
    }],
    screenshots: [{
      timestamp: Date,
      url: String
    }],
    suspiciousActivities: [{
      type: String,
      timestamp: Date,
      details: String,
      severity: {
        type: String,
        enum: ['low', 'medium', 'high']
      }
    }],
    webcamSnapshots: [{
      timestamp: Date,
      url: String
    }]
  },
  riskScore: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  flaggedForReview: {
    type: Boolean,
    default: false
  },
  reviewNotes: String,
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  aiAnalysis: {
    performancePattern: String,
    strengthAreas: [String],
    weakAreas: [String],
    recommendations: [String],
    confidenceLevel: Number
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Indexes
testAttemptSchema.index({ test: 1, student: 1 });
testAttemptSchema.index({ leaveRequest: 1 });
testAttemptSchema.index({ status: 1 });

// Calculate score percentage
testAttemptSchema.methods.calculateScore = function() {
  this.score.percentage = (this.score.obtained / this.score.total) * 100;
  return this.score.percentage;
};

// Calculate risk score based on proctor data
testAttemptSchema.methods.calculateRiskScore = function() {
  let risk = 0;
  
  // Tab switches penalty
  risk += Math.min(this.proctorData.tabSwitches.length * 10, 30);
  
  // Copy-paste penalty
  risk += Math.min(this.proctorData.copyPasteEvents.length * 15, 40);
  
  // Suspicious activities penalty
  const highSeverityCount = this.proctorData.suspiciousActivities.filter(a => a.severity === 'high').length;
  risk += highSeverityCount * 20;
  
  this.riskScore = Math.min(risk, 100);
  return this.riskScore;
};

module.exports = mongoose.model('TestAttempt', testAttemptSchema);
