const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  action: {
    type: String,
    required: true,
    enum: [
      'user_login',
      'user_logout',
      'profile_photo_updated',
      'leave_request_created',
      'leave_request_updated',
      'leave_approved',
      'leave_rejected',
      'test_generated',
      'test_started',
      'test_submitted',
      'test_evaluated',
      'recovery_plan_generated',
      'anti_cheat_violation',
      'settings_changed',
      'user_created',
      'user_updated',
      'user_deleted',
      'role_changed',
      'data_export',
      'system_error'
    ]
  },
  performedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  targetUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  targetResource: {
    resourceType: {
      type: String,
      enum: ['LeaveRequest', 'Test', 'User', 'Subject', 'Question', 'TestAttempt', 'RecoveryPlan']
    },
    resourceId: mongoose.Schema.Types.ObjectId
  },
  details: {
    type: mongoose.Schema.Types.Mixed
  },
  oldValue: {
    type: mongoose.Schema.Types.Mixed
  },
  newValue: {
    type: mongoose.Schema.Types.Mixed
  },
  ipAddress: String,
  userAgent: String,
  severity: {
    type: String,
    enum: ['info', 'warning', 'critical'],
    default: 'info'
  },
  status: {
    type: String,
    enum: ['success', 'failure'],
    default: 'success'
  },
  errorMessage: String,
  metadata: {
    type: mongoose.Schema.Types.Mixed
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: false
});

// Indexes for efficient querying
auditLogSchema.index({ performedBy: 1, timestamp: -1 });
auditLogSchema.index({ action: 1, timestamp: -1 });
auditLogSchema.index({ 'targetResource.resourceType': 1, 'targetResource.resourceId': 1 });
auditLogSchema.index({ timestamp: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
