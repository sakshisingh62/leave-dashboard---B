const Attendance = require('../models/Attendance');
const User = require('../models/User');
const Subject = require('../models/Subject');
const logger = require('../utils/logger');

// @desc    Mark attendance for a single student
// @route   POST /api/attendance/mark
// @access  Private (Teacher)
exports.markAttendance = async (req, res) => {
  try {
    const { studentId, date, status, subjectId, remarks } = req.body;

    // Validate student
    const student = await User.findById(studentId);
    if (!student || student.role !== 'student') {
      return res.status(404).json({
        success: false,
        message: 'Student not found'
      });
    }

    const attendanceDate = new Date(date);
    attendanceDate.setHours(0, 0, 0, 0);

    // Check if attendance already exists
    const existingAttendance = await Attendance.findOne({
      student: studentId,
      date: attendanceDate,
      subject: subjectId
    });

    if (existingAttendance) {
      // Update existing attendance
      existingAttendance.status = status;
      existingAttendance.remarks = remarks || '';
      existingAttendance.markedBy = req.user.id;
      await existingAttendance.save();

      logger.info(`Attendance updated for student ${studentId} on ${attendanceDate}`);

      return res.status(200).json({
        success: true,
        message: 'Attendance updated successfully',
        data: existingAttendance
      });
    }

    // Create new attendance record
    const attendance = await Attendance.create({
      student: studentId,
      date: attendanceDate,
      status,
      subject: subjectId,
      batch: student.batch,
      markedBy: req.user.id,
      remarks: remarks || ''
    });

    logger.info(`Attendance marked for student ${studentId} on ${attendanceDate}`);

    res.status(201).json({
      success: true,
      message: 'Attendance marked successfully',
      data: attendance
    });
  } catch (error) {
    logger.error(`Mark attendance error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error marking attendance',
      error: error.message
    });
  }
};

// @desc    Mark attendance for multiple students (bulk)
// @route   POST /api/attendance/bulk-mark
// @access  Private (Teacher)
exports.bulkMarkAttendance = async (req, res) => {
  try {
    const { attendanceRecords, date, subjectId } = req.body;
    // attendanceRecords format: [{ studentId, status, remarks }]

    const attendanceDate = new Date(date);
    attendanceDate.setHours(0, 0, 0, 0);

    const results = {
      success: [],
      failed: []
    };

    for (const record of attendanceRecords) {
      try {
        const student = await User.findById(record.studentId);
        if (!student || student.role !== 'student') {
          results.failed.push({
            studentId: record.studentId,
            reason: 'Student not found'
          });
          continue;
        }

        // Check if attendance already exists
        const existingAttendance = await Attendance.findOne({
          student: record.studentId,
          date: attendanceDate,
          subject: subjectId
        });

        if (existingAttendance) {
          existingAttendance.status = record.status;
          existingAttendance.remarks = record.remarks || '';
          existingAttendance.markedBy = req.user.id;
          await existingAttendance.save();
          results.success.push(existingAttendance);
        } else {
          const attendance = await Attendance.create({
            student: record.studentId,
            date: attendanceDate,
            status: record.status,
            subject: subjectId,
            batch: student.batch,
            markedBy: req.user.id,
            remarks: record.remarks || ''
          });
          results.success.push(attendance);
        }
      } catch (err) {
        results.failed.push({
          studentId: record.studentId,
          reason: err.message
        });
      }
    }

    logger.info(`Bulk attendance marked: ${results.success.length} success, ${results.failed.length} failed`);

    res.status(200).json({
      success: true,
      message: 'Bulk attendance processed',
      data: results
    });
  } catch (error) {
    logger.error(`Bulk mark attendance error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error marking bulk attendance',
      error: error.message
    });
  }
};

