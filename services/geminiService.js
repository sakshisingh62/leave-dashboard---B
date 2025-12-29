const logger = require('../utils/logger');

// Gemini AI Service (Free alternative to OpenAI)
class GeminiAIService {
  constructor() {
    this.apiKey = process.env.GEMINI_API_KEY;
    this.baseUrl = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent';
  }

  async callGemini(prompt) {
    if (!this.apiKey) {
      throw new Error('GEMINI_API_KEY not configured');
    }

    try {
      const response = await fetch(`${this.baseUrl}?key=${this.apiKey}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: prompt
            }]
          }],
          generationConfig: {
            temperature: 0.7,
            topK: 40,
            topP: 0.95,
            maxOutputTokens: 8192,
          }
        })
      });

      const data = await response.json();
      
      if (data.error) {
        throw new Error(data.error.message);
      }

      return data.candidates[0].content.parts[0].text;
    } catch (error) {
      logger.error(`Gemini API Error: ${error.message}`);
      throw error;
    }
  }

  // Extract JSON from response (handle markdown code blocks)
  extractJSON(text) {
    // Remove markdown code blocks if present
    let cleaned = text.replace(/```json\n?/g, '').replace(/```\n?/g, '');
    // Try to find JSON array or object
    const jsonMatch = cleaned.match(/\[[\s\S]*\]|\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    return JSON.parse(cleaned);
  }

  // Generate MCQ questions
  async generateMCQQuestions(topics, difficulty = 'medium', count = 10) {
    const prompt = `You are an expert educational content creator. Generate ${count} multiple choice questions for the following topics: ${topics.join(', ')}.

Difficulty level: ${difficulty}

IMPORTANT: Return ONLY a valid JSON array, no markdown, no explanation.

Format:
[
  {
    "question": "Clear question text",
    "options": [
      {"text": "Option A", "isCorrect": false},
      {"text": "Option B", "isCorrect": true},
      {"text": "Option C", "isCorrect": false},
      {"text": "Option D", "isCorrect": false}
    ],
    "explanation": "Why the correct answer is right",
    "topic": "Specific topic name",
    "difficulty": "${difficulty}"
  }
]

Requirements:
- Questions must be educational and assess understanding
- Only ONE option should be correct
- Explanations should be helpful for learning
- Vary the position of correct answers`;

    try {
      const response = await this.callGemini(prompt);
      const questions = this.extractJSON(response);
      logger.info(`Generated ${questions.length} MCQ questions for: ${topics.join(', ')}`);
      return questions;
    } catch (error) {
      logger.error(`Error generating MCQs: ${error.message}`);
      // Return mock questions as fallback
      return this.getMockMCQs(topics, difficulty, count);
    }
  }

  // Generate coding problems
  async generateCodingProblems(topics, difficulty = 'medium', count = 3) {
    const prompt = `You are an expert programming instructor. Generate ${count} coding problems for: ${topics.join(', ')}.

Difficulty: ${difficulty}

IMPORTANT: Return ONLY valid JSON array, no markdown.

Format:
[
  {
    "title": "Problem Title",
    "problemStatement": "Detailed problem description",
    "topic": "Topic name",
    "difficulty": "${difficulty}",
    "constraints": ["1 <= n <= 1000", "Time limit: 1 second"],
    "inputFormat": "Description of input format",
    "outputFormat": "Description of output format",
    "sampleInputs": [
      {
        "input": "5\\n1 2 3 4 5",
        "output": "15",
        "explanation": "Sum of all numbers"
      }
    ],
    "testCases": [
      {"input": "3\\n1 2 3", "expectedOutput": "6", "points": 20, "isHidden": false},
      {"input": "5\\n10 20 30 40 50", "expectedOutput": "150", "points": 30, "isHidden": true}
    ],
    "starterCode": {
      "python": "def solve(n, arr):\\n    # Your code here\\n    pass",
      "javascript": "function solve(n, arr) {\\n    // Your code here\\n}"
    },
    "hints": ["Consider using a loop", "Think about edge cases"],
    "timeLimit": 2,
    "memoryLimit": 256
  }
]`;

    try {
      const response = await this.callGemini(prompt);
      const problems = this.extractJSON(response);
      logger.info(`Generated ${problems.length} coding problems for: ${topics.join(', ')}`);
      return problems;
    } catch (error) {
      logger.error(`Error generating coding problems: ${error.message}`);
      return this.getMockCodingProblems(topics, difficulty, count);
    }
  }

  // Evaluate code explanation
  async evaluateCodeExplanation(code, explanation, problemDescription) {
    const prompt = `You are a programming instructor evaluating a student's code and explanation.

Problem: ${problemDescription}

Student's Code:
\`\`\`
${code}
\`\`\`

Student's Explanation:
"${explanation}"

Evaluate and return ONLY valid JSON:
{
  "score": <0-100>,
  "feedback": "Detailed feedback for the student",
  "clarityScore": <0-100>,
  "logicScore": <0-100>,
  "completenessScore": <0-100>,
  "correctness": true/false,
  "suggestions": ["Improvement suggestion 1", "Suggestion 2"],
  "plagiarismRisk": <0-100>
}`;

    try {
      const response = await this.callGemini(prompt);
      return this.extractJSON(response);
    } catch (error) {
      logger.error(`Error evaluating explanation: ${error.message}`);
      return {
        score: 70,
        feedback: 'Unable to evaluate automatically. Please review manually.',
        clarityScore: 70,
        logicScore: 70,
        completenessScore: 70,
        correctness: true,
        suggestions: [],
        plagiarismRisk: 0
      };
    }
  }

  // AI Chatbot for student assistance
  async chat(message, context = {}) {
    const systemPrompt = `You are an AI teaching assistant helping students with their coursework. 
You are helpful, encouraging, and educational.
${context.subject ? `Current subject: ${context.subject}` : ''}
${context.topic ? `Current topic: ${context.topic}` : ''}

Guidelines:
- Explain concepts clearly
- Provide examples when helpful
- Don't give direct answers to test questions
- Encourage learning and critical thinking
- If asked about test answers, guide them to understand the concept instead`;

    const prompt = `${systemPrompt}

Student's question: ${message}

Provide a helpful, educational response:`;

    try {
      const response = await this.callGemini(prompt);
      return {
        success: true,
        message: response,
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      logger.error(`Chat error: ${error.message}`);
      return {
        success: false,
        message: "I'm having trouble responding right now. Please try again later.",
        timestamp: new Date().toISOString()
      };
    }
  }

  // Generate learning recommendations
  async generateRecommendations(weakAreas, performanceData) {
    const prompt = `Based on the student's performance data, provide personalized learning recommendations.

Weak Areas: ${weakAreas.join(', ')}
Performance Summary: ${JSON.stringify(performanceData)}

Return ONLY valid JSON:
{
  "recommendations": [
    {
      "topic": "Topic name",
      "priority": "high/medium/low",
      "resources": ["Resource 1", "Resource 2"],
      "estimatedTime": "2 hours",
      "description": "What to focus on"
    }
  ],
  "overallAdvice": "General advice for improvement",
  "strengthsToLeverage": ["Strength 1", "Strength 2"]
}`;

    try {
      const response = await this.callGemini(prompt);
      return this.extractJSON(response);
    } catch (error) {
      logger.error(`Error generating recommendations: ${error.message}`);
      return {
        recommendations: [],
        overallAdvice: 'Focus on practicing regularly and reviewing weak areas.',
        strengthsToLeverage: []
      };
    }
  }

  // Mock data fallbacks
  getMockMCQs(topics, difficulty, count) {
    const mockQuestions = [];
    for (let i = 0; i < count; i++) {
      mockQuestions.push({
        question: `Sample ${difficulty} question ${i + 1} about ${topics[0] || 'general topic'}`,
        options: [
          { text: 'Option A', isCorrect: i % 4 === 0 },
          { text: 'Option B', isCorrect: i % 4 === 1 },
          { text: 'Option C', isCorrect: i % 4 === 2 },
          { text: 'Option D', isCorrect: i % 4 === 3 }
        ],
        explanation: 'This is a sample explanation for the correct answer.',
        topic: topics[0] || 'General',
        difficulty
      });
    }
    return mockQuestions;
  }

  getMockCodingProblems(topics, difficulty, count) {
    const mockProblems = [];
    for (let i = 0; i < count; i++) {
      mockProblems.push({
        title: `${topics[0] || 'Programming'} Problem ${i + 1}`,
        problemStatement: 'Write a function that solves this sample problem.',
        topic: topics[0] || 'General',
        difficulty,
        constraints: ['1 <= n <= 1000'],
        inputFormat: 'First line contains n',
        outputFormat: 'Print the result',
        sampleInputs: [{ input: '5', output: '25', explanation: 'Sample explanation' }],
        testCases: [
          { input: '5', expectedOutput: '25', points: 50, isHidden: false },
          { input: '10', expectedOutput: '100', points: 50, isHidden: true }
        ],
        starterCode: {
          python: 'def solve(n):\n    # Your code here\n    pass',
          javascript: 'function solve(n) {\n    // Your code here\n}'
        },
        hints: ['Think about the pattern'],
        timeLimit: 2,
        memoryLimit: 256
      });
    }
    return mockProblems;
  }
}

module.exports = new GeminiAIService();
