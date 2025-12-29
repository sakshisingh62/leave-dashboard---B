const LeaveRequest = require('../models/LeaveRequest');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const logger = require('../utils/logger');

class ApprovalEngine {
  constructor() {
    // Configurable thresholds
    this.config = {
      minAttendance: parseFloat(process.env.MIN_ATTENDANCE_PERCENTAGE) || 75,
      minTestScore: parseFloat(process.env.MCQ_PASS_THRESHOLD) || 70,
      maxRiskScore: 30,
      autoApprovalThreshold: parseFloat(process.env.AUTO_APPROVAL_THRESHOLD) || 85
    };
  }

  // Main approval decision logic
  async evaluateLeaveRequest(leaveRequestId) {
    try {
      const leaveRequest = await LeaveRequest.findById(leaveRequestId)
        .populate('student')
        .populate('assignedTests.test');

      if (!leaveRequest) {
        throw new Error('Leave request not found');
      }

      const student = leaveRequest.student;
      const decision = {
        approved: false,
        autoApproved: false,
        reason: '',
        conditions: [],
        requiresFacultyReview: false,
        score: 0
      };

      // Check if all tests are completed
      const allTestsCompleted = leaveRequest.assignedTests.every(
        t => t.status === 'completed' || t.status === 'passed'
      );

      if (!allTestsCompleted) {
        decision.reason = 'All required tests must be completed';
        return decision;
      }

      // Calculate decision score
      let score = 0;
      const weights = {
        attendance: 0.25,
        testScore: 0.40,
        antiCheat: 0.20,
        previousRecord: 0.15
      };

      // 1. Attendance Score (0-100)
      const attendanceScore = Math.min(student.attendance, 100);
      score += attendanceScore * weights.attendance;

      // 2. Test Score (0-100)
      const testScore = leaveRequest.testResults.overallScore || 0;
      score += testScore * weights.testScore;

      // 3. Anti-Cheat Score (100 - riskScore)
      const antiCheatScore = 100 - (leaveRequest.antiCheatReport.riskScore || 0);
      score += antiCheatScore * weights.antiCheat;

      // 4. Previous Record Score (0-100)
      const previousRecord = await this.getPreviousRecordScore(student._id);
      score += previousRecord * weights.previousRecord;

      decision.score = Math.round(score);

      // Apply decision rules
      if (student.attendance < this.config.minAttendance) {
        decision.approved = false;
        decision.reason = `Attendance below minimum threshold (${student.attendance}% < ${this.config.minAttendance}%)`;
        decision.requiresFacultyReview = true;
        return decision;
      }

      if (testScore < this.config.minTestScore) {
        decision.approved = false;
        decision.reason = `Test score below passing threshold (${testScore}% < ${this.config.minTestScore}%)`;
        decision.requiresFacultyReview = true;
        return decision;
      }

      if (leaveRequest.antiCheatReport.riskScore > this.config.maxRiskScore) {
        decision.approved = false;
        decision.reason = `High cheating risk detected (Score: ${leaveRequest.antiCheatReport.riskScore})`;
        decision.requiresFacultyReview = true;
        decision.conditions.push('Requires in-person verification');
        return decision;
      }

      // Check for auto-approval
      if (decision.score >= this.config.autoApprovalThreshold) {
        decision.approved = true;
        decision.autoApproved = true;
        decision.reason = 'Automatically approved based on excellent performance';
      } else if (decision.score >= this.config.minTestScore) {
        decision.approved = true;
        decision.autoApproved = false;
        decision.reason = 'Approved based on satisfactory performance';
        decision.conditions.push('Must complete recovery plan within deadline');
      } else {
        decision.approved = false;
        decision.requiresFacultyReview = true;
        decision.reason = 'Requires faculty review due to borderline performance';
      }

      // Additional conditions based on leave duration
      const leaveDays = this.calculateLeaveDays(leaveRequest.startDate, leaveRequest.endDate);
      if (leaveDays > 3) {
        decision.conditions.push('Submit progress report on recovery plan');
      }

      return decision;
    } catch (error) {
      logger.error(`Error in approval evaluation: ${error.message}`);
      throw error;
    }
  }

