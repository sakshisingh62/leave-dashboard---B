const LeaveRequest = require('../models/LeaveRequest');
const Lecture = require('../models/Lecture');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');

// Use mock AI service if OpenAI API key is not configured
const aiService = process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'your-openai-api-key-here'
  ? require('../services/aiService')
  : require('../services/aiService.mock');

const logger = require('../utils/logger');

// @desc    Submit leave request
// @route   POST /api/leave/submit
// @access  Private (Student)
exports.submitLeaveRequest = async (req, res) => {
  try {
    const { startDate, endDate, reason, leaveType, attachments } = req.body;
    const studentId = req.user.id;

    // Validate dates
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    if (end < start) {
      return res.status(400).json({
        success: false,
        message: 'End date must be after start date'
      });
    }

    // Calculate leave days
    const diffTime = Math.abs(end - start);
    const leaveDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

    if (leaveDays > parseInt(process.env.MAX_LEAVE_DAYS_PER_REQUEST || 7)) {
      return res.status(400).json({
        success: false,
        message: `Leave cannot exceed ${process.env.MAX_LEAVE_DAYS_PER_REQUEST || 7} days`
      });
    }

    // Find missed lectures
    const missedLectures = await Lecture.find({
      batch: req.user.batch,
      date: { $gte: start, $lte: end },
      isCompleted: false
    }).populate('subject', 'name code');

    const formattedMissedLectures = missedLectures.map(lecture => ({
      lecture: lecture._id,
      subject: lecture.subject._id,
      date: lecture.date,
      topics: lecture.topicNames || []
    }));

    // Create leave request
    const leaveRequest = await LeaveRequest.create({
      student: studentId,
      startDate: start,
      endDate: end,
      reason,
      leaveType: leaveType || 'personal',
      attachments: attachments || [],
      missedLectures: formattedMissedLectures,
      status: 'pending',
      timeline: [{
        action: 'Leave Request Submitted',
        performedBy: studentId,
        details: `Leave requested from ${start.toDateString()} to ${end.toDateString()}`,
        timestamp: new Date()
      }]
    });

    // Log the action
    await AuditLog.create({
      action: 'leave_request_created',
      performedBy: studentId,
      targetUser: studentId,
      targetResource: {
        resourceType: 'LeaveRequest',
        resourceId: leaveRequest._id
      },
      details: {
        startDate: start,
        endDate: end,
        leaveDays,
        missedLecturesCount: missedLectures.length
      },
      severity: 'info',
      status: 'success'
    });

    logger.info(`Leave request submitted by student ${studentId} for ${leaveDays} days`);

    res.status(201).json({
      success: true,
      message: 'Leave request submitted successfully',
      data: leaveRequest
    });
  } catch (error) {
    logger.error(`Submit leave error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error submitting leave request',
      error: error.message
    });
  }
};

// @desc    Analyze learning gaps for leave request
// @route   POST /api/leave/:id/analyze-gaps
// @access  Private (Student)
exports.analyzeLearningGaps = async (req, res) => {
  try {
    const leaveRequest = await LeaveRequest.findById(req.params.id)
      .populate('missedLectures.subject', 'name code')
      .populate('student');

    if (!leaveRequest) {
      return res.status(404).json({
        success: false,
        message: 'Leave request not found'
      });
    }

    if (leaveRequest.student._id.toString() !== req.user.id && req.user.role === 'student') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this leave request'
      });
    }

    // Extract unique topics from missed lectures
    const topicsMap = new Map();
    leaveRequest.missedLectures.forEach(ml => {
      const subjectId = ml.subject._id.toString();
      if (!topicsMap.has(subjectId)) {
        topicsMap.set(subjectId, {
          subject: ml.subject,
          topics: []
        });
      }
      topicsMap.get(subjectId).topics.push(...ml.topics);
    });

    // Perform AI-based gap analysis
    const subjectWiseGaps = [];
    let totalTopicsMissed = 0;

    for (const [subjectId, data] of topicsMap) {
      const uniqueTopics = [...new Set(data.topics)];
      totalTopicsMissed += uniqueTopics.length;

      const topicsMissed = uniqueTopics.map(topic => ({
        topicName: topic,
        difficulty: 'medium', // Can be enhanced with actual difficulty mapping
        importance: 'high'
      }));

      subjectWiseGaps.push({
        subject: data.subject._id,
        topicsMissed,
        gapScore: Math.min((uniqueTopics.length / 10) * 100, 100) // Simple score calculation
      });
    }

    const overallGapScore = subjectWiseGaps.reduce((sum, gap) => sum + gap.gapScore, 0) / 
                           (subjectWiseGaps.length || 1);

    // Update leave request with gap analysis
    leaveRequest.learningGapReport = {
      totalTopicsMissed,
      subjectWiseGaps,
      overallGapScore,
      generatedAt: new Date()
    };

    leaveRequest.status = 'test_assigned';
    leaveRequest.timeline.push({
      action: 'Learning Gap Analysis Completed',
      performedBy: req.user.id,
      details: `Identified ${totalTopicsMissed} topics across ${subjectWiseGaps.length} subjects`,
      timestamp: new Date()
    });

    await leaveRequest.save();

    logger.info(`Learning gap analysis completed for leave request ${req.params.id}`);

    res.status(200).json({
      success: true,
      message: 'Learning gap analysis completed',
      data: {
        learningGapReport: leaveRequest.learningGapReport
      }
    });
  } catch (error) {
    logger.error(`Analyze gaps error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error analyzing learning gaps',
      error: error.message
    });
  }
};

