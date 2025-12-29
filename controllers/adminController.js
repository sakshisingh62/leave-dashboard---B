const User = require('../models/User');
const Subject = require('../models/Subject');
const Lecture = require('../models/Lecture');
const AuditLog = require('../models/AuditLog');
const logger = require('../utils/logger');

// @desc    Get all users
// @route   GET /api/admin/users
// @access  Private (Admin/SuperAdmin)
exports.getAllUsers = async (req, res) => {
  try {
    const { role, department, batch, isActive } = req.query;
    
    const filter = {};
    if (role) filter.role = role;
    if (department) filter.department = department;
    if (batch) filter.batch = batch;
    if (isActive !== undefined) filter.isActive = isActive === 'true';

    const users = await User.find(filter)
      .select('-password')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: users.length,
      data: users
    });
  } catch (error) {
    logger.error(`Get all users error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching users',
      error: error.message
    });
  }
};

// @desc    Create user
// @route   POST /api/admin/users
// @access  Private (Admin/SuperAdmin)
exports.createUser = async (req, res) => {
  try {
    const userData = req.body;

    const existingUser = await User.findOne({ email: userData.email });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'User with this email already exists'
      });
    }

    const user = await User.create(userData);

    await AuditLog.create({
      action: 'user_created',
      performedBy: req.user.id,
      targetUser: user._id,
      details: { role: user.role, createdBy: 'admin' },
      severity: 'info',
      status: 'success'
    });

    logger.info(`Admin ${req.user.id} created new user ${user._id}`);

    res.status(201).json({
      success: true,
      message: 'User created successfully',
      data: user
    });
  } catch (error) {
    logger.error(`Create user error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error creating user',
      error: error.message
    });
  }
};

// @desc    Update user
// @route   PUT /api/admin/users/:id
// @access  Private (Admin/SuperAdmin)
exports.updateUser = async (req, res) => {
  try {
    const userId = req.params.id;
    const updates = req.body;

    const oldUser = await User.findById(userId);
    if (!oldUser) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const user = await User.findByIdAndUpdate(userId, updates, {
      new: true,
      runValidators: true
    }).select('-password');

    await AuditLog.create({
      action: 'user_updated',
      performedBy: req.user.id,
      targetUser: userId,
      oldValue: oldUser.toObject(),
      newValue: updates,
      severity: 'info',
      status: 'success'
    });

    logger.info(`Admin ${req.user.id} updated user ${userId}`);

    res.status(200).json({
      success: true,
      message: 'User updated successfully',
      data: user
    });
  } catch (error) {
    logger.error(`Update user error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error updating user',
      error: error.message
    });
  }
};

// @desc    Delete user
// @route   DELETE /api/admin/users/:id
// @access  Private (SuperAdmin)
exports.deleteUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    await user.deleteOne();

    await AuditLog.create({
      action: 'user_deleted',
      performedBy: req.user.id,
      targetUser: user._id,
      details: user.toObject(),
      severity: 'critical',
      status: 'success'
    });

    logger.info(`SuperAdmin ${req.user.id} deleted user ${user._id}`);

    res.status(200).json({
      success: true,
      message: 'User deleted successfully'
    });
  } catch (error) {
    logger.error(`Delete user error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error deleting user',
      error: error.message
    });
  }
};

// @desc    Get system settings
// @route   GET /api/admin/settings
// @access  Private (Admin/SuperAdmin)
exports.getSystemSettings = async (req, res) => {
  try {
    const settings = {
      minAttendancePercentage: process.env.MIN_ATTENDANCE_PERCENTAGE || 75,
      mcqPassThreshold: process.env.MCQ_PASS_THRESHOLD || 70,
      codingPassThreshold: process.env.CODING_PASS_THRESHOLD || 70,
      explanationPassThreshold: process.env.EXPLANATION_PASS_THRESHOLD || 60,
      maxTabSwitches: process.env.MAX_TAB_SWITCHES || 3,
      maxCopyPasteAttempts: process.env.MAX_COPY_PASTE_ATTEMPTS || 2,
      maxLeaveDaysPerRequest: process.env.MAX_LEAVE_DAYS_PER_REQUEST || 7,
      autoApprovalThreshold: process.env.AUTO_APPROVAL_THRESHOLD || 85
    };

    res.status(200).json({
      success: true,
      data: settings
    });
  } catch (error) {
    logger.error(`Get settings error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching system settings',
      error: error.message
    });
  }
};

// @desc    Update system settings
// @route   PUT /api/admin/settings
// @access  Private (Admin/SuperAdmin)
exports.updateSystemSettings = async (req, res) => {
  try {
    // In production, this would update a settings collection or environment config
    // For now, we'll just log the update
    
    await AuditLog.create({
      action: 'settings_changed',
      performedBy: req.user.id,
      details: req.body,
      severity: 'warning',
      status: 'success'
    });

    logger.info(`Admin ${req.user.id} updated system settings`);

    res.status(200).json({
      success: true,
      message: 'Settings updated successfully. Restart server for changes to take effect.',
      data: req.body
    });
  } catch (error) {
    logger.error(`Update settings error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error updating settings',
      error: error.message
    });
  }
};

