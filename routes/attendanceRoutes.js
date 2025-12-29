const express = require('express');
const router = express.Router();
const {
  markAttendance,
  bulkMarkAttendance,
  getStudentAttendance,
  getAllStudentsAttendance,
  updateAttendance,
  deleteAttendance,
  getAttendanceStats
} = require('../controllers/attendanceController');
const { protect, authorize } = require('../middleware/auth');

// Teacher routes
router.post('/mark', protect, authorize('teacher', 'faculty', 'admin'), markAttendance);
router.post('/bulk-mark', protect, authorize('teacher', 'faculty', 'admin'), bulkMarkAttendance);
router.get('/all', protect, authorize('teacher', 'faculty', 'admin'), getAllStudentsAttendance);
router.get('/stats', protect, authorize('teacher', 'faculty', 'admin'), getAttendanceStats);
router.put('/:id', protect, authorize('teacher', 'faculty', 'admin'), updateAttendance);
router.delete('/:id', protect, authorize('teacher', 'faculty', 'admin'), deleteAttendance);

// Student and Teacher routes
router.get('/student/:studentId', protect, getStudentAttendance);

module.exports = router;
