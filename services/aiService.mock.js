const logger = require('../utils/logger');

// Mock AI Service for testing without OpenAI API key
class MockAIService {
  // Generate mock MCQ questions
  async generateMCQQuestions(topics, difficulty = 'medium', count = 10) {
    logger.info('Generating mock MCQ questions');
    
    const mockQuestions = topics.flatMap((topic, topicIndex) => {
      const questionsPerTopic = Math.ceil(count / topics.length);
      return Array.from({ length: Math.min(questionsPerTopic, count - topicIndex * questionsPerTopic) }, (_, i) => ({
        question: `What is the main concept of ${topic}? (Question ${i + 1})`,
        options: [
          { text: `${topic} is used for data storage`, isCorrect: i % 4 === 0 },
          { text: `${topic} is a programming paradigm`, isCorrect: i % 4 === 1 },
          { text: `${topic} helps in code optimization`, isCorrect: i % 4 === 2 },
          { text: `${topic} is fundamental to understanding the subject`, isCorrect: i % 4 === 3 }
        ],
        explanation: `This question tests your understanding of ${topic}. The correct answer demonstrates the core concept.`,
        topic: topic,
        difficulty: difficulty
      }));
    }).slice(0, count);

    return mockQuestions;
  }

  // Generate mock coding problems
  async generateCodingProblems(topics, difficulty = 'medium', count = 3) {
    logger.info('Generating mock coding problems');
    
    const mockProblems = topics.slice(0, count).map((topic, i) => ({
      title: `${topic} Implementation Challenge`,
      description: `Write a function that demonstrates your understanding of ${topic}. 

Requirements:
1. Implement the core concept of ${topic}
2. Handle edge cases
3. Optimize for time complexity
4. Add proper error handling`,
      difficulty: difficulty,
      topic: topic,
      starterCode: `// Implement your solution here
function solve${topic.replace(/\s+/g, '')}(input) {
  // Your code here
  
}

// Test cases
console.log(solve${topic.replace(/\s+/g, '')}("test"));`,
      testCases: [
        { input: 'test input 1', expectedOutput: 'expected output 1' },
        { input: 'test input 2', expectedOutput: 'expected output 2' },
        { input: 'edge case', expectedOutput: 'edge case output' }
      ],
      constraints: [
        '1 <= input.length <= 1000',
        'Time limit: 2 seconds',
        'Memory limit: 256 MB'
      ],
      hints: [
        `Consider the basic properties of ${topic}`,
        'Think about edge cases',
        'Can you optimize the solution?'
      ]
    }));

    return mockProblems;
  }

  // Evaluate code explanation (mock scoring)
  async evaluateCodeExplanation(code, explanation, expectedConcepts) {
    logger.info('Evaluating code explanation (mock)');
    
    // Simple mock evaluation based on explanation length and keywords
    const conceptsFound = expectedConcepts.filter(concept => 
      explanation.toLowerCase().includes(concept.toLowerCase())
    );
    
    const clarityScore = Math.min(100, (explanation.length / 10) + 50);
    const logicScore = Math.min(100, (conceptsFound.length / expectedConcepts.length) * 100);
    const plagiarismRisk = explanation.length < 50 ? 30 : 5;

    return {
      score: Math.round((clarityScore + logicScore) / 2),
      feedback: {
        clarity: clarityScore,
        logic: logicScore,
        plagiarismRisk: plagiarismRisk,
        suggestions: [
          conceptsFound.length < expectedConcepts.length ? 
            `Try to cover these concepts: ${expectedConcepts.filter(c => !conceptsFound.includes(c)).join(', ')}` :
            'Good coverage of key concepts!',
          explanation.length < 100 ? 
            'Provide more detailed explanation' : 
            'Good level of detail',
          'Consider adding examples to clarify your points'
        ]
      }
    };
  }

  // Generate mock recovery plan
  async generateRecoveryPlan(weakTopics, studentProfile) {
    logger.info('Generating mock recovery plan');
    
    const plan = {
      overview: `Personalized recovery plan for improving understanding in: ${weakTopics.join(', ')}`,
      estimatedDuration: `${weakTopics.length * 2} hours`,
      difficulty: 'Progressive',
      topics: weakTopics.map((topic, index) => ({
        name: topic,
        priority: index < 2 ? 'High' : 'Medium',
        tasks: [
          {
            type: 'Reading',
            title: `Review ${topic} fundamentals`,
            duration: '30 minutes',
            resources: [
              `Textbook Chapter on ${topic}`,
              `Online tutorial: Introduction to ${topic}`
            ]
          },
          {
            type: 'Practice',
            title: `Solve ${topic} problems`,
            duration: '45 minutes',
            resources: [
              `Practice problems set A`,
              `Interactive coding exercises`
            ]
          },
          {
            type: 'Assessment',
            title: `Self-test on ${topic}`,
            duration: '15 minutes',
            resources: [
              `Quiz: ${topic} concepts`
            ]
          }
        ],
        milestones: [
          `Complete reading materials on ${topic}`,
          `Solve at least 5 practice problems`,
          `Score 80% or above on self-test`
        ]
      }))
    };

    return plan;
  }

  // Analyze learning gaps (mock)
  async analyzeLearningGaps(missedTopics, studentHistory = {}) {
    logger.info('Analyzing learning gaps (mock)');
    
    const analysis = {
      criticalGaps: missedTopics.slice(0, 2),
      moderateGaps: missedTopics.slice(2, 4),
      minorGaps: missedTopics.slice(4),
      recommendations: [
        'Focus on critical gaps first',
        'Schedule regular study sessions',
        'Practice with real-world examples',
        'Seek help from faculty if needed'
      ],
      estimatedRecoveryTime: `${missedTopics.length * 1.5} hours`,
      priorityOrder: missedTopics.map((topic, index) => ({
        topic,
        priority: index < 2 ? 'High' : index < 4 ? 'Medium' : 'Low',
        reason: `This topic is ${index < 2 ? 'fundamental' : 'important'} for course progression`
      }))
    };

    return analysis;
  }

  // Suggest difficulty adjustment
  async suggestDifficultyAdjustment(testResults, currentDifficulty) {
    logger.info('Suggesting difficulty adjustment (mock)');
    
    const avgScore = testResults.reduce((sum, r) => sum + r.score, 0) / testResults.length;
    
    let newDifficulty = currentDifficulty;
    let reasoning = '';

    if (avgScore >= 85) {
      newDifficulty = currentDifficulty === 'easy' ? 'medium' : 
                      currentDifficulty === 'medium' ? 'hard' : 'hard';
      reasoning = 'Student is performing well, increase difficulty';
    } else if (avgScore < 60) {
      newDifficulty = currentDifficulty === 'hard' ? 'medium' : 
                      currentDifficulty === 'medium' ? 'easy' : 'easy';
      reasoning = 'Student needs more practice at easier level';
    } else {
      newDifficulty = currentDifficulty;
      reasoning = 'Current difficulty is appropriate';
    }

    return {
      suggestedDifficulty: newDifficulty,
      reasoning,
      confidence: avgScore >= 70 && avgScore <= 85 ? 'high' : 'medium'
    };
  }
}

module.exports = new MockAIService();
