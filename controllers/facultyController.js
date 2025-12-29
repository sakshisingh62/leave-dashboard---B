const LeaveRequest = require('../models/LeaveRequest');
const User = require('../models/User');
const TestAttempt = require('../models/TestAttempt');
const AuditLog = require('../models/AuditLog');
const approvalEngine = require('../services/approvalEngine');
const logger = require('../utils/logger');

// @desc    Get leave requests pending faculty review
// @route   GET /api/faculty/review-queue
// @access  Private (Faculty)
exports.getReviewQueue = async (req, res) => {
  try {
    const reviewQueue = await LeaveRequest.find({
      status: 'faculty_review'
    })
      .populate('student', 'name email studentId batch department attendance')
      .populate('missedLectures.subject', 'name code')
      .sort({ createdAt: 1 });

    res.status(200).json({
      success: true,
      count: reviewQueue.length,
      data: reviewQueue
    });
  } catch (error) {
    logger.error(`Get review queue error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching review queue',
      error: error.message
    });
  }
};

// @desc    Review leave request
// @route   POST /api/faculty/review/:leaveRequestId
// @access  Private (Faculty)
exports.reviewLeaveRequest = async (req, res) => {
  try {
    const { action, comments, conditions } = req.body; // action: 'approve' or 'reject'

    const leaveRequest = await LeaveRequest.findById(req.params.leaveRequestId)
      .populate('student', 'name email');

    if (!leaveRequest) {
      return res.status(404).json({
        success: false,
        message: 'Leave request not found'
      });
    }

    if (leaveRequest.status !== 'faculty_review') {
      return res.status(400).json({
        success: false,
        message: 'This leave request is not pending faculty review'
      });
    }

    leaveRequest.status = action === 'approve' ? 'approved' : 'rejected';
    leaveRequest.approvalDecision.approvedBy = req.user.id;
    leaveRequest.approvalDecision.approvedAt = new Date();
    leaveRequest.approvalDecision.comments = comments;
    leaveRequest.approvalDecision.autoApproved = false;
    
    if (action === 'reject') {
      leaveRequest.approvalDecision.rejectionReason = comments;
    }
    
    if (conditions) {
      leaveRequest.approvalDecision.conditions = conditions;
    }

    leaveRequest.timeline.push({
      action: action === 'approve' ? 'Faculty Approved' : 'Faculty Rejected',
      performedBy: req.user.id,
      details: comments,
      timestamp: new Date()
    });

    await leaveRequest.save();

    // Log action
    await AuditLog.create({
      action: action === 'approve' ? 'leave_approved' : 'leave_rejected',
      performedBy: req.user.id,
      targetUser: leaveRequest.student._id,
      targetResource: {
        resourceType: 'LeaveRequest',
        resourceId: leaveRequest._id
      },
      details: {
        action,
        comments,
        manualReview: true
      },
      severity: 'info',
      status: 'success'
    });

    logger.info(`Faculty ${req.user.id} ${action}d leave request ${leaveRequest._id}`);

    res.status(200).json({
      success: true,
      message: `Leave request ${action}d successfully`,
      data: leaveRequest
    });
  } catch (error) {
    logger.error(`Review leave error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error reviewing leave request',
      error: error.message
    });
  }
};

// @desc    Get student details
// @route   GET /api/faculty/student/:studentId
// @access  Private (Faculty)
exports.getStudentDetails = async (req, res) => {
  try {
    const student = await User.findById(req.params.studentId)
      .populate('subjects', 'name code');

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found'
      });
    }

    const leaveRequests = await LeaveRequest.find({ student: student._id })
      .sort({ createdAt: -1 })
      .limit(10);

    const testAttempts = await TestAttempt.find({ student: student._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('test', 'title type');

    const avgTestScore = testAttempts.length > 0
      ? testAttempts.reduce((sum, attempt) => sum + attempt.score.percentage, 0) / testAttempts.length
      : 0;

    res.status(200).json({
      success: true,
      data: {
        student,
        stats: {
          totalLeaveRequests: leaveRequests.length,
          averageTestScore: Math.round(avgTestScore),
          attendance: student.attendance
        },
        recentLeaveRequests: leaveRequests,
        recentTestAttempts: testAttempts
      }
    });
  } catch (error) {
    logger.error(`Get student details error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching student details',
      error: error.message
    });
  }
};

// @desc    Get students in faculty's batch
// @route   GET /api/faculty/my-batch
// @access  Private (Faculty)
exports.getMyBatchStudents = async (req, res) => {
  try {
    const { department } = req.user;

    const students = await User.find({
      role: 'student',
      department: department
    }).select('name email studentId batch semester attendance');

    res.status(200).json({
      success: true,
      count: students.length,
      data: students
    });
  } catch (error) {
    logger.error(`Get batch students error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching batch students',
      error: error.message
    });
  }
};
