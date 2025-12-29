const express = require('express');
const router = express.Router();
const {
  getReviewQueue,
  reviewLeaveRequest,
  getStudentDetails,
  getMyBatchStudents
} = require('../controllers/facultyController');
const { protect, authorize } = require('../middleware/auth');

router.get('/review-queue', protect, authorize('faculty'), getReviewQueue);
router.post('/review/:leaveRequestId', protect, authorize('faculty'), reviewLeaveRequest);
router.get('/student/:studentId', protect, authorize('faculty'), getStudentDetails);
router.get('/my-batch', protect, authorize('faculty'), getMyBatchStudents);

module.exports = router;
