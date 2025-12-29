const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { sendTokenResponse } = require('../middleware/auth');
const logger = require('../utils/logger');

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
exports.register = async (req, res) => {
  try {
    const { name, email, password, role, studentId, department, batch, semester, phone } = req.body;

    // Check if user exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'User with this email already exists'
      });
    }

    // Create user
    const user = await User.create({
      name,
      email,
      password,
      role: role || 'student',
      studentId,
      department,
      batch,
      semester,
      phone
    });

    // Log registration
    await AuditLog.create({
      action: 'user_created',
      performedBy: user._id,
      targetUser: user._id,
      details: { role: user.role, department, batch },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      severity: 'info',
      status: 'success'
    });

    logger.info(`New user registered: ${email} (${role})`);
    sendTokenResponse(user, 201, res);
  } catch (error) {
    logger.error(`Registration error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error registering user',
      error: error.message
    });
  }
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validate email & password
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password'
      });
    }

    // Check for user
    const user = await User.findOne({ email }).select('+password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Check if password matches
    const isMatch = await user.comparePassword(password);

    if (!isMatch) {
      await AuditLog.create({
        action: 'user_login',
        performedBy: user._id,
        details: { attempt: 'failed' },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        severity: 'warning',
        status: 'failure',
        errorMessage: 'Invalid password'
      });

      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Update last login
    user.lastLogin = new Date();
    await user.save();

    // Log successful login
    await AuditLog.create({
      action: 'user_login',
      performedBy: user._id,
      targetUser: user._id,
      details: { role: user.role },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      severity: 'info',
      status: 'success'
    });

    logger.info(`User logged in: ${email}`);
    sendTokenResponse(user, 200, res);
  } catch (error) {
    logger.error(`Login error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error logging in',
      error: error.message
    });
  }
};

// @desc    Google OAuth authentication
// @route   POST /api/auth/google
// @access  Public
exports.googleAuth = async (req, res) => {
  try {
    const { credential } = req.body;
    const { OAuth2Client } = require('google-auth-library');
    const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

    // Verify Google token
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    const { email, name, picture, sub: googleId } = payload;

    // Check if user exists
    let user = await User.findOne({ email });

    if (user) {
      // Update Google ID and profile picture on every login
      if (!user.googleId) {
        user.googleId = googleId;
      }
      // Always update profile picture from Google in case it changed
      user.profilePicture = picture;
      await user.save();

      // Log login
      await AuditLog.create({
        action: 'user_login',
        performedBy: user._id,
        targetUser: user._id,
        details: { role: user.role, loginMethod: 'google' },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        severity: 'info',
        status: 'success'
      });

      logger.info(`User logged in via Google: ${email}`);
      sendTokenResponse(user, 200, res);
    } else {
      // Create new user
      user = await User.create({
        name,
        email,
        googleId,
        profilePicture: picture,
        role: 'student', // Default role, can be changed later
        password: Math.random().toString(36).slice(-8), // Random password (won't be used)
      });

      // Log registration
      await AuditLog.create({
        action: 'user_created',
        performedBy: user._id,
        targetUser: user._id,
        details: { role: user.role, registrationMethod: 'google' },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        severity: 'info',
        status: 'success'
      });

      logger.info(`New user registered via Google: ${email}`);
      sendTokenResponse(user, 201, res);
    }
  } catch (error) {
    logger.error(`Google auth error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Google authentication failed',
      error: error.message
    });
  }
};

// @desc    Get current logged in user
// @route   GET /api/auth/me
// @access  Private
exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');

    res.status(200).json({
      success: true,
      data: user
    });
  } catch (error) {
    logger.error(`Get me error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching user data',
      error: error.message
    });
  }
};

// @desc    Update user details
// @route   PUT /api/auth/updatedetails
// @access  Private
exports.updateDetails = async (req, res) => {
  try {
    const fieldsToUpdate = {
      name: req.body.name,
      email: req.body.email,
      phone: req.body.phone
    };

    const user = await User.findByIdAndUpdate(req.user.id, fieldsToUpdate, {
      new: true,
      runValidators: true
    });

    await AuditLog.create({
      action: 'user_updated',
      performedBy: req.user.id,
      targetUser: req.user.id,
      details: fieldsToUpdate,
      severity: 'info',
      status: 'success'
    });

    res.status(200).json({
      success: true,
      data: user
    });
  } catch (error) {
    logger.error(`Update details error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error updating user details',
      error: error.message
    });
  }
};

// @desc    Update password
// @route   PUT /api/auth/updatepassword
// @access  Private
exports.updatePassword = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('+password');

    // Check current password
    if (!(await user.comparePassword(req.body.currentPassword))) {
      return res.status(401).json({
        success: false,
        message: 'Password is incorrect'
      });
    }

    user.password = req.body.newPassword;
    await user.save();

    await AuditLog.create({
      action: 'password_updated',
      performedBy: req.user.id,
      targetUser: req.user.id,
      severity: 'info',
      status: 'success'
    });

    sendTokenResponse(user, 200, res);
  } catch (error) {
    logger.error(`Update password error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error updating password',
      error: error.message
    });
  }
};

// @desc    Logout user
// @route   POST /api/auth/logout
// @access  Private
exports.logout = async (req, res) => {
  try {
    await AuditLog.create({
      action: 'user_logout',
      performedBy: req.user.id,
      targetUser: req.user.id,
      severity: 'info',
      status: 'success'
    });

    res.status(200).json({
      success: true,
      message: 'Logged out successfully'
    });
  } catch (error) {
    logger.error(`Logout error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error logging out',
      error: error.message
    });
  }
};

// @desc    Upload profile photo
// @route   POST /api/auth/upload-photo
// @access  Private
exports.uploadPhoto = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please upload a file'
      });
    }

    // Get the file path
    const photoPath = `/uploads/profiles/${req.file.filename}`;

    // Update user's profile picture
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { profilePicture: photoPath },
      { new: true, runValidators: true }
    ).select('-password');

    // Log the action
    await AuditLog.create({
      action: 'profile_photo_updated',
      performedBy: req.user.id,
      targetUser: req.user.id,
      details: { photoPath },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      severity: 'info',
      status: 'success'
    });

    logger.info(`User ${req.user.id} updated profile photo`);

    res.status(200).json({
      success: true,
      message: 'Profile photo updated successfully',
      photoUrl: photoPath,
      user
    });
  } catch (error) {
    logger.error(`Photo upload error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error uploading photo',
      error: error.message
    });
  }
};