// @desc    Get student's leave requests
// @route   GET /api/leave/my-requests
// @access  Private (Student)
exports.getMyLeaveRequests = async (req, res) => {
  try {
    const leaveRequests = await LeaveRequest.find({ student: req.user.id })
      .populate('missedLectures.subject', 'name code')
      .populate('assignedTests.test', 'title type status')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: leaveRequests.length,
      data: leaveRequests
    });
  } catch (error) {
    logger.error(`Get my requests error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching leave requests',
      error: error.message
    });
  }
};

// @desc    Get single leave request
// @route   GET /api/leave/:id
// @access  Private
exports.getLeaveRequest = async (req, res) => {
  try {
    const leaveRequest = await LeaveRequest.findById(req.params.id)
      .populate('student', 'name email studentId department batch')
      .populate('missedLectures.subject', 'name code')
      .populate('assignedTests.test')
      .populate('recoveryPlan')
      .populate('approvalDecision.approvedBy', 'name role');

    if (!leaveRequest) {
      return res.status(404).json({
        success: false,
        message: 'Leave request not found'
      });
    }

    // Check authorization
    if (req.user.role === 'student' && leaveRequest.student._id.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this leave request'
      });
    }

    res.status(200).json({
      success: true,
      data: leaveRequest
    });
  } catch (error) {
    logger.error(`Get leave request error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching leave request',
      error: error.message
    });
  }
};

// @desc    Get all leave requests (Faculty/Admin)
// @route   GET /api/leave/all
// @access  Private (Faculty/Admin)
exports.getAllLeaveRequests = async (req, res) => {
  try {
    const { status, batch, department, startDate, endDate } = req.query;
    
    const filter = {};
    if (status) filter.status = status;
    if (batch) filter['student.batch'] = batch;
    if (startDate && endDate) {
      filter.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    const leaveRequests = await LeaveRequest.find(filter)
      .populate('student', 'name email studentId department batch attendance')
      .populate('approvalDecision.approvedBy', 'name role')
      .sort({ createdAt: -1 })
      .limit(parseInt(req.query.limit) || 50);

    res.status(200).json({
      success: true,
      count: leaveRequests.length,
      data: leaveRequests
    });
  } catch (error) {
    logger.error(`Get all requests error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching leave requests',
      error: error.message
    });
  }
};

// @desc    Update leave request status
// @route   PUT /api/leave/:id/status
// @access  Private (Faculty/Admin)
exports.updateLeaveStatus = async (req, res) => {
  try {
    const { status, comments, conditions } = req.body;

    const leaveRequest = await LeaveRequest.findById(req.params.id);

    if (!leaveRequest) {
      return res.status(404).json({
        success: false,
        message: 'Leave request not found'
      });
    }

    leaveRequest.status = status;
    if (comments) {
      leaveRequest.approvalDecision.comments = comments;
    }
    if (conditions) {
      leaveRequest.approvalDecision.conditions = conditions;
    }
    
    leaveRequest.approvalDecision.approvedBy = req.user.id;
    leaveRequest.approvalDecision.approvedAt = new Date();

    leaveRequest.timeline.push({
      action: `Status updated to ${status}`,
      performedBy: req.user.id,
      details: comments || '',
      timestamp: new Date()
    });

    await leaveRequest.save();

    // Log the action
    await AuditLog.create({
      action: status === 'approved' ? 'leave_approved' : 'leave_rejected',
      performedBy: req.user.id,
      targetUser: leaveRequest.student,
      targetResource: {
        resourceType: 'LeaveRequest',
        resourceId: leaveRequest._id
      },
      details: { status, comments },
      severity: 'info',
      status: 'success'
    });

    res.status(200).json({
      success: true,
      message: 'Leave status updated successfully',
      data: leaveRequest
    });
  } catch (error) {
    logger.error(`Update status error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error updating leave status',
      error: error.message
    });
  }
};

// @desc    Delete leave request
// @route   DELETE /api/leave/:id
// @access  Private (Student - own requests only)
exports.deleteLeaveRequest = async (req, res) => {
  try {
    const leaveRequest = await LeaveRequest.findById(req.params.id);

    if (!leaveRequest) {
      return res.status(404).json({
        success: false,
        message: 'Leave request not found'
      });
    }

    // Only allow deletion if status is pending and it's the student's own request
    if (leaveRequest.student.toString() !== req.user.id || leaveRequest.status !== 'pending') {
      return res.status(403).json({
        success: false,
        message: 'Cannot delete this leave request'
      });
    }

    await leaveRequest.deleteOne();

    res.status(200).json({
      success: true,
      message: 'Leave request deleted successfully'
    });
  } catch (error) {
    logger.error(`Delete leave error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error deleting leave request',
      error: error.message
    });
  }
};
