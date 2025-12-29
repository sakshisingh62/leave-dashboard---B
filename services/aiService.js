const logger = require('../utils/logger');

// Only import OpenAI if we have a valid API key
let openai = null;
if (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'your-openai-api-key-here') {
  const OpenAI = require('openai');
  openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
  });
}

class AIService {
  // Generate MCQ questions based on topics
  async generateMCQQuestions(topics, difficulty = 'medium', count = 10) {
    if (!openai) {
      throw new Error('OpenAI API key not configured. Please set OPENAI_API_KEY in .env file or use mock service.');
    }
    
    try {
      const prompt = `Generate ${count} multiple choice questions for the following topics: ${topics.join(', ')}.
      
Difficulty level: ${difficulty}
      
Format the response as a JSON array with the following structure:
[
  {
    "question": "Question text here",
    "options": [
      {"text": "Option 1", "isCorrect": false},
      {"text": "Option 2", "isCorrect": true},
      {"text": "Option 3", "isCorrect": false},
      {"text": "Option 4", "isCorrect": false}
    ],
    "explanation": "Brief explanation of the correct answer",
    "topic": "Topic name",
    "difficulty": "${difficulty}"
  }
]

Ensure questions are educational, clear, and properly assess understanding of the concepts.`;

      const response = await openai.chat.completions.create({
        model: process.env.AI_MODEL || 'gpt-4',
        messages: [
          {
            role: 'system',
            content: 'You are an expert educational content creator specializing in generating high-quality assessment questions.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.7,
        max_tokens: 3000
      });

      const content = response.choices[0].message.content;
      const questions = JSON.parse(content);
      
      logger.info(`Generated ${questions.length} MCQ questions for topics: ${topics.join(', ')}`);
      return questions;
    } catch (error) {
      logger.error(`Error generating MCQ questions: ${error.message}`);
      throw new Error('Failed to generate MCQ questions');
    }
  }

  // Generate coding problems
  async generateCodingProblems(topics, difficulty = 'medium', count = 5) {
    try {
      const prompt = `Generate ${count} coding problems for the following topics: ${topics.join(', ')}.
      
Difficulty level: ${difficulty}
      
Format the response as a JSON array with the following structure:
[
  {
    "problemStatement": "Clear problem description",
    "topic": "Topic name",
    "difficulty": "${difficulty}",
    "constraints": ["Constraint 1", "Constraint 2"],
    "inputFormat": "Input format description",
    "outputFormat": "Output format description",
    "sampleInputs": [
      {
        "input": "Sample input",
        "output": "Expected output",
        "explanation": "Why this output"
      }
    ],
    "testCases": [
      {
        "input": "Test input",
        "expectedOutput": "Expected output",
        "points": 10,
        "isHidden": false
      }
    ],
    "starterCode": {
      "python": "# Python starter code",
      "javascript": "// JavaScript starter code"
    },
    "timeLimit": 2,
    "memoryLimit": 256
  }
]`;

      const response = await openai.chat.completions.create({
        model: process.env.AI_MODEL || 'gpt-4',
        messages: [
          {
            role: 'system',
            content: 'You are an expert programming instructor creating coding challenges.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.7,
        max_tokens: 4000
      });

      const content = response.choices[0].message.content;
      const problems = JSON.parse(content);
      
      logger.info(`Generated ${problems.length} coding problems for topics: ${topics.join(', ')}`);
      return problems;
    } catch (error) {
      logger.error(`Error generating coding problems: ${error.message}`);
      throw new Error('Failed to generate coding problems');
    }
  }

  // Evaluate code explanation
  async evaluateCodeExplanation(code, explanation, topic) {
    try {
      const prompt = `Evaluate the following code explanation:

Code:
${code}

Student's Explanation:
${explanation}

Topic: ${topic}

Provide a JSON response with the following structure:
{
  "score": 0-100,
  "feedback": "Detailed feedback",
  "clarityScore": 0-100,
  "logicScore": 0-100,
  "completenessScore": 0-100,
  "plagiarismRisk": 0-100,
  "strengths": ["Strength 1", "Strength 2"],
  "improvements": ["Area for improvement 1", "Area for improvement 2"]
}`;

      const response = await openai.chat.completions.create({
        model: process.env.AI_MODEL || 'gpt-4',
        messages: [
          {
            role: 'system',
            content: 'You are an expert code reviewer and educator evaluating student understanding.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.5,
        max_tokens: 1000
      });

      const content = response.choices[0].message.content;
      const evaluation = JSON.parse(content);
      
      logger.info(`Evaluated code explanation for topic: ${topic}`);
      return evaluation;
    } catch (error) {
      logger.error(`Error evaluating code explanation: ${error.message}`);
      throw new Error('Failed to evaluate code explanation');
    }
  }

  // Generate learning recovery plan
  async generateRecoveryPlan(weakTopics, studentProfile, testResults) {
    try {
      const prompt = `Generate a personalized learning recovery plan for a student with the following profile:

Weak Topics: ${weakTopics.map(t => `${t.topicName} (Score: ${t.scoreInTest}%)`).join(', ')}

Student Profile:
- Department: ${studentProfile.department}
- Semester: ${studentProfile.semester}
- Overall Attendance: ${studentProfile.attendance}%

Test Results:
- MCQ Score: ${testResults.mcqScore}%
- Coding Score: ${testResults.codingScore}%
- Explanation Score: ${testResults.explanationScore}%

Provide a JSON response with:
{
  "revisionTasks": [
    {
      "topic": "Topic name",
      "taskType": "reading/video/practice",
      "description": "Task description",
      "estimatedTime": 60,
      "priority": "high/medium/low"
    }
  ],
  "recommendedResources": [
    {
      "title": "Resource title",
      "type": "video/article/tutorial",
      "url": "https://example.com",
      "topics": ["Topic 1"],
      "duration": "30 minutes"
    }
  ],
  "aiInsights": {
    "learningStyle": "visual/auditory/kinesthetic",
    "recommendedApproach": "Detailed recommendation",
    "strengthAreas": ["Area 1"],
    "focusAreas": ["Area 1"],
    "motivationalMessage": "Encouraging message"
  },
  "estimatedCompletionTime": 10
}`;

      const response = await openai.chat.completions.create({
        model: process.env.AI_MODEL || 'gpt-4',
        messages: [
          {
            role: 'system',
            content: 'You are an expert educational advisor creating personalized learning plans.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.7,
        max_tokens: 2500
      });

      const content = response.choices[0].message.content;
      const plan = JSON.parse(content);
      
      logger.info('Generated personalized recovery plan');
      return plan;
    } catch (error) {
      logger.error(`Error generating recovery plan: ${error.message}`);
      throw new Error('Failed to generate recovery plan');
    }
  }

  // Analyze learning gaps
  async analyzeLearningGaps(missedTopics, studentHistory) {
    try {
      const prompt = `Analyze the learning gaps for a student who missed the following topics:

Missed Topics: ${missedTopics.map(t => t.topicName).join(', ')}

Student History:
- Past Performance: ${JSON.stringify(studentHistory)}

Provide a JSON response with:
{
  "gapAnalysis": [
    {
      "topic": "Topic name",
      "importance": "high/medium/low",
      "difficulty": "easy/medium/hard",
      "prerequisites": ["Prerequisite 1"],
      "impact": "Description of impact on learning"
    }
  ],
  "overallGapScore": 0-100,
  "recommendations": ["Recommendation 1", "Recommendation 2"],
  "priorityOrder": ["Topic 1", "Topic 2"]
}`;

      const response = await openai.chat.completions.create({
        model: process.env.AI_MODEL || 'gpt-4',
        messages: [
          {
            role: 'system',
            content: 'You are an expert educational analyst specializing in learning gap analysis.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.6,
        max_tokens: 2000
      });

      const content = response.choices[0].message.content;
      const analysis = JSON.parse(content);
      
      logger.info('Completed learning gap analysis');
      return analysis;
    } catch (error) {
      logger.error(`Error analyzing learning gaps: ${error.message}`);
      throw new Error('Failed to analyze learning gaps');
    }
  }

  // Adjust test difficulty adaptively
  async suggestDifficultyAdjustment(currentDifficulty, performanceHistory, currentScore) {
    try {
      const prompt = `Based on student performance, suggest difficulty adjustment:

Current Difficulty: ${currentDifficulty}
Current Score: ${currentScore}%
Performance History: ${JSON.stringify(performanceHistory)}

Provide a JSON response with:
{
  "newDifficulty": "easy/medium/hard",
  "reason": "Explanation for the adjustment",
  "confidence": 0-100
}`;

      const response = await openai.chat.completions.create({
        model: process.env.AI_MODEL || 'gpt-4',
        messages: [
          {
            role: 'system',
            content: 'You are an adaptive learning algorithm that adjusts difficulty based on performance.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.4,
        max_tokens: 500
      });

      const content = response.choices[0].message.content;
      const suggestion = JSON.parse(content);
      
      return suggestion;
    } catch (error) {
      logger.error(`Error suggesting difficulty adjustment: ${error.message}`);
      throw new Error('Failed to suggest difficulty adjustment');
    }
  }
}

module.exports = new AIService();
