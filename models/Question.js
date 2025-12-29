const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['mcq', 'coding', 'explanation'],
    required: true
  },
  subject: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Subject',
    required: true
  },
  topic: {
    type: String,
    required: true
  },
  difficulty: {
    type: String,
    enum: ['easy', 'medium', 'hard'],
    default: 'medium'
  },
  // For MCQ
  question: {
    type: String,
    required: true
  },
  options: [{
    text: String,
    isCorrect: Boolean
  }],
  correctAnswer: String,
  explanation: String,
  
  // For Coding
  problemStatement: String,
  constraints: [String],
  inputFormat: String,
  outputFormat: String,
  sampleInputs: [{
    input: String,
    output: String,
    explanation: String
  }],
  testCases: [{
    input: String,
    expectedOutput: String,
    points: Number,
    isHidden: Boolean
  }],
  starterCode: {
    python: String,
    javascript: String,
    java: String,
    cpp: String
  },
  timeLimit: Number, // in seconds
  memoryLimit: Number, // in MB
  
  points: {
    type: Number,
    default: 1
  },
  tags: [String],
  aiGenerated: {
    type: Boolean,
    default: false
  },
  usageCount: {
    type: Number,
    default: 0
  },
  averageScore: {
    type: Number,
    default: 0
  },
  isActive: {
    type: Boolean,
    default: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Indexes
questionSchema.index({ subject: 1, topic: 1, difficulty: 1 });
questionSchema.index({ type: 1, difficulty: 1 });

module.exports = mongoose.model('Question', questionSchema);
