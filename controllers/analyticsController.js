const LeaveRequest = require('../models/LeaveRequest');
const TestAttempt = require('../models/TestAttempt');
const User = require('../models/User');
const Subject = require('../models/Subject');
const logger = require('../utils/logger');

// @desc    Get dashboard statistics
// @route   GET /api/analytics/dashboard
// @access  Private
exports.getDashboardStats = async (req, res) => {
  try {
    const userId = req.user.id;
    const userRole = req.user.role;

    let stats = {};

    if (userRole === 'student') {
      // Student dashboard stats
      const totalRequests = await LeaveRequest.countDocuments({ student: userId });
      const approvedRequests = await LeaveRequest.countDocuments({ student: userId, status: 'approved' });
      const pendingRequests = await LeaveRequest.countDocuments({ student: userId, status: { $in: ['pending', 'test_assigned', 'test_in_progress'] } });
      const rejectedRequests = await LeaveRequest.countDocuments({ student: userId, status: 'rejected' });

      const testAttempts = await TestAttempt.find({ student: userId }).sort({ createdAt: -1 }).limit(5);
      const avgScore = testAttempts.length > 0 
        ? testAttempts.reduce((sum, attempt) => sum + attempt.score.percentage, 0) / testAttempts.length 
        : 0;

      const recentLeaves = await LeaveRequest.find({ student: userId })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('missedLectures.subject', 'name code');

      stats = {
        totalRequests,
        approvedRequests,
        pendingRequests,
        rejectedRequests,
        averageTestScore: Math.round(avgScore),
        attendance: req.user.attendance || 100,
        recentLeaves,
        recentTestAttempts: testAttempts
      };
    } else if (userRole === 'faculty' || userRole === 'admin' || userRole === 'superadmin') {
      // Faculty/Admin dashboard stats
      const totalRequests = await LeaveRequest.countDocuments({});
      const approvedRequests = await LeaveRequest.countDocuments({ status: 'approved' });
      const pendingReview = await LeaveRequest.countDocuments({ status: 'faculty_review' });
      const rejectedRequests = await LeaveRequest.countDocuments({ status: 'rejected' });
      const autoApproved = await LeaveRequest.countDocuments({ 'approvalDecision.autoApproved': true });

      const recentRequests = await LeaveRequest.find({})
        .sort({ createdAt: -1 })
        .limit(10)
        .populate('student', 'name email studentId batch');

      const totalStudents = await User.countDocuments({ role: 'student' });
      const avgAttendance = await User.aggregate([
        { $match: { role: 'student' } },
        { $group: { _id: null, avgAttendance: { $avg: '$attendance' } } }
      ]);

      stats = {
        totalRequests,
        approvedRequests,
        pendingReview,
        rejectedRequests,
        autoApproved,
        totalStudents,
        averageAttendance: avgAttendance[0]?.avgAttendance || 0,
        recentRequests
      };
    }

    res.status(200).json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error(`Dashboard stats error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching dashboard statistics',
      error: error.message
    });
  }
};

// @desc    Get leave statistics
// @route   GET /api/analytics/leave-stats
// @access  Private (Faculty/Admin)
exports.getLeaveStatistics = async (req, res) => {
  try {
    const { startDate, endDate, batch, department } = req.query;

    const filter = {};
    if (startDate && endDate) {
      filter.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    // Aggregate leave statistics
    const statusWiseCount = await LeaveRequest.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          avgTestScore: { $avg: '$testResults.overallScore' }
        }
      }
    ]);

    const typeWiseCount = await LeaveRequest.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$leaveType',
          count: { $sum: 1 }
        }
      }
    ]);

    const monthlyTrend = await LeaveRequest.aggregate([
      { $match: filter },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          count: { $sum: 1 },
          approved: {
            $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] }
          },
          rejected: {
            $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] }
          }
        }
      },
      { $sort: { '_id.year': -1, '_id.month': -1 } },
      { $limit: 12 }
    ]);

    res.status(200).json({
      success: true,
      data: {
        statusWiseCount,
        typeWiseCount,
        monthlyTrend
      }
    });
  } catch (error) {
    logger.error(`Leave statistics error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching leave statistics',
      error: error.message
    });
  }
};

