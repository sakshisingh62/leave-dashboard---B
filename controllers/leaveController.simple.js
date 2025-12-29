const LeaveRequest = require('../models/LeaveRequest.simple');
const User = require('../models/User');
const logger = require('../utils/logger');
const emailService = require('../services/emailService');

// @desc    Submit leave request (Student)
// @route   POST /api/leave/submit
// @access  Private (Student)
exports.submitLeaveRequest = async (req, res) => {
  try {
    const { reason, startDate, endDate } = req.body;

    // Validate dates
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    if (end < start) {
      return res.status(400).json({
        success: false,
        message: 'End date cannot be before start date'
      });
    }

    // Create leave request
    const leaveRequest = await LeaveRequest.create({
      student: req.user.id,
      reason,
      startDate: start,
      endDate: end,
      status: 'pending'
    });

    const populatedRequest = await LeaveRequest.findById(leaveRequest._id)
      .populate('student', 'name email studentId department');

    logger.info(`Leave request submitted by student ${req.user.id}`);

    // Send confirmation email to student
    const student = await User.findById(req.user.id);
    if (student && student.email) {
      emailService.sendLeaveSubmittedEmail(
        student.email,
        student.name,
        { reason, startDate, endDate }
      ).catch(err => logger.error(`Failed to send submission email: ${err.message}`));
    }

    // Notify teachers (find all teachers and send notification)
    const teachers = await User.find({ role: 'teacher' });
    teachers.forEach(teacher => {
      if (teacher.email) {
        emailService.sendNewLeaveNotificationToTeacher(
          teacher.email,
          teacher.name,
          student.name,
          { reason, startDate, endDate }
        ).catch(err => logger.error(`Failed to notify teacher: ${err.message}`));
      }
    });

    res.status(201).json({
      success: true,
      message: 'Leave request submitted successfully',
      data: populatedRequest
    });

  } catch (error) {
    logger.error(`Error submitting leave request: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error submitting leave request',
      error: error.message
    });
  }
};

// @desc    Get my leave requests (Student)
// @route   GET /api/leave/my-requests
// @access  Private (Student)
exports.getMyRequests = async (req, res) => {
  try {
    const requests = await LeaveRequest.find({ student: req.user.id })
      .populate('approvedBy', 'name email')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: requests.length,
      data: requests
    });

  } catch (error) {
    logger.error(`Error fetching leave requests: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching leave requests',
      error: error.message
    });
  }
};

// @desc    Get all pending leave requests (Teacher)
// @route   GET /api/leave/pending
// @access  Private (Teacher)
exports.getPendingRequests = async (req, res) => {
  try {
    const requests = await LeaveRequest.find({ status: 'pending' })
      .populate('student', 'name email studentId department batch')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: requests.length,
      data: requests
    });

  } catch (error) {
    logger.error(`Error fetching pending requests: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching pending requests',
      error: error.message
    });
  }
};

// @desc    Get all leave requests (Teacher - for history)
// @route   GET /api/leave/all
// @access  Private (Teacher)
exports.getAllRequests = async (req, res) => {
  try {
    const { status } = req.query;
    
    const query = status ? { status } : {};
    
    const requests = await LeaveRequest.find(query)
      .populate('student', 'name email studentId department')
      .populate('approvedBy', 'name email')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: requests.length,
      data: requests
    });

  } catch (error) {
    logger.error(`Error fetching all requests: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching requests',
      error: error.message
    });
  }
};

// @desc    Approve or reject leave request (Teacher)
// @route   PUT /api/leave/:id/review
// @access  Private (Teacher)
exports.reviewLeaveRequest = async (req, res) => {
  try {
    const { status, comment } = req.body;

    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status must be either approved or rejected'
      });
    }

    const leaveRequest = await LeaveRequest.findById(req.params.id)
      .populate('student', 'name email');

    if (!leaveRequest) {
      return res.status(404).json({
        success: false,
        message: 'Leave request not found'
      });
    }

    if (leaveRequest.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: 'This leave request has already been reviewed'
      });
    }

    leaveRequest.status = status;
    leaveRequest.approvedBy = req.user.id;
    leaveRequest.teacherComment = comment;
    leaveRequest.approvedAt = Date.now();

    await leaveRequest.save();

    const updatedRequest = await LeaveRequest.findById(leaveRequest._id)
      .populate('student', 'name email studentId')
      .populate('approvedBy', 'name email');

    logger.info(`Leave request ${leaveRequest._id} ${status} by teacher ${req.user.id}`);

    // Send email notification to student
    const teacher = await User.findById(req.user.id);
    if (leaveRequest.student && leaveRequest.student.email) {
      const leaveDetails = {
        reason: leaveRequest.reason,
        startDate: leaveRequest.startDate,
        endDate: leaveRequest.endDate
      };

      if (status === 'approved') {
        emailService.sendLeaveApprovedEmail(
          leaveRequest.student.email,
          leaveRequest.student.name,
          leaveDetails,
          teacher.name,
          comment
        ).catch(err => logger.error(`Failed to send approval email: ${err.message}`));
      } else {
        emailService.sendLeaveRejectedEmail(
          leaveRequest.student.email,
          leaveRequest.student.name,
          leaveDetails,
          teacher.name,
          comment
        ).catch(err => logger.error(`Failed to send rejection email: ${err.message}`));
      }
    }

    res.status(200).json({
      success: true,
      message: `Leave request ${status} successfully`,
      data: updatedRequest
    });

  } catch (error) {
    logger.error(`Error reviewing leave request: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error reviewing leave request',
      error: error.message
    });
  }
};

// @desc    Get dashboard statistics (Student)
// @route   GET /api/leave/student/stats
// @access  Private (Student)
exports.getStudentStats = async (req, res) => {
  try {
    const total = await LeaveRequest.countDocuments({ student: req.user.id });
    const approved = await LeaveRequest.countDocuments({ student: req.user.id, status: 'approved' });
    const rejected = await LeaveRequest.countDocuments({ student: req.user.id, status: 'rejected' });
    const pending = await LeaveRequest.countDocuments({ student: req.user.id, status: 'pending' });

    res.status(200).json({
      success: true,
      data: {
        total,
        approved,
        rejected,
        pending
      }
    });

  } catch (error) {
    logger.error(`Error fetching student stats: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching statistics',
      error: error.message
    });
  }
};

// @desc    Get dashboard statistics (Teacher)
// @route   GET /api/leave/teacher/stats
// @access  Private (Teacher)
exports.getTeacherStats = async (req, res) => {
  try {
    const total = await LeaveRequest.countDocuments();
    const approved = await LeaveRequest.countDocuments({ status: 'approved' });
    const rejected = await LeaveRequest.countDocuments({ status: 'rejected' });
    const pending = await LeaveRequest.countDocuments({ status: 'pending' });

    res.status(200).json({
      success: true,
      data: {
        total,
        approved,
        rejected,
        pending
      }
    });

  } catch (error) {
    logger.error(`Error fetching teacher stats: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching statistics',
      error: error.message
    });
  }
};
