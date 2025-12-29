const express = require('express');
const router = express.Router();
const {
  submitLeaveRequest,
  analyzeLearningGaps,
  getMyLeaveRequests,
  getLeaveRequest,
  getAllLeaveRequests,
  updateLeaveStatus,
  deleteLeaveRequest
} = require('../controllers/leaveController');
const { protect, authorize } = require('../middleware/auth');

// Student routes
router.post('/submit', protect, authorize('student'), submitLeaveRequest);
router.post('/:id/analyze-gaps', protect, authorize('student'), analyzeLearningGaps);
router.get('/my-requests', protect, authorize('student'), getMyLeaveRequests);
router.delete('/:id', protect, authorize('student'), deleteLeaveRequest);

// Common routes
router.get('/:id', protect, getLeaveRequest);

// Faculty/Admin routes
router.get('/all', protect, authorize('faculty', 'admin', 'superadmin'), getAllLeaveRequests);
router.put('/:id/status', protect, authorize('faculty', 'admin', 'superadmin'), updateLeaveStatus);

module.exports = router;
