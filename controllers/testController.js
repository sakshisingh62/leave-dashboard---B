const Test = require('../models/Test');
const TestAttempt = require('../models/TestAttempt');
const LeaveRequest = require('../models/LeaveRequest');
const Question = require('../models/Question');
const RecoveryPlan = require('../models/RecoveryPlan');
const codeExecutionService = require('../services/codeExecutionService');

// Use mock AI service if OpenAI API key is not configured
const aiService = process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'your-openai-api-key-here'
  ? require('../services/aiService')
  : require('../services/aiService.mock');

const approvalEngine = require('../services/approvalEngine');
const AuditLog = require('../models/AuditLog');
const logger = require('../utils/logger');

// @desc    Generate tests for leave request
// @route   POST /api/tests/generate/:leaveRequestId
// @access  Private (Student)
exports.generateTests = async (req, res) => {
  try {
    const leaveRequest = await LeaveRequest.findById(req.params.leaveRequestId)
      .populate('student')
      .populate('missedLectures.subject');

    if (!leaveRequest) {
      return res.status(404).json({
        success: false,
        message: 'Leave request not found'
      });
    }

    if (leaveRequest.student._id.toString() !== req.user.id && req.user.role === 'student') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized'
      });
    }

    // Extract topics from learning gap report
    const allTopics = [];
    const subjectTopicsMap = new Map();

    leaveRequest.learningGapReport.subjectWiseGaps.forEach(gap => {
      const subjectId = gap.subject.toString();
      const topics = gap.topicsMissed.map(t => t.topicName);
      subjectTopicsMap.set(subjectId, topics);
      allTopics.push(...topics);
    });

    // Generate tests for each round
    const generatedTests = [];

    // Round 1: MCQ Test
    logger.info('Generating MCQ questions...');
    const mcqQuestions = await aiService.generateMCQQuestions(allTopics, 'medium', 10);
    
    const mcqQuestionsDb = await Promise.all(
      mcqQuestions.map(async (q) => {
        return await Question.create({
          type: 'mcq',
          subject: leaveRequest.missedLectures[0].subject,
          topic: q.topic,
          difficulty: q.difficulty,
          question: q.question,
          options: q.options,
          correctAnswer: q.options.find(o => o.isCorrect)?.text,
          explanation: q.explanation,
          points: 10,
          aiGenerated: true,
          createdBy: req.user.id
        });
      })
    );

    const mcqTest = await Test.create({
      leaveRequest: leaveRequest._id,
      student: req.user.id,
      type: 'mcq',
      round: 1,
      title: 'MCQ Assessment - Round 1',
      description: 'Multiple choice questions to assess your understanding of missed topics',
      questions: mcqQuestionsDb.map((q, idx) => ({ question: q._id, points: 10, order: idx + 1 })),
      totalPoints: mcqQuestionsDb.length * 10,
      passingScore: parseInt(process.env.MCQ_PASS_THRESHOLD) || 70,
      duration: 30,
      difficulty: 'medium',
      instructions: [
        'Read each question carefully',
        'Select the best answer',
        'You cannot go back once submitted',
        'Passing score: 70%'
      ],
      proctoring: {
        enabled: true,
        tabSwitchLimit: parseInt(process.env.MAX_TAB_SWITCHES) || 3,
        copyPasteAllowed: false
      },
      status: 'active',
      aiGenerated: true,
      generationMetadata: {
        model: process.env.AI_MODEL || 'gpt-4',
        timestamp: new Date(),
        topicsCovered: allTopics
      }
    });

    generatedTests.push(mcqTest);

    // Round 2: Coding Test
    logger.info('Generating coding problems...');
    const codingProblems = await aiService.generateCodingProblems(allTopics, 'medium', 3);
    
    const codingQuestionsDb = await Promise.all(
      codingProblems.map(async (p) => {
        return await Question.create({
          type: 'coding',
          subject: leaveRequest.missedLectures[0].subject,
          topic: p.topic,
          difficulty: p.difficulty,
          question: p.problemStatement,
          problemStatement: p.problemStatement,
          constraints: p.constraints,
          inputFormat: p.inputFormat,
          outputFormat: p.outputFormat,
          sampleInputs: p.sampleInputs,
          testCases: p.testCases,
          starterCode: p.starterCode,
          timeLimit: p.timeLimit,
          memoryLimit: p.memoryLimit,
          points: 30,
          aiGenerated: true,
          createdBy: req.user.id
        });
      })
    );

    const codingTest = await Test.create({
      leaveRequest: leaveRequest._id,
      student: req.user.id,
      type: 'coding',
      round: 2,
      title: 'Coding Assessment - Round 2',
      description: 'Write code to solve problems related to missed topics',
      questions: codingQuestionsDb.map((q, idx) => ({ question: q._id, points: 30, order: idx + 1 })),
      totalPoints: codingQuestionsDb.length * 30,
      passingScore: parseInt(process.env.CODING_PASS_THRESHOLD) || 70,
      duration: 60,
      difficulty: 'medium',
      allowedLanguages: ['python', 'javascript', 'java', 'cpp'],
      instructions: [
        'Write clean and efficient code',
        'Test your code with sample inputs',
        'Ensure all test cases pass',
        'Passing score: 70%'
      ],
      proctoring: {
        enabled: true,
        tabSwitchLimit: parseInt(process.env.MAX_TAB_SWITCHES) || 3,
        copyPasteAllowed: false
      },
      status: 'scheduled',
      aiGenerated: true,
      generationMetadata: {
        model: process.env.AI_MODEL || 'gpt-4',
        timestamp: new Date(),
        topicsCovered: allTopics
      }
    });

    generatedTests.push(codingTest);

    // Update leave request with assigned tests
    leaveRequest.assignedTests = [
      {
        test: mcqTest._id,
        round: 'mcq',
        status: 'pending'
      },
      {
        test: codingTest._id,
        round: 'coding',
        status: 'pending'
      }
    ];

    leaveRequest.status = 'test_assigned';
    leaveRequest.timeline.push({
      action: 'Tests Generated and Assigned',
      performedBy: req.user.id,
      details: 'MCQ and Coding tests have been generated',
      timestamp: new Date()
    });

    await leaveRequest.save();

    // Log action
    await AuditLog.create({
      action: 'test_generated',
      performedBy: req.user.id,
      targetUser: req.user.id,
      targetResource: {
        resourceType: 'LeaveRequest',
        resourceId: leaveRequest._id
      },
      details: {
        testsGenerated: generatedTests.length,
        topics: allTopics
      },
      severity: 'info',
      status: 'success'
    });

    logger.info(`Generated ${generatedTests.length} tests for leave request ${leaveRequest._id}`);

    res.status(201).json({
      success: true,
      message: 'Tests generated successfully',
      data: {
        tests: generatedTests,
        leaveRequest
      }
    });
  } catch (error) {
    logger.error(`Generate tests error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error generating tests',
      error: error.message
    });
  }
};

// @desc    Start a test
// @route   POST /api/tests/:testId/start
// @access  Private (Student)
exports.startTest = async (req, res) => {
  try {
    const test = await Test.findById(req.params.testId)
      .populate('questions.question');

    if (!test) {
      return res.status(404).json({
        success: false,
        message: 'Test not found'
      });
    }

    if (test.student.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this test'
      });
    }

    if (test.status === 'completed' || test.status === 'expired') {
      return res.status(400).json({
        success: false,
        message: 'Test is already completed or expired'
      });
    }

    // Create test attempt
    const testAttempt = await TestAttempt.create({
      test: test._id,
      student: req.user.id,
      leaveRequest: test.leaveRequest,
      answers: [],
      score: {
        obtained: 0,
        total: test.totalPoints,
        percentage: 0
      },
      status: 'in_progress',
      startedAt: new Date(),
      proctorData: {
        tabSwitches: [],
        copyPasteEvents: [],
        inactivityPeriods: [],
        suspiciousActivities: []
      }
    });

    // Update test status
    test.status = 'in_progress';
    test.startTime = new Date();
    test.endTime = new Date(Date.now() + test.duration * 60 * 1000);
    await test.save();

    // Log action
    await AuditLog.create({
      action: 'test_started',
      performedBy: req.user.id,
      targetUser: req.user.id,
      targetResource: {
        resourceType: 'Test',
        resourceId: test._id
      },
      details: {
        testType: test.type,
        duration: test.duration
      },
      severity: 'info',
      status: 'success'
    });

    logger.info(`Test ${test._id} started by student ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Test started successfully',
      data: {
        test,
        attempt: testAttempt,
        endTime: test.endTime
      }
    });
  } catch (error) {
    logger.error(`Start test error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error starting test',
      error: error.message
    });
  }
};

// @desc    Submit test answer
// @route   POST /api/tests/attempt/:attemptId/answer
// @access  Private (Student)
exports.submitAnswer = async (req, res) => {
  try {
    const { questionId, answer, language, code, timeSpent } = req.body;

    const attempt = await TestAttempt.findById(req.params.attemptId)
      .populate('test');

    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: 'Test attempt not found'
      });
    }

    if (attempt.student.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized'
      });
    }

    const question = await Question.findById(questionId);
    
    if (!question) {
      return res.status(404).json({
        success: false,
        message: 'Question not found'
      });
    }

    let pointsEarned = 0;
    let isCorrect = false;

    // Check if answer already exists
    const existingAnswerIndex = attempt.answers.findIndex(
      a => a.question.toString() === questionId
    );

    const answerData = {
      question: questionId,
      timeSpent: timeSpent || 0,
      attempts: 1,
      submittedAt: new Date()
    };

    if (question.type === 'mcq') {
      answerData.selectedOption = answer;
      isCorrect = answer === question.correctAnswer;
      answerData.isCorrect = isCorrect;
      pointsEarned = isCorrect ? question.points : 0;
      answerData.pointsEarned = pointsEarned;
    } else if (question.type === 'coding') {
      answerData.code = code;
      answerData.language = language;
      // Code execution would happen here
      // For now, we'll mark it as partially correct
      answerData.testCaseResults = [];
      pointsEarned = question.points * 0.7; // Placeholder
      answerData.pointsEarned = pointsEarned;
    }

    if (existingAnswerIndex >= 0) {
      attempt.answers[existingAnswerIndex] = answerData;
    } else {
      attempt.answers.push(answerData);
    }

    // Update score
    attempt.score.obtained = attempt.answers.reduce((sum, ans) => sum + (ans.pointsEarned || 0), 0);
    attempt.score.percentage = attempt.calculateScore();

    await attempt.save();

    res.status(200).json({
      success: true,
      message: 'Answer submitted successfully',
      data: {
        pointsEarned,
        currentScore: attempt.score.percentage
      }
    });
  } catch (error) {
    logger.error(`Submit answer error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error submitting answer',
      error: error.message
    });
  }
};