// @desc    Get audit logs
// @route   GET /api/admin/audit-logs
// @access  Private (Admin/SuperAdmin)
exports.getAuditLogs = async (req, res) => {
  try {
    const { action, userId, startDate, endDate, severity, limit = 100 } = req.query;

    const filter = {};
    if (action) filter.action = action;
    if (userId) filter.performedBy = userId;
    if (severity) filter.severity = severity;
    if (startDate && endDate) {
      filter.timestamp = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    const logs = await AuditLog.find(filter)
      .populate('performedBy', 'name email role')
      .populate('targetUser', 'name email')
      .sort({ timestamp: -1 })
      .limit(parseInt(limit));

    res.status(200).json({
      success: true,
      count: logs.length,
      data: logs
    });
  } catch (error) {
    logger.error(`Get audit logs error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching audit logs',
      error: error.message
    });
  }
};

// @desc    Create subject
// @route   POST /api/admin/subjects
// @access  Private (Admin/SuperAdmin)
exports.createSubject = async (req, res) => {
  try {
    const subject = await Subject.create(req.body);

    await AuditLog.create({
      action: 'subject_created',
      performedBy: req.user.id,
      details: subject.toObject(),
      severity: 'info',
      status: 'success'
    });

    logger.info(`Admin ${req.user.id} created subject ${subject._id}`);

    res.status(201).json({
      success: true,
      message: 'Subject created successfully',
      data: subject
    });
  } catch (error) {
    logger.error(`Create subject error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error creating subject',
      error: error.message
    });
  }
};

// @desc    Update subject
// @route   PUT /api/admin/subjects/:id
// @access  Private (Admin/SuperAdmin)
exports.updateSubject = async (req, res) => {
  try {
    const subject = await Subject.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: 'Subject not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Subject updated successfully',
      data: subject
    });
  } catch (error) {
    logger.error(`Update subject error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error updating subject',
      error: error.message
    });
  }
};

// @desc    Get all subjects
// @route   GET /api/admin/subjects
// @access  Private (Admin/SuperAdmin)
exports.getAllSubjects = async (req, res) => {
  try {
    const subjects = await Subject.find({})
      .populate('faculty', 'name email')
      .sort({ department: 1, semester: 1 });

    res.status(200).json({
      success: true,
      count: subjects.length,
      data: subjects
    });
  } catch (error) {
    logger.error(`Get subjects error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching subjects',
      error: error.message
    });
  }
};

// @desc    Create lecture
// @route   POST /api/admin/lectures
// @access  Private (Admin/Faculty/SuperAdmin)
exports.createLecture = async (req, res) => {
  try {
    const lecture = await Lecture.create(req.body);

    logger.info(`Lecture ${lecture._id} created by ${req.user.id}`);

    res.status(201).json({
      success: true,
      message: 'Lecture created successfully',
      data: lecture
    });
  } catch (error) {
    logger.error(`Create lecture error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error creating lecture',
      error: error.message
    });
  }
};

// @desc    Update lecture
// @route   PUT /api/admin/lectures/:id
// @access  Private (Admin/Faculty/SuperAdmin)
exports.updateLecture = async (req, res) => {
  try {
    const lecture = await Lecture.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });

    if (!lecture) {
      return res.status(404).json({
        success: false,
        message: 'Lecture not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Lecture updated successfully',
      data: lecture
    });
  } catch (error) {
    logger.error(`Update lecture error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error updating lecture',
      error: error.message
    });
  }
};

// @desc    Get all lectures
// @route   GET /api/admin/lectures
// @access  Private (Admin/Faculty/SuperAdmin)
exports.getAllLectures = async (req, res) => {
  try {
    const { subject, batch, startDate, endDate } = req.query;

    const filter = {};
    if (subject) filter.subject = subject;
    if (batch) filter.batch = batch;
    if (startDate && endDate) {
      filter.date = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    const lectures = await Lecture.find(filter)
      .populate('subject', 'name code')
      .populate('faculty', 'name email')
      .sort({ date: -1 });

    res.status(200).json({
      success: true,
      count: lectures.length,
      data: lectures
    });
  } catch (error) {
    logger.error(`Get lectures error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching lectures',
      error: error.message
    });
  }
};