// @desc    Get batch-wise performance
// @route   GET /api/analytics/batch-performance
// @access  Private (Faculty/Admin)
exports.getBatchPerformance = async (req, res) => {
  try {
    const { batch } = req.query;

    const matchFilter = {};
    if (batch) matchFilter.batch = batch;

    const students = await User.find({ role: 'student', ...matchFilter });
    
    const batchStats = await Promise.all(
      students.map(async (student) => {
        const leaveRequests = await LeaveRequest.find({ student: student._id });
        const testAttempts = await TestAttempt.find({ student: student._id });
        
        const avgScore = testAttempts.length > 0
          ? testAttempts.reduce((sum, attempt) => sum + attempt.score.percentage, 0) / testAttempts.length
          : 0;

        return {
          studentId: student.studentId,
          name: student.name,
          batch: student.batch,
          department: student.department,
          attendance: student.attendance,
          totalLeaveRequests: leaveRequests.length,
          approvedLeaves: leaveRequests.filter(lr => lr.status === 'approved').length,
          averageTestScore: Math.round(avgScore)
        };
      })
    );

    res.status(200).json({
      success: true,
      count: batchStats.length,
      data: batchStats
    });
  } catch (error) {
    logger.error(`Batch performance error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching batch performance',
      error: error.message
    });
  }
};

// @desc    Get topic-wise analysis
// @route   GET /api/analytics/topic-analysis
// @access  Private (Faculty/Admin)
exports.getTopicAnalysis = async (req, res) => {
  try {
    const leaveRequests = await LeaveRequest.find({
      'learningGapReport': { $exists: true }
    }).populate('student', 'batch department');

    const topicFrequency = new Map();
    const weakTopics = new Map();

    leaveRequests.forEach(lr => {
      if (lr.learningGapReport && lr.learningGapReport.subjectWiseGaps) {
        lr.learningGapReport.subjectWiseGaps.forEach(gap => {
          gap.topicsMissed.forEach(topic => {
            const key = topic.topicName;
            
            // Track frequency
            topicFrequency.set(key, (topicFrequency.get(key) || 0) + 1);
            
            // Track weak topics
            if (!weakTopics.has(key)) {
              weakTopics.set(key, []);
            }
            weakTopics.get(key).push({
              student: lr.student,
              importance: topic.importance
            });
          });
        });
      }
    });

    const topicAnalysis = Array.from(topicFrequency.entries())
      .map(([topic, count]) => ({
        topic,
        missedCount: count,
        studentsAffected: weakTopics.get(topic).length,
        importance: weakTopics.get(topic)[0]?.importance || 'medium'
      }))
      .sort((a, b) => b.missedCount - a.missedCount)
      .slice(0, 20);

    res.status(200).json({
      success: true,
      data: topicAnalysis
    });
  } catch (error) {
    logger.error(`Topic analysis error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching topic analysis',
      error: error.message
    });
  }
};

// @desc    Get student performance history
// @route   GET /api/analytics/student-history/:studentId
// @access  Private (Faculty/Admin)
exports.getStudentPerformanceHistory = async (req, res) => {
  try {
    const studentId = req.params.studentId;

    const student = await User.findById(studentId);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found'
      });
    }

    const leaveRequests = await LeaveRequest.find({ student: studentId })
      .sort({ createdAt: -1 })
      .populate('missedLectures.subject', 'name code');

    const testAttempts = await TestAttempt.find({ student: studentId })
      .sort({ createdAt: -1 })
      .populate('test', 'title type');

    const performanceHistory = {
      student: {
        name: student.name,
        email: student.email,
        studentId: student.studentId,
        batch: student.batch,
        department: student.department,
        attendance: student.attendance
      },
      totalLeaveRequests: leaveRequests.length,
      approvedLeaves: leaveRequests.filter(lr => lr.status === 'approved').length,
      rejectedLeaves: leaveRequests.filter(lr => lr.status === 'rejected').length,
      pendingLeaves: leaveRequests.filter(lr => ['pending', 'test_assigned', 'test_in_progress'].includes(lr.status)).length,
      averageTestScore: testAttempts.length > 0
        ? testAttempts.reduce((sum, attempt) => sum + attempt.score.percentage, 0) / testAttempts.length
        : 0,
      averageRiskScore: testAttempts.length > 0
        ? testAttempts.reduce((sum, attempt) => sum + (attempt.riskScore || 0), 0) / testAttempts.length
        : 0,
      leaveHistory: leaveRequests,
      testHistory: testAttempts
    };

    res.status(200).json({
      success: true,
      data: performanceHistory
    });
  } catch (error) {
    logger.error(`Student history error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching student performance history',
      error: error.message
    });
  }
};