// @desc    Submit complete test
// @route   POST /api/tests/attempt/:attemptId/submit
// @access  Private (Student)
exports.submitTest = async (req, res) => {
  try {
    const attempt = await TestAttempt.findById(req.params.attemptId)
      .populate('test')
      .populate('leaveRequest');

    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: 'Test attempt not found'
      });
    }

    if (attempt.student.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized'
      });
    }

    // Calculate final score
    attempt.score.percentage = attempt.calculateScore();
    attempt.passed = attempt.score.percentage >= attempt.test.passingScore;
    attempt.status = 'submitted';
    attempt.submittedAt = new Date();
    attempt.timeTaken = Math.floor((attempt.submittedAt - attempt.startedAt) / 1000);

    // Calculate risk score
    attempt.calculateRiskScore();

    await attempt.save();

    // Update test status
    attempt.test.status = 'completed';
    await attempt.test.save();

    // Update leave request
    const leaveRequest = await LeaveRequest.findById(attempt.leaveRequest);
    const testIndex = leaveRequest.assignedTests.findIndex(
      t => t.test.toString() === attempt.test._id.toString()
    );

    if (testIndex >= 0) {
      leaveRequest.assignedTests[testIndex].status = attempt.passed ? 'passed' : 'failed';
      leaveRequest.assignedTests[testIndex].score = attempt.score.percentage;
      leaveRequest.assignedTests[testIndex].passed = attempt.passed;
      leaveRequest.assignedTests[testIndex].completedAt = new Date();
    }

    // Update test results
    if (attempt.test.type === 'mcq') {
      leaveRequest.testResults.mcqScore = attempt.score.percentage;
    } else if (attempt.test.type === 'coding') {
      leaveRequest.testResults.codingScore = attempt.score.percentage;
    }

    // Check if all tests are completed
    const allCompleted = leaveRequest.assignedTests.every(t => t.status === 'passed' || t.status === 'failed');
    
    if (allCompleted) {
      const allPassed = leaveRequest.assignedTests.every(t => t.passed);
      leaveRequest.testResults.allTestsPassed = allPassed;
      leaveRequest.testResults.overallScore = leaveRequest.assignedTests.reduce((sum, t) => sum + (t.score || 0), 0) / leaveRequest.assignedTests.length;
      leaveRequest.status = 'test_completed';
      leaveRequest.antiCheatReport.riskScore = attempt.riskScore;

      // Trigger approval engine
      const decision = await approvalEngine.evaluateLeaveRequest(leaveRequest._id);
      await approvalEngine.applyDecision(leaveRequest._id, decision, null);
    }

    leaveRequest.timeline.push({
      action: `${attempt.test.type.toUpperCase()} Test Submitted`,
      performedBy: req.user.id,
      details: `Score: ${attempt.score.percentage}%, ${attempt.passed ? 'Passed' : 'Failed'}`,
      timestamp: new Date()
    });

    await leaveRequest.save();

    // Log action
    await AuditLog.create({
      action: 'test_submitted',
      performedBy: req.user.id,
      targetUser: req.user.id,
      targetResource: {
        resourceType: 'TestAttempt',
        resourceId: attempt._id
      },
      details: {
        testType: attempt.test.type,
        score: attempt.score.percentage,
        passed: attempt.passed,
        riskScore: attempt.riskScore
      },
      severity: 'info',
      status: 'success'
    });

    logger.info(`Test attempt ${attempt._id} submitted with score ${attempt.score.percentage}%`);

    res.status(200).json({
      success: true,
      message: 'Test submitted successfully',
      data: {
        attempt,
        passed: attempt.passed,
        score: attempt.score.percentage
      }
    });
  } catch (error) {
    logger.error(`Submit test error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error submitting test',
      error: error.message
    });
  }
};

// @desc    Get test by ID
// @route   GET /api/tests/:testId
// @access  Private (Student)
exports.getTest = async (req, res) => {
  try {
    const test = await Test.findById(req.params.testId)
      .populate('questions.question')
      .populate('leaveRequest');

    if (!test) {
      return res.status(404).json({
        success: false,
        message: 'Test not found'
      });
    }

    if (test.student.toString() !== req.user.id && req.user.role === 'student') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this test'
      });
    }

    res.status(200).json({
      success: true,
      data: test
    });
  } catch (error) {
    logger.error(`Get test error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching test',
      error: error.message
    });
  }
};

