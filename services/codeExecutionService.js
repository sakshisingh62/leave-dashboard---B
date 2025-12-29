const { spawn } = require('child_process');
const fs = require('fs').promises;
const path = require('path');
const os = require('os');
const logger = require('../utils/logger');

class CodeExecutionService {
  constructor() {
    this.tempDir = path.join(os.tmpdir(), 'code-execution');
    this.timeout = 10000; // 10 seconds max
    this.maxMemory = 256 * 1024 * 1024; // 256MB
  }

  async ensureTempDir() {
    try {
      await fs.mkdir(this.tempDir, { recursive: true });
    } catch (error) {
      // Directory might already exist
    }
  }

  generateFileName() {
    return `code_${Date.now()}_${Math.random().toString(36).substring(7)}`;
  }

  async executeCode(code, language, input = '', timeLimit = 5) {
    await this.ensureTempDir();
    const fileName = this.generateFileName();
    
    let result = {
      success: false,
      output: '',
      error: '',
      executionTime: 0,
      memoryUsed: 0
    };

    try {
      switch (language.toLowerCase()) {
        case 'python':
        case 'python3':
          result = await this.executePython(code, input, fileName, timeLimit);
          break;
        case 'javascript':
        case 'js':
        case 'node':
          result = await this.executeJavaScript(code, input, fileName, timeLimit);
          break;
        case 'java':
          result = await this.executeJava(code, input, fileName, timeLimit);
          break;
        case 'cpp':
        case 'c++':
          result = await this.executeCpp(code, input, fileName, timeLimit);
          break;
        case 'c':
          result = await this.executeC(code, input, fileName, timeLimit);
          break;
        default:
          result.error = `Unsupported language: ${language}`;
      }
    } catch (error) {
      result.error = error.message;
    }

    return result;
  }

  async executePython(code, input, fileName, timeLimit) {
    const filePath = path.join(this.tempDir, `${fileName}.py`);
    await fs.writeFile(filePath, code);

    return new Promise((resolve) => {
      const startTime = Date.now();
      const process = spawn('python3', [filePath], {
        timeout: timeLimit * 1000
      });

      let stdout = '';
      let stderr = '';

      if (input) {
        process.stdin.write(input);
        process.stdin.end();
      }

      process.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      process.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      process.on('close', async (code) => {
        const executionTime = Date.now() - startTime;
        
        // Cleanup
        try {
          await fs.unlink(filePath);
        } catch (e) {}

        resolve({
          success: code === 0,
          output: stdout.trim(),
          error: stderr.trim(),
          executionTime,
          exitCode: code
        });
      });

      process.on('error', async (err) => {
        try {
          await fs.unlink(filePath);
        } catch (e) {}

        resolve({
          success: false,
          output: '',
          error: err.message,
          executionTime: Date.now() - startTime
        });
      });

      // Timeout handling
      setTimeout(() => {
        process.kill('SIGTERM');
      }, timeLimit * 1000);
    });
  }