// @desc    Get attendance for a specific student
// @route   GET /api/attendance/student/:studentId
// @access  Private (Teacher, Student - own only)
exports.getStudentAttendance = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { startDate, endDate, subjectId } = req.query;

    // Check authorization - students can only view their own
    if (req.user.role === 'student' && req.user.id !== studentId) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this attendance'
      });
    }

    const query = { student: studentId };

    if (startDate && endDate) {
      query.date = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    if (subjectId) {
      query.subject = subjectId;
    }

    const attendance = await Attendance.find(query)
      .populate('subject', 'name code')
      .populate('markedBy', 'name')
      .sort({ date: -1 });

    // Calculate statistics
    const totalDays = attendance.length;
    const presentDays = attendance.filter(a => a.status === 'present').length;
    const absentDays = attendance.filter(a => a.status === 'absent').length;
    const leaveDays = attendance.filter(a => a.status === 'leave').length;
    const attendancePercentage = totalDays > 0 ? ((presentDays + leaveDays) / totalDays * 100).toFixed(2) : 100;

    res.status(200).json({
      success: true,
      data: {
        attendance,
        statistics: {
          totalDays,
          presentDays,
          absentDays,
          leaveDays,
          attendancePercentage
        }
      }
    });
  } catch (error) {
    logger.error(`Get student attendance error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching student attendance',
      error: error.message
    });
  }
};

// @desc    Get all students attendance for a specific date/batch
// @route   GET /api/attendance/all
// @access  Private (Teacher)
exports.getAllStudentsAttendance = async (req, res) => {
  try {
    const { date, batch, subjectId } = req.query;

    if (!date) {
      return res.status(400).json({
        success: false,
        message: 'Date is required'
      });
    }

    const attendanceDate = new Date(date);
    attendanceDate.setHours(0, 0, 0, 0);

    const query = { date: attendanceDate };
    
    if (batch) {
      query.batch = batch;
    }
    
    if (subjectId) {
      query.subject = subjectId;
    }

    const attendance = await Attendance.find(query)
      .populate('student', 'name email studentId department batch')
      .populate('subject', 'name code')
      .populate('markedBy', 'name')
      .sort({ 'student.name': 1 });

    // Get all students in batch (to show who doesn't have attendance marked)
    const studentQuery = { role: 'student' };
    if (batch) {
      studentQuery.batch = batch;
    }

    const allStudents = await User.find(studentQuery).select('name email studentId department batch');
    
    // Map attendance data
    const attendanceMap = new Map();
    attendance.forEach(att => {
      if (att.student) {
        attendanceMap.set(att.student._id.toString(), att);
      }
    });

    // Combine data
    const completeData = allStudents.map(student => {
      const att = attendanceMap.get(student._id.toString());
      return {
        student: {
          _id: student._id,
          name: student.name,
          email: student.email,
          studentId: student.studentId,
          department: student.department,
          batch: student.batch
        },
        attendance: att ? {
          status: att.status,
          remarks: att.remarks,
          markedBy: att.markedBy,
          _id: att._id
        } : null
      };
    });

    res.status(200).json({
      success: true,
      count: completeData.length,
      data: completeData
    });
  } catch (error) {
    logger.error(`Get all attendance error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching attendance',
      error: error.message
    });
  }
};

// @desc    Update attendance record
// @route   PUT /api/attendance/:id
// @access  Private (Teacher)
exports.updateAttendance = async (req, res) => {
  try {
    const { status, remarks } = req.body;

    const attendance = await Attendance.findById(req.params.id);

    if (!attendance) {
      return res.status(404).json({
        success: false,
        message: 'Attendance record not found'
      });
    }

    attendance.status = status || attendance.status;
    attendance.remarks = remarks !== undefined ? remarks : attendance.remarks;
    attendance.markedBy = req.user.id;

    await attendance.save();

    logger.info(`Attendance record ${req.params.id} updated`);

    res.status(200).json({
      success: true,
      message: 'Attendance updated successfully',
      data: attendance
    });
  } catch (error) {
    logger.error(`Update attendance error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error updating attendance',
      error: error.message
    });
  }
};

// @desc    Delete attendance record
// @route   DELETE /api/attendance/:id
// @access  Private (Teacher)
exports.deleteAttendance = async (req, res) => {
  try {
    const attendance = await Attendance.findById(req.params.id);

    if (!attendance) {
      return res.status(404).json({
        success: false,
        message: 'Attendance record not found'
      });
    }

    await attendance.deleteOne();

    logger.info(`Attendance record ${req.params.id} deleted`);

    res.status(200).json({
      success: true,
      message: 'Attendance deleted successfully'
    });
  } catch (error) {
    logger.error(`Delete attendance error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error deleting attendance',
      error: error.message
    });
  }
};

// @desc    Get attendance statistics for a batch/student
// @route   GET /api/attendance/stats
// @access  Private (Teacher)
exports.getAttendanceStats = async (req, res) => {
  try {
    const { batch, studentId, startDate, endDate } = req.query;

    const matchQuery = {};
    
    if (batch) matchQuery.batch = batch;
    if (studentId) matchQuery.student = mongoose.Types.ObjectId(studentId);
    if (startDate && endDate) {
      matchQuery.date = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    const stats = await Attendance.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: '$student',
          totalDays: { $sum: 1 },
          presentDays: {
            $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] }
          },
          absentDays: {
            $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] }
          },
          leaveDays: {
            $sum: { $cond: [{ $eq: ['$status', 'leave'] }, 1, 0] }
          }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'student'
        }
      },
      { $unwind: '$student' },
      {
        $project: {
          student: {
            _id: '$student._id',
            name: '$student.name',
            studentId: '$student.studentId',
            email: '$student.email'
          },
          totalDays: 1,
          presentDays: 1,
          absentDays: 1,
          leaveDays: 1,
          attendancePercentage: {
            $multiply: [
              { $divide: [{ $add: ['$presentDays', '$leaveDays'] }, '$totalDays'] },
              100
            ]
          }
        }
      },
      { $sort: { 'student.name': 1 } }
    ]);

    res.status(200).json({
      success: true,
      count: stats.length,
      data: stats
    });
  } catch (error) {
    logger.error(`Get attendance stats error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching attendance statistics',
      error: error.message
    });
  }
};