// @desc    Track proctoring event
// @route   POST /api/tests/attempt/:attemptId/proctor
// @access  Private (Student)
exports.trackProctoringEvent = async (req, res) => {
  try {
    const { eventType, data } = req.body;
    
    const attempt = await TestAttempt.findById(req.params.attemptId);

    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: 'Test attempt not found'
      });
    }

    if (attempt.student.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized'
      });
    }

    const timestamp = new Date();

    switch (eventType) {
      case 'tab_switch':
        attempt.proctorData.tabSwitches.push({
          timestamp,
          duration: data.duration || 0
        });
        break;
      case 'copy_paste':
        attempt.proctorData.copyPasteEvents.push({
          timestamp,
          type: data.type,
          content: data.content
        });
        break;
      case 'inactivity':
        attempt.proctorData.inactivityPeriods.push({
          startTime: data.startTime,
          endTime: timestamp,
          duration: data.duration
        });
        break;
      case 'suspicious':
        attempt.proctorData.suspiciousActivities.push({
          type: data.type,
          timestamp,
          details: data.details,
          severity: data.severity || 'low'
        });
        break;
    }

    // Recalculate risk score
    attempt.calculateRiskScore();

    // Flag for review if risk score is high
    if (attempt.riskScore > 50) {
      attempt.flaggedForReview = true;
    }

    await attempt.save();

    res.status(200).json({
      success: true,
      message: 'Proctoring event tracked',
      data: {
        riskScore: attempt.riskScore,
        flagged: attempt.flaggedForReview
      }
    });
  } catch (error) {
    logger.error(`Track proctor event error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error tracking proctoring event',
      error: error.message
    });
  }
};

// @desc    Get all tests for students
// @route   GET /api/tests/my-tests
// @access  Private (Student)
exports.getMyTests = async (req, res) => {
  try {
    const tests = await Test.find({ student: req.user.id })
      .populate('questions.question')
      .populate('leaveRequest', 'reason startDate endDate')
      .sort({ createdAt: -1 });

    // Get attempts for each test
    const testsWithAttempts = await Promise.all(
      tests.map(async (test) => {
        const attempt = await TestAttempt.findOne({ 
          test: test._id, 
          student: req.user.id 
        });
        return {
          ...test.toObject(),
          attempt: attempt ? {
            status: attempt.status,
            score: attempt.score,
            submittedAt: attempt.submittedAt,
            proctorData: {
              tabSwitches: attempt.proctorData?.tabSwitches?.length || 0,
              riskScore: attempt.riskScore
            }
          } : null
        };
      })
    );

    res.status(200).json({
      success: true,
      tests: testsWithAttempts
    });
  } catch (error) {
    logger.error(`Get my tests error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching tests',
      error: error.message
    });
  }
};

