const express = require('express');
const router = express.Router();
const {
  generateTests,
  startTest,
  submitAnswer,
  submitTest,
  getTest,
  trackProctoringEvent,
  getMyTests,
  getAllTests,
  executeCode,
  submitMCQ,
  deleteTest
} = require('../controllers/testController');
const { protect, authorize } = require('../middleware/auth');

// Get tests
router.get('/', protect, authorize('teacher', 'admin'), getAllTests);
router.get('/my-tests', protect, authorize('student'), getMyTests);

// Test generation
router.post('/generate/:leaveRequestId', protect, authorize('student', 'teacher'), generateTests);

// Code execution
router.post('/execute', protect, executeCode);

// Test taking
router.post('/:testId/start', protect, authorize('student'), startTest);
router.get('/:testId', protect, getTest);
router.delete('/:testId', protect, authorize('teacher', 'admin'), deleteTest);

// Test attempt routes
router.post('/attempt/:attemptId/answer', protect, authorize('student'), submitAnswer);
router.post('/attempt/:attemptId/submit-mcq', protect, authorize('student'), submitMCQ);
router.post('/attempt/:attemptId/submit', protect, authorize('student'), submitTest);
router.post('/attempt/:attemptId/proctor', protect, authorize('student'), trackProctoringEvent);

module.exports = router;