  async executeJavaScript(code, input, fileName, timeLimit) {
    const filePath = path.join(this.tempDir, `${fileName}.js`);
    
    // Wrap code to handle input
    const wrappedCode = `
const input = \`${input.replace(/`/g, '\\`')}\`;
const lines = input.trim().split('\\n');
let lineIndex = 0;
const readline = () => lines[lineIndex++] || '';

${code}
`;
    
    await fs.writeFile(filePath, wrappedCode);

    return new Promise((resolve) => {
      const startTime = Date.now();
      const process = spawn('node', [filePath], {
        timeout: timeLimit * 1000
      });

      let stdout = '';
      let stderr = '';

      process.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      process.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      process.on('close', async (code) => {
        const executionTime = Date.now() - startTime;
        
        try {
          await fs.unlink(filePath);
        } catch (e) {}

        resolve({
          success: code === 0,
          output: stdout.trim(),
          error: stderr.trim(),
          executionTime,
          exitCode: code
        });
      });

      process.on('error', async (err) => {
        try {
          await fs.unlink(filePath);
        } catch (e) {}

        resolve({
          success: false,
          output: '',
          error: err.message,
          executionTime: Date.now() - startTime
        });
      });

      setTimeout(() => {
        process.kill('SIGTERM');
      }, timeLimit * 1000);
    });
  }

  async executeJava(code, input, fileName, timeLimit) {
    // Extract class name from code
    const classNameMatch = code.match(/public\s+class\s+(\w+)/);
    const className = classNameMatch ? classNameMatch[1] : 'Main';
    
    const filePath = path.join(this.tempDir, `${className}.java`);
    const classPath = this.tempDir;
    
    await fs.writeFile(filePath, code);

    return new Promise(async (resolve) => {
      const startTime = Date.now();
      
      // Compile
      const compile = spawn('javac', [filePath]);
      let compileError = '';
      
      compile.stderr.on('data', (data) => {
        compileError += data.toString();
      });

      compile.on('close', async (compileCode) => {
        if (compileCode !== 0) {
          try {
            await fs.unlink(filePath);
          } catch (e) {}
          
          resolve({
            success: false,
            output: '',
            error: `Compilation Error: ${compileError}`,
            executionTime: Date.now() - startTime
          });
          return;
        }

        // Run
        const run = spawn('java', ['-cp', classPath, className], {
          timeout: timeLimit * 1000
        });

        let stdout = '';
        let stderr = '';

        if (input) {
          run.stdin.write(input);
          run.stdin.end();
        }

        run.stdout.on('data', (data) => {
          stdout += data.toString();
        });

        run.stderr.on('data', (data) => {
          stderr += data.toString();
        });

        run.on('close', async (code) => {
          const executionTime = Date.now() - startTime;
          
          // Cleanup
          try {
            await fs.unlink(filePath);
            await fs.unlink(path.join(classPath, `${className}.class`));
          } catch (e) {}

          resolve({
            success: code === 0,
            output: stdout.trim(),
            error: stderr.trim(),
            executionTime,
            exitCode: code
          });
        });

        setTimeout(() => {
          run.kill('SIGTERM');
        }, timeLimit * 1000);
      });
    });
  }

  async executeCpp(code, input, fileName, timeLimit) {
    const sourcePath = path.join(this.tempDir, `${fileName}.cpp`);
    const binaryPath = path.join(this.tempDir, fileName);
    
    await fs.writeFile(sourcePath, code);

    return new Promise(async (resolve) => {
      const startTime = Date.now();
      
      // Compile
      const compile = spawn('g++', ['-o', binaryPath, sourcePath, '-std=c++17']);
      let compileError = '';
      
      compile.stderr.on('data', (data) => {
        compileError += data.toString();
      });

      compile.on('close', async (compileCode) => {
        if (compileCode !== 0) {
          try {
            await fs.unlink(sourcePath);
          } catch (e) {}
          
          resolve({
            success: false,
            output: '',
            error: `Compilation Error: ${compileError}`,
            executionTime: Date.now() - startTime
          });
          return;
        }

        // Run
        const run = spawn(binaryPath, [], {
          timeout: timeLimit * 1000
        });

        let stdout = '';
        let stderr = '';

        if (input) {
          run.stdin.write(input);
          run.stdin.end();
        }

        run.stdout.on('data', (data) => {
          stdout += data.toString();
        });

        run.stderr.on('data', (data) => {
          stderr += data.toString();
        });

        run.on('close', async (code) => {
          const executionTime = Date.now() - startTime;
          
          // Cleanup
          try {
            await fs.unlink(sourcePath);
            await fs.unlink(binaryPath);
          } catch (e) {}

          resolve({
            success: code === 0,
            output: stdout.trim(),
            error: stderr.trim(),
            executionTime,
            exitCode: code
          });
        });

        setTimeout(() => {
          run.kill('SIGTERM');
        }, timeLimit * 1000);
      });
    });
  }

  async executeC(code, input, fileName, timeLimit) {
    const sourcePath = path.join(this.tempDir, `${fileName}.c`);
    const binaryPath = path.join(this.tempDir, fileName);
    
    await fs.writeFile(sourcePath, code);

    return new Promise(async (resolve) => {
      const startTime = Date.now();
      
      // Compile
      const compile = spawn('gcc', ['-o', binaryPath, sourcePath]);
      let compileError = '';
      
      compile.stderr.on('data', (data) => {
        compileError += data.toString();
      });

      compile.on('close', async (compileCode) => {
        if (compileCode !== 0) {
          try {
            await fs.unlink(sourcePath);
          } catch (e) {}
          
          resolve({
            success: false,
            output: '',
            error: `Compilation Error: ${compileError}`,
            executionTime: Date.now() - startTime
          });
          return;
        }

        // Run
        const run = spawn(binaryPath, [], {
          timeout: timeLimit * 1000
        });

        let stdout = '';
        let stderr = '';

        if (input) {
          run.stdin.write(input);
          run.stdin.end();
        }

        run.stdout.on('data', (data) => {
          stdout += data.toString();
        });

        run.stderr.on('data', (data) => {
          stderr += data.toString();
        });

        run.on('close', async (code) => {
          const executionTime = Date.now() - startTime;
          
          // Cleanup
          try {
            await fs.unlink(sourcePath);
            await fs.unlink(binaryPath);
          } catch (e) {}

          resolve({
            success: code === 0,
            output: stdout.trim(),
            error: stderr.trim(),
            executionTime,
            exitCode: code
          });
        });

        setTimeout(() => {
          run.kill('SIGTERM');
        }, timeLimit * 1000);
      });
    });
  }

  // Run test cases against code
  async runTestCases(code, language, testCases, timeLimit = 5) {
    const results = [];
    let totalPassed = 0;
    let totalPoints = 0;
    let earnedPoints = 0;

    for (let i = 0; i < testCases.length; i++) {
      const testCase = testCases[i];
      const result = await this.executeCode(code, language, testCase.input, timeLimit);
      
      const expectedOutput = testCase.expectedOutput.trim();
      const actualOutput = result.output.trim();
      const passed = actualOutput === expectedOutput;
      
      if (passed) {
        totalPassed++;
        earnedPoints += testCase.points || 10;
      }
      totalPoints += testCase.points || 10;

      results.push({
        testCase: i + 1,
        passed,
        input: testCase.isHidden ? '[Hidden]' : testCase.input,
        expectedOutput: testCase.isHidden ? '[Hidden]' : expectedOutput,
        actualOutput: testCase.isHidden && !passed ? '[Hidden]' : actualOutput,
        executionTime: result.executionTime,
        error: result.error,
        points: testCase.points || 10,
        earnedPoints: passed ? (testCase.points || 10) : 0
      });
    }

    return {
      results,
      summary: {
        totalTestCases: testCases.length,
        passed: totalPassed,
        failed: testCases.length - totalPassed,
        score: totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 0,
        earnedPoints,
        totalPoints
      }
    };
  }
}

module.exports = new CodeExecutionService();