// @desc    Get all tests (for teachers)
// @route   GET /api/tests
// @access  Private (Teacher, Admin)
exports.getAllTests = async (req, res) => {
  try {
    const tests = await Test.find()
      .populate('student', 'name email')
      .populate('questions.question')
      .populate('leaveRequest', 'reason startDate endDate')
      .sort({ createdAt: -1 });

    // Get attempts for each test
    const testsWithAttempts = await Promise.all(
      tests.map(async (test) => {
        const attempt = await TestAttempt.findOne({ test: test._id });
        return {
          ...test.toObject(),
          attempt: attempt ? {
            status: attempt.status,
            score: attempt.score,
            submittedAt: attempt.submittedAt,
            proctorData: {
              tabSwitches: attempt.proctorData?.tabSwitches?.length || 0,
              copyPasteEvents: attempt.proctorData?.copyPasteEvents?.length || 0,
              riskScore: attempt.riskScore
            }
          } : null,
          flaggedForReview: attempt?.flaggedForReview || false
        };
      })
    );

    res.status(200).json({
      success: true,
      tests: testsWithAttempts
    });
  } catch (error) {
    logger.error(`Get all tests error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error fetching tests',
      error: error.message
    });
  }
};

// @desc    Execute code for testing
// @route   POST /api/tests/execute
// @access  Private
exports.executeCode = async (req, res) => {
  try {
    const { code, language, testCases, problemId } = req.body;

    if (!code || !language) {
      return res.status(400).json({
        success: false,
        message: 'Code and language are required'
      });
    }

    const result = await codeExecutionService.runTestCases(
      code,
      language,
      testCases || [],
      5 // time limit in seconds
    );

    res.status(200).json({
      success: true,
      ...result
    });
  } catch (error) {
    logger.error(`Execute code error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error executing code',
      error: error.message
    });
  }
};

