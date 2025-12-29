const express = require('express');
const router = express.Router();
const {
  submitLeaveRequest,
  getMyRequests,
  getPendingRequests,
  getAllRequests,
  reviewLeaveRequest,
  getStudentStats,
  getTeacherStats
} = require('../controllers/leaveController.simple');
const { protect, authorize } = require('../middleware/auth');

// Student routes
router.post('/submit', protect, authorize('student'), submitLeaveRequest);
router.get('/my-requests', protect, authorize('student'), getMyRequests);
router.get('/student/stats', protect, authorize('student'), getStudentStats);

// Teacher routes
router.get('/pending', protect, authorize('teacher'), getPendingRequests);
router.get('/all', protect, authorize('teacher'), getAllRequests);
router.put('/:id/review', protect, authorize('teacher'), reviewLeaveRequest);
router.get('/teacher/stats', protect, authorize('teacher'), getTeacherStats);

module.exports = router;
