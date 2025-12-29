const mongoose = require('mongoose');

const leaveRequestSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  startDate: {
    type: Date,
    required: [true, 'Start date is required']
  },
  endDate: {
    type: Date,
    required: [true, 'End date is required']
  },
  reason: {
    type: String,
    required: [true, 'Reason is required'],
    trim: true,
    maxlength: 500
  },
  leaveType: {
    type: String,
    enum: ['medical', 'personal', 'family', 'emergency', 'other'],
    default: 'personal'
  },
  attachments: [{
    fileName: String,
    fileUrl: String,
    uploadedAt: Date
  }],
  status: {
    type: String,
    enum: ['pending', 'test_assigned', 'test_in_progress', 'test_completed', 'approved', 'rejected', 'faculty_review'],
    default: 'pending'
  },
  missedLectures: [{
    lecture: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lecture'
    },
    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject'
    },
    date: Date,
    topics: [String]
  }],
  learningGapReport: {
    totalTopicsMissed: Number,
    subjectWiseGaps: [{
      subject: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Subject'
      },
      topicsMissed: [{
        topicName: String,
        difficulty: String,
        importance: {
          type: String,
          enum: ['high', 'medium', 'low']
        }
      }],
      gapScore: Number
    }],
    overallGapScore: Number,
    generatedAt: Date
  },
  assignedTests: [{
    test: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Test'
    },
    round: {
      type: String,
      enum: ['mcq', 'coding', 'explanation']
    },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'completed', 'passed', 'failed'],
      default: 'pending'
    },
    score: Number,
    passed: Boolean,
    completedAt: Date
  }],
  testResults: {
    mcqScore: Number,
    codingScore: Number,
    explanationScore: Number,
    overallScore: Number,
    allTestsPassed: Boolean
  },
  antiCheatReport: {
    tabSwitches: {
      type: Number,
      default: 0
    },
    copyPasteAttempts: {
      type: Number,
      default: 0
    },
    inactivityPeriods: [{
      startTime: Date,
      endTime: Date,
      duration: Number
    }],
    suspiciousActivities: [String],
    riskScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    },
    flagged: {
      type: Boolean,
      default: false
    }
  },
  approvalDecision: {
    autoApproved: Boolean,
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    approvedAt: Date,
    rejectionReason: String,
    comments: String,
    conditions: [String]
  },
  recoveryPlan: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'RecoveryPlan'
  },
  timeline: [{
    action: String,
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    timestamp: {
      type: Date,
      default: Date.now
    },
    details: String
  }],
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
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

// Indexes for efficient queries
leaveRequestSchema.index({ student: 1, status: 1 });
leaveRequestSchema.index({ createdAt: -1 });
leaveRequestSchema.index({ 'approvalDecision.approvedBy': 1 });

// Calculate number of leave days
leaveRequestSchema.virtual('leaveDays').get(function() {
  const diffTime = Math.abs(this.endDate - this.startDate);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
  return diffDays;
});

module.exports = mongoose.models.LeaveRequest || mongoose.model('LeaveRequest', leaveRequestSchema);