// @desc    Submit MCQ answers
// @route   POST /api/tests/attempt/:attemptId/submit-mcq
// @access  Private (Student)
exports.submitMCQ = async (req, res) => {
  try {
    const { answers, proctorData } = req.body;

    const attempt = await TestAttempt.findById(req.params.attemptId)
      .populate({
        path: 'test',
        populate: { path: 'questions.question' }
      });

    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: 'Test attempt not found'
      });
    }

    if (attempt.student.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized'
      });
    }

    // Process answers
    let correctAnswers = 0;
    let totalQuestions = 0;
    const processedAnswers = [];

    for (const question of attempt.test.questions) {
      const q = question.question;
      if (q.type === 'mcq') {
        totalQuestions++;
        const userAnswer = answers[q._id.toString()];
        const correctOption = q.options.findIndex(o => o.isCorrect);
        const isCorrect = userAnswer === correctOption;
        
        if (isCorrect) correctAnswers++;

        processedAnswers.push({
          question: q._id,
          selectedOption: userAnswer,
          isCorrect,
          points: isCorrect ? (question.points || 10) : 0,
          submittedAt: new Date()
        });
      }
    }

    // Update attempt
    attempt.answers = processedAnswers;
    attempt.score = totalQuestions > 0 ? Math.round((correctAnswers / totalQuestions) * 100) : 0;
    attempt.status = 'completed';
    attempt.submittedAt = new Date();

    // Update proctor data if provided
    if (proctorData) {
      attempt.proctorData = {
        ...attempt.proctorData,
        tabSwitches: proctorData.tabSwitches || [],
        copyPasteEvents: proctorData.copyPasteEvents || []
      };
      attempt.riskScore = proctorData.riskScore || 0;
      attempt.flaggedForReview = proctorData.riskScore > 50;
    }

    await attempt.save();

    res.status(200).json({
      success: true,
      score: attempt.score,
      correctAnswers,
      wrongAnswers: totalQuestions - correctAnswers,
      totalQuestions,
      passed: attempt.score >= (attempt.test.passingScore || 60),
      passingScore: attempt.test.passingScore || 60,
      proctorData: {
        tabSwitches: attempt.proctorData?.tabSwitches?.length || 0,
        riskScore: attempt.riskScore
      }
    });
  } catch (error) {
    logger.error(`Submit MCQ error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error submitting MCQ',
      error: error.message
    });
  }
};

// @desc    Delete test
// @route   DELETE /api/tests/:testId
// @access  Private (Teacher, Admin)
exports.deleteTest = async (req, res) => {
  try {
    const test = await Test.findById(req.params.testId);

    if (!test) {
      return res.status(404).json({
        success: false,
        message: 'Test not found'
      });
    }

    // Delete associated attempts
    await TestAttempt.deleteMany({ test: test._id });

    // Delete the test
    await test.deleteOne();

    res.status(200).json({
      success: true,
      message: 'Test deleted successfully'
    });
  } catch (error) {
    logger.error(`Delete test error: ${error.message}`);
    res.status(500).json({
      success: false,
      message: 'Error deleting test',
      error: error.message
    });
  }
};