  // Get previous leave record score
  async getPreviousRecordScore(studentId) {
    try {
      const previousLeaves = await LeaveRequest.find({
        student: studentId,
        status: { $in: ['approved', 'rejected'] }
      }).sort({ createdAt: -1 }).limit(5);

      if (previousLeaves.length === 0) return 100; // No history, give benefit of doubt

      let score = 100;
      let approvedCount = 0;
      let rejectedCount = 0;
      let averageTestScore = 0;

      previousLeaves.forEach(leave => {
        if (leave.status === 'approved') {
          approvedCount++;
          if (leave.testResults && leave.testResults.overallScore) {
            averageTestScore += leave.testResults.overallScore;
          }
        } else {
          rejectedCount++;
        }
      });

      // Penalize for rejections
      score -= rejectedCount * 10;

      // Bonus for good past test performance
      if (approvedCount > 0) {
        averageTestScore = averageTestScore / approvedCount;
        if (averageTestScore >= 80) score += 10;
      }

      return Math.max(0, Math.min(100, score));
    } catch (error) {
      logger.error(`Error calculating previous record score: ${error.message}`);
      return 50; // Default neutral score
    }
  }

  // Calculate leave days
  calculateLeaveDays(startDate, endDate) {
    const diffTime = Math.abs(new Date(endDate) - new Date(startDate));
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
    return diffDays;
  }

  // Apply approval decision
  async applyDecision(leaveRequestId, decision, userId = null) {
    try {
      const updateData = {
        'approvalDecision.autoApproved': decision.autoApproved,
        'approvalDecision.approvedAt': new Date(),
        'approvalDecision.comments': decision.reason,
        'approvalDecision.conditions': decision.conditions,
        status: decision.approved ? 'approved' : (decision.requiresFacultyReview ? 'faculty_review' : 'rejected')
      };

      if (userId) {
        updateData['approvalDecision.approvedBy'] = userId;
      }

      if (!decision.approved && !decision.requiresFacultyReview) {
        updateData['approvalDecision.rejectionReason'] = decision.reason;
      }

      const leaveRequest = await LeaveRequest.findByIdAndUpdate(
        leaveRequestId,
        {
          $set: updateData,
          $push: {
            timeline: {
              action: decision.approved ? 'Leave Approved' : (decision.requiresFacultyReview ? 'Sent for Faculty Review' : 'Leave Rejected'),
              performedBy: userId || null,
              details: decision.reason,
              timestamp: new Date()
            }
          }
        },
        { new: true }
      ).populate('student');

      // Create audit log
      await AuditLog.create({
        action: decision.approved ? 'leave_approved' : 'leave_rejected',
        performedBy: userId || leaveRequest.student._id,
        targetUser: leaveRequest.student._id,
        targetResource: {
          resourceType: 'LeaveRequest',
          resourceId: leaveRequestId
        },
        details: {
          decision,
          autoApproved: decision.autoApproved,
          score: decision.score
        },
        severity: 'info',
        status: 'success'
      });

      logger.info(`Leave request ${leaveRequestId} decision applied: ${decision.approved ? 'Approved' : 'Rejected'}`);
      
      return leaveRequest;
    } catch (error) {
      logger.error(`Error applying approval decision: ${error.message}`);
      throw error;
    }
  }

  // Get approval statistics
  async getApprovalStatistics(filters = {}) {
    try {
      const stats = await LeaveRequest.aggregate([
        { $match: filters },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            avgScore: { $avg: '$testResults.overallScore' },
            autoApprovedCount: {
              $sum: { $cond: ['$approvalDecision.autoApproved', 1, 0] }
            }
          }
        }
      ]);

      return stats;
    } catch (error) {
      logger.error(`Error getting approval statistics: ${error.message}`);
      throw error;
    }
  }
}

module.exports = new ApprovalEngine();
