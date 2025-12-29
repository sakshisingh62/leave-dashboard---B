const express = require('express');
const router = express.Router();
const {
  getDashboardStats,
  getLeaveStatistics,
  getBatchPerformance,
  getTopicAnalysis,
  getStudentPerformanceHistory
} = require('../controllers/analyticsController');
const { protect, authorize } = require('../middleware/auth');

router.get('/dashboard', protect, getDashboardStats);
router.get('/leave-stats', protect, authorize('faculty', 'admin', 'superadmin'), getLeaveStatistics);
router.get('/batch-performance', protect, authorize('faculty', 'admin', 'superadmin'), getBatchPerformance);
router.get('/topic-analysis', protect, authorize('faculty', 'admin', 'superadmin'), getTopicAnalysis);
router.get('/student-history/:studentId', protect, authorize('faculty', 'admin', 'superadmin'), getStudentPerformanceHistory);

module.exports = router;
