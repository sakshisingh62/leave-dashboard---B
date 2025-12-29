const express = require('express');
const router = express.Router();
const {
  getAllUsers,
  createUser,
  updateUser,
  deleteUser,
  getSystemSettings,
  updateSystemSettings,
  getAuditLogs,
  createSubject,
  updateSubject,
  getAllSubjects,
  createLecture,
  updateLecture,
  getAllLectures
} = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/auth');

// User management
router.get('/users', protect, authorize('admin', 'superadmin'), getAllUsers);
router.post('/users', protect, authorize('admin', 'superadmin'), createUser);
router.put('/users/:id', protect, authorize('admin', 'superadmin'), updateUser);
router.delete('/users/:id', protect, authorize('superadmin'), deleteUser);

// System settings
router.get('/settings', protect, authorize('admin', 'superadmin'), getSystemSettings);
router.put('/settings', protect, authorize('admin', 'superadmin'), updateSystemSettings);

// Audit logs
router.get('/audit-logs', protect, authorize('admin', 'superadmin'), getAuditLogs);

// Subject management
router.get('/subjects', protect, authorize('admin', 'superadmin'), getAllSubjects);
router.post('/subjects', protect, authorize('admin', 'superadmin'), createSubject);
router.put('/subjects/:id', protect, authorize('admin', 'superadmin'), updateSubject);

// Lecture management
router.get('/lectures', protect, authorize('admin', 'faculty', 'superadmin'), getAllLectures);
router.post('/lectures', protect, authorize('admin', 'faculty', 'superadmin'), createLecture);
router.put('/lectures/:id', protect, authorize('admin', 'faculty', 'superadmin'), updateLecture);

module.exports = router;
