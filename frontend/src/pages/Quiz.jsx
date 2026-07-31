import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import ReactMarkdown from 'react-markdown';
import { getRoleQuiz, submitQuizAnswerDetailed, getSessionResults } from '../api/client';

const PROGRAMMING_LANGUAGES = ['Python', 'Java', 'C++', 'C', 'JavaScript', 'Go', 'Rust'];

const TOTAL_QUIZ_TIME_LIMIT = 40 * 60; // 40 minutes in seconds

export default function Quiz() {
  const navigate = useNavigate();
  const { sessionId: urlSessionId } = useParams();
  const sessionId = urlSessionId || localStorage.getItem('latestSessionId');

  // State
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [results, setResults] = useState({});
  const [phase, setPhase] = useState('loading'); // loading | intro | question | feedback | done
  const [totalTimeLeft, setTotalTimeLeft] = useState(TOTAL_QUIZ_TIME_LIMIT);
  const [timeLeft, setTimeLeft] = useState(60);
  const [expandedQuestions, setExpandedQuestions] = useState({});
  const [selectedOption, setSelectedOption] = useState('');
  const [textAnswer, setTextAnswer] = useState('');
  const [score, setScore] = useState(0);
  const [detectedRole, setDetectedRole] = useState('');
  const [sessionResultsData, setSessionResultsData] = useState(null);
  const [grading, setGrading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState('Python');

  // Refs
  const timerRef = useRef(null);
  const startTimeRef = useRef(null);
  const handleAutoSubmitRef = useRef(null);

  // Fetch quiz on mount or sessionId changes
  const initQuiz = useCallback(async () => {
    if (!sessionId) return;
    try {
      setPhase('loading');
      setErrorMsg('');
      const data = await getRoleQuiz(sessionId);
      setQuestions(data.questions || []);
      setDetectedRole(data.detected_role || 'Candidate');
      setCurrentIndex(0);
      setAnswers({});
      setResults({});
      setScore(0);
      setTotalTimeLeft(TOTAL_QUIZ_TIME_LIMIT);
      setPhase('intro');
    } catch (err) {
      console.error(err);
      if (err.code === 'ECONNABORTED' || err.message?.includes('timeout')) {
        setErrorMsg('Quiz generation timed out, please try again.');
      } else {
        setErrorMsg(err.response?.data?.detail || 'Failed to load personalized quiz. Please verify backend is running.');
      }
      setPhase('intro');
    }
  }, [sessionId]);

  useEffect(() => {
    initQuiz();
  }, [initQuiz]);

  const currentQuestion = questions[currentIndex];

  // Track start time of current question for time analysis stats
  useEffect(() => {
    if (phase === 'question' && currentQuestion) {
      startTimeRef.current = Date.now();
      setTimeLeft(currentQuestion.time_limit || 60);
    }
  }, [phase, currentIndex, currentQuestion]);

  // Overall Quiz countdown timer
  useEffect(() => {
    let interval = null;
    if ((phase === 'question' || phase === 'feedback') && questions.length > 0) {
      interval = setInterval(() => {
        setTotalTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            handleQuizTimeOut();
            return 0;
          }
          return prev - 1;
        });
        if (phase === 'question') {
          setTimeLeft((prev) => {
            if (prev <= 1) {
              if (handleAutoSubmitRef.current) {
                handleAutoSubmitRef.current();
              }
              return 0;
            }
            return prev - 1;
          });
        }
      }, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [phase, questions.length]);

  const handleQuizTimeOut = async () => {
    setPhase('loading');
    if (timerRef.current) clearInterval(timerRef.current);

    // Auto submit all remaining questions as skipped/timed out
    for (let i = currentIndex; i < questions.length; i++) {
      const q = questions[i];
      try {
        await submitQuizAnswerDetailed(q.id, "Skipped (Timeout)", 0);
      } catch (err) {
        console.error(`Failed to submit timeout for question ${q.id}:`, err);
      }
    }

    // Load final results
    try {
      const resultsData = await getSessionResults(sessionId);
      setSessionResultsData(resultsData);
    } catch (err) {
      console.error('Failed to load final stats:', err);
    }
    setPhase('done');
  };

  const handleStartQuiz = () => {
    setPhase('question');
  };

  const handleAutoSubmit = () => {
    const isMcq = currentQuestion?.question_type === 'mcq';
    handleSubmitAnswer(isMcq ? '' : "I'd like to skip this question.");
  };

  useEffect(() => {
    handleAutoSubmitRef.current = handleAutoSubmit;
  }, [handleAutoSubmit]);

  const handleSkip = () => {
    handleSubmitAnswer("I'd like to skip this question.");
  };

  const handleSubmitAnswer = async (forcedAnswer) => {
    if (timerRef.current) clearInterval(timerRef.current);

    const timeTaken = startTimeRef.current
      ? Math.round((Date.now() - startTimeRef.current) / 1000)
      : 5;

    const finalTimeTaken = timeTaken || 1;

    let ansText = '';
    if (forcedAnswer !== undefined) {
      ansText = forcedAnswer;
    } else {
      ansText = currentQuestion.question_type === 'mcq' ? selectedOption : textAnswer;
    }

    // Save answer locally
    setAnswers(prev => ({ ...prev, [currentQuestion.id]: ansText }));

    try {
      setGrading(true);
      const isDsa = currentQuestion.category === 'dsa';
      const res = await submitQuizAnswerDetailed(
        currentQuestion.id,
        ansText,
        finalTimeTaken,
        isDsa ? selectedLanguage : null
      );

      setResults(prev => ({
        ...prev,
        [currentQuestion.id]: {
          is_correct: res.is_correct,
          correct_answer: res.correct_answer,
          explanation: res.explanation
        }
      }));

      if (res.is_correct) {
        setScore(prev => prev + 1);
      }

      setGrading(false);
      advanceNext();

    } catch (err) {
      console.error(err);
      setGrading(false);
      // Fallback in case of error: grade false
      setResults(prev => ({
        ...prev,
        [currentQuestion.id]: {
          is_correct: false,
          correct_answer: currentQuestion.correct_answer || 'Error',
          explanation: 'Could not communicate with backend for grading.'
        }
      }));
      advanceNext();
    }
  };

  const advanceNext = async () => {
    setSelectedOption('');
    setTextAnswer('');

    if (currentIndex + 1 < questions.length) {
      setCurrentIndex(prev => prev + 1);
      setPhase('question');
    } else {
      // Completed last question
      setPhase('loading');
      try {
        const resultsData = await getSessionResults(sessionId);
        setSessionResultsData(resultsData);
      } catch (err) {
        console.error('Failed to load final stats:', err);
      }
      setPhase('done');
    }
  };

  // Grade calculation helper
  const getGrade = (correct, total) => {
    const ratio = correct / total;
    if (ratio >= 0.9) return { grade: 'A', color: '#1D9E75' };
    if (ratio >= 0.8) return { grade: 'B', color: '#378ADD' };
    if (ratio >= 0.7) return { grade: 'C', color: '#EF9F27' };
    if (ratio >= 0.6) return { grade: 'D', color: '#EF9F27' };
    return { grade: 'F', color: '#E24B4A' };
  };

  // Missing session fallback screen
  if (!sessionId) {
    return (
      <div className="flex flex-col items-center justify-center py-20 bg-white border border-gray-200 rounded-xl p-8 max-w-2xl mx-auto text-center space-y-4 shadow-sm mt-8">
        <div className="w-16 h-16 bg-red-50 text-red-600 border border-red-200 rounded-full flex items-center justify-center mx-auto text-3xl font-semibold">
          ⚠️
        </div>
        <h3 className="font-semibold text-gray-800 text-lg">
          Please upload your resume first to get a personalized quiz
        </h3>
        <button
          onClick={() => navigate('/')}
          className="bg-blue-600 text-white px-6 py-2.5 rounded-xl font-medium hover:bg-blue-700 transition"
        >
          Go to Upload
        </button>
      </div>
    );
  }

  // Error Screen
  if (errorMsg && questions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 bg-white border border-gray-200 rounded-xl p-8 max-w-2xl mx-auto text-center space-y-4 shadow-sm mt-8">
        <div className="w-16 h-16 bg-red-50 text-red-650 border border-red-200 rounded-full flex items-center justify-center mx-auto text-3xl font-semibold">
          ⚠️
        </div>
        <h3 className="font-semibold text-gray-800 text-lg">
          Quiz Generation Failed
        </h3>
        <p className="text-sm text-gray-500 max-w-md">
          {errorMsg}
        </p>
        <button
          onClick={initQuiz}
          className="bg-purple-600 text-white px-6 py-2.5 rounded-xl font-medium hover:bg-purple-700 transition shadow-sm"
        >
          Retry Generating Quiz
        </button>
      </div>
    );
  }

  // Loading Screen
  if (phase === 'loading') {
    return (
      <div className="flex flex-col items-center justify-center py-20 bg-white border border-gray-200 rounded-xl p-8 max-w-2xl mx-auto">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mb-4"></div>
        <h3 className="font-semibold text-gray-800">Customizing Quiz Questions...</h3>
        <p className="text-sm text-gray-500 mt-2">AI is tailoring 20 coding, reasoning, and role-specific questions.</p>
      </div>
    );
  }

  // Intro Screen
  if (phase === 'intro') {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-gray-200 rounded-2xl p-8 space-y-6 shadow-sm">
        <div className="text-center space-y-4">
          <div className="w-20 h-20 bg-purple-50 text-purple-600 border border-purple-200 rounded-full flex items-center justify-center mx-auto text-4xl">
            🎯
          </div>
          <h2 className="text-2xl font-bold text-gray-900">Personalized Technical Challenge</h2>
          <p className="text-sm text-gray-500 leading-relaxed">
            We analyzed your job description and detected your role:
            <span className="block font-bold text-purple-700 mt-1 text-lg">{detectedRole}</span>
          </p>
        </div>

        {errorMsg && (
          <p className="text-red-500 text-sm text-center bg-red-50 p-3 rounded-lg border border-red-200">{errorMsg}</p>
        )}

        <div className="bg-gray-50 rounded-xl p-5 border border-gray-100 space-y-3 text-sm text-gray-700">
          <p className="font-semibold text-gray-800">Quiz details:</p>
          <ul className="list-disc pl-5 space-y-2">
            <li><strong>Total questions:</strong> 20 custom questions</li>
            <li><strong>Topic breakdown:</strong> 6 DSA algorithms, 6 logical reasoning, 8 role-specific technical questions</li>
            <li><strong>MCQ Questions:</strong> 60-second limit. Direct grading feedback.</li>
            <li><strong>Coding & Text Questions:</strong> 120-second limit. Instant LLM code evaluations.</li>
            <li><strong>Leaderboard:</strong> Your results will be saved in real-time.</li>
          </ul>
        </div>

        <button
          onClick={handleStartQuiz}
          disabled={questions.length === 0}
          className="w-full bg-purple-600 text-white py-3.5 rounded-xl font-medium hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition text-base"
        >
          {questions.length > 0 ? 'Start Custom Quiz' : 'Generating Questions...'}
        </button>
      </div>
    );
  }

  // Question & Feedback Screen
  if (phase === 'question' || phase === 'feedback') {
    const qCount = questions.length;
    const progressPercent = ((currentIndex + 1) / qCount) * 100;
    const isMcq = currentQuestion?.question_type === 'mcq';

    // Color code categories
    const catColors = {
      dsa: { bg: '#EEEDFE', text: '#534AB7', border: '#C4C0F5', label: 'DSA' },
      reasoning: { bg: '#E1F5EE', text: '#0F6E56', border: '#5DCAA5', label: 'Reasoning' },
      technical: { bg: '#FAEEDA', text: '#854F0B', border: '#FAEEDA', label: 'Technical' }
    }[currentQuestion.category] || { bg: '#F3F4F6', text: '#374151', border: '#E5E7EB', label: 'General' };

    // Timer visual feedback
    const maxTime = currentQuestion.time_limit || 60;
    const timeRatio = timeLeft / maxTime;
    const timerColor = timeRatio > 0.5 ? '#10B981' : timeRatio > 0.2 ? '#F59E0B' : '#EF4444';

    // Feedback content
    const currentFeedback = results[currentQuestion.id];

    return (
      <div className="max-w-3xl mx-auto space-y-6 relative pb-28">
        
        {/* Progress Tracker */}
        <div className="w-full space-y-2">
          <div className="flex justify-between items-center text-xs text-gray-500 font-medium">
            <span>Question {currentIndex + 1} of {qCount}</span>
            <span className="font-bold text-purple-700">{Math.round(progressPercent)}% Completed</span>
          </div>
          <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div className="bg-purple-600 h-full transition-all duration-300" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>

        {/* Overall Quiz Timer Header */}
        <div className="bg-white border border-gray-200 rounded-xl p-4 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2 text-gray-700 dark:text-gray-250">
            <span className="text-lg">⏱️</span>
            <span className="font-semibold text-sm">Total Quiz Time Remaining:</span>
            <span className={`font-mono text-lg font-bold ${
              totalTimeLeft < 5 * 60 ? 'text-red-600 animate-pulse' : 'text-purple-700'
            }`}>
              {Math.floor(totalTimeLeft / 60)}:{(totalTimeLeft % 60).toString().padStart(2, '0')}
            </span>
          </div>
          <div className="text-xs font-semibold text-gray-500">
            Manage your pace across the remaining {qCount - currentIndex} questions
          </div>
        </div>

        {/* Badges Card */}
        <div className="bg-white border border-gray-200 rounded-xl p-4 flex gap-2 shadow-sm">
          <span 
            className="text-xs font-semibold px-3 py-1 rounded-full uppercase border"
            style={{ background: catColors.bg, color: catColors.text, borderColor: catColors.border }}
          >
            {catColors.label}
          </span>
          <span className="text-xs font-semibold bg-gray-100 text-gray-600 border border-gray-200 px-3 py-1 rounded-full uppercase capitalize">
            {currentQuestion.difficulty}
          </span>
        </div>

        {/* Question Statement */}
        <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="text-lg font-bold text-gray-900 leading-relaxed markdown-container">
            <ReactMarkdown>{currentQuestion.question_text}</ReactMarkdown>
          </div>
        </div>

        {/* Answer Box */}
        {phase === 'question' ? (
          <div className="space-y-4">
            {isMcq && currentQuestion.options ? (
              <div className="grid grid-cols-1 gap-3">
                {currentQuestion.options.map((option, idx) => {
                  const letter = option.trim().startsWith('A)') ? 'A' :
                                 option.trim().startsWith('B)') ? 'B' :
                                 option.trim().startsWith('C)') ? 'C' :
                                 option.trim().startsWith('D)') ? 'D' : option[0];
                  const isSelected = selectedOption === letter;
                  return (
                    <button
                      key={idx}
                      onClick={() => setSelectedOption(letter)}
                      className={`w-full text-left p-4 rounded-xl border transition flex items-center justify-between ${
                        isSelected
                          ? 'border-purple-600 bg-purple-50/20 text-purple-900 font-semibold'
                          : 'border-gray-200 bg-white hover:border-purple-300 hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center">
                        <span className="inline-block w-6 h-6 rounded-full bg-gray-100 border text-center text-xs leading-5 font-semibold text-gray-500 mr-3">
                          {letter}
                        </span>
                        <span>{option}</span>
                      </div>
                      {isSelected && <span className="text-purple-600">✓</span>}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3">
                {currentQuestion.category === 'dsa' && (
                  <div className="flex items-center gap-2">
                    <label htmlFor="language-select" className="text-xs font-semibold text-gray-600 dark:text-gray-400">
                      Select Programming Language:
                    </label>
                    <select
                      id="language-select"
                      value={selectedLanguage}
                      onChange={(e) => setSelectedLanguage(e.target.value)}
                      className="text-xs bg-white border border-gray-300 rounded px-2.5 py-1 text-gray-700 focus:outline-none focus:ring-1 focus:ring-purple-500 font-medium cursor-pointer"
                    >
                      {PROGRAMMING_LANGUAGES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-sm">
                  <div className="bg-gray-50 border-b border-gray-200 px-4 py-2 flex items-center justify-between text-xs text-gray-500 font-medium">
                    <span>
                      {currentQuestion.category === 'dsa' ? `${selectedLanguage} / Answer Editor` : 'Answer Editor'}
                    </span>
                    <span>Auto-saves Answer</span>
                  </div>
                  <textarea
                    value={textAnswer}
                    onChange={(e) => setTextAnswer(e.target.value)}
                    placeholder={
                      currentQuestion.category === 'dsa'
                        ? `Write your ${selectedLanguage} solution here...`
                        : "Provide your solution implementation or textual answer here..."
                    }
                    className="w-full h-48 p-4 font-mono text-sm focus:outline-none resize-none"
                  />
                </div>
              </div>
            )}

            {/* Bottom Actions */}
            <div className="flex items-center justify-between pt-4">
              <button
                onClick={handleSkip}
                disabled={grading}
                className="bg-transparent border border-gray-300 text-gray-500 hover:bg-gray-50 px-6 py-3 rounded-xl font-medium transition disabled:opacity-50"
              >
                Skip Question →
              </button>
              <button
                onClick={() => handleSubmitAnswer()}
                disabled={grading || (isMcq ? !selectedOption : !textAnswer.trim())}
                className="bg-purple-600 text-white px-8 py-3 rounded-xl font-medium hover:bg-purple-700 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed transition shadow-sm"
              >
                {grading ? 'Evaluating...' : 'Submit Answer'}
              </button>
            </div>
          </div>
        ) : null}

        {/* Slides-in feedback card */}
        {phase === 'feedback' && currentFeedback && (
          <div className="fixed bottom-6 left-6 right-6 max-w-3xl mx-auto z-50 animate-in slide-in-from-bottom duration-300">
            {(() => {
              const isSkipped = answers[currentQuestion.id] === "I'd like to skip this question." || 
                               answers[currentQuestion.id] === "Skipped (Timeout)" || 
                               answers[currentQuestion.id] === "";
              const cardBgClass = currentFeedback.is_correct
                ? 'border-green-200 bg-green-50 text-green-900'
                : isSkipped
                ? 'border-yellow-250 bg-yellow-50 text-yellow-900'
                : 'border-red-200 bg-red-50 text-red-900';
              const titleText = currentFeedback.is_correct
                ? '✓ Correct Answer!'
                : isSkipped
                ? '➡️ Question Skipped'
                : '✗ Incorrect Answer';
              return (
                <div className={`border p-5 rounded-xl shadow-lg space-y-3 ${cardBgClass}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-base flex items-center gap-2">
                      {titleText}
                    </span>
                    <span className="text-xs opacity-80">Advancing in 3s...</span>
                  </div>
                  
                  {!currentFeedback.is_correct && (
                    <p className="text-sm font-semibold">
                      Correct Option was: <span className="font-mono bg-white/70 px-2 py-0.5 rounded border border-red-200">{currentFeedback.correct_answer}</span>
                    </p>
                  )}

                  <p className="text-xs leading-relaxed opacity-90 whitespace-pre-wrap">
                    <strong>Explanation:</strong> {currentFeedback.explanation}
                  </p>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    );
  }

  // Done/Results Screen
  if (phase === 'done' && sessionResultsData) {
    const accuracy = Math.round((score / questions.length) * 100);
    const gr = getGrade(score, questions.length);

    // Calculate time metrics from attempts
    const timeTakenList = sessionResultsData.results?.map(r => r.time_taken_seconds) || [];
    const fastest = timeTakenList.length > 0 ? Math.min(...timeTakenList) : 0;
    const slowest = timeTakenList.length > 0 ? Math.max(...timeTakenList) : 0;
    const avgTime = timeTakenList.length > 0 ? Math.round(timeTakenList.reduce((a, b) => a + b, 0) / timeTakenList.length) : 0;

    const breakdown = sessionResultsData.category_breakdown || {};

    return (
      <div className="max-w-4xl mx-auto space-y-6 pb-20">
        
        {/* Results Hero Header */}
        <div className="bg-white border border-gray-200 rounded-2xl p-8 shadow-sm flex flex-col md:flex-row items-center gap-8 justify-between">
          <div className="flex items-center gap-5">
            <div 
              className="w-20 h-20 rounded-full flex items-center justify-center text-3xl font-extrabold shadow-inner border"
              style={{ color: gr.color, backgroundColor: `${gr.color}0A`, borderColor: `${gr.color}25` }}
            >
              {gr.grade}
            </div>
            <div>
              <p className="text-xs font-semibold text-purple-600 uppercase tracking-widest">Challenge Completed</p>
              <h2 className="text-2xl font-bold text-gray-900 mt-1">Quiz Report Card</h2>
              <p className="text-sm text-gray-500 mt-1">Personalized assessment for: <strong className="text-gray-700">{detectedRole}</strong></p>
            </div>
          </div>
          <div className="flex gap-4">
            <div className="bg-gray-50 border border-gray-150 px-6 py-4 rounded-xl text-center min-w-[120px]">
              <p className="text-gray-400 text-xs font-semibold uppercase">Score</p>
              <p className="text-2xl font-bold text-gray-800 mt-1">{score} / 20</p>
            </div>
            <div className="bg-gray-50 border border-gray-150 px-6 py-4 rounded-xl text-center min-w-[120px]">
              <p className="text-gray-400 text-xs font-semibold uppercase">Accuracy</p>
              <p className="text-2xl font-bold text-gray-800 mt-1">{accuracy}%</p>
            </div>
          </div>
        </div>

        {/* Category & Time Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* Category Breakdown */}
          <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-5">
            <h3 className="font-bold text-gray-900 border-b border-gray-100 pb-3">Topic Performance</h3>
            <div className="space-y-4">
              {[
                { key: 'dsa', label: 'DSA coding', max: 6 },
                { key: 'reasoning', label: 'Logical Reasoning', max: 6 },
                { key: 'technical', label: 'Role-Specific Technical', max: 8 }
              ].map(cat => {
                const statsObj = breakdown[cat.key] || { correct: 0, total: cat.max };
                const pct = Math.round((statsObj.correct / cat.max) * 100) || 0;
                return (
                  <div key={cat.key} className="space-y-2">
                    <div className="flex justify-between text-xs font-medium text-gray-700">
                      <span>{cat.label}</span>
                      <span className="font-bold text-gray-900">{statsObj.correct} / {cat.max} correct ({pct}%)</span>
                    </div>
                    <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                      <div className="bg-purple-600 h-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Time Metrics */}
          <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-5">
            <h3 className="font-bold text-gray-900 border-b border-gray-100 pb-3">Time Analysis</h3>
            <div className="grid grid-cols-3 gap-4">
              <div className="text-center p-3 bg-gray-50 border border-gray-100 rounded-xl">
                <p className="text-[10px] text-gray-400 font-semibold uppercase">Fastest</p>
                <p className="text-xl font-bold text-gray-800 mt-1">{fastest}s</p>
              </div>
              <div className="text-center p-3 bg-gray-50 border border-gray-100 rounded-xl">
                <p className="text-[10px] text-gray-400 font-semibold uppercase">Slowest</p>
                <p className="text-xl font-bold text-gray-800 mt-1">{slowest}s</p>
              </div>
              <div className="text-center p-3 bg-gray-50 border border-gray-100 rounded-xl">
                <p className="text-[10px] text-gray-400 font-semibold uppercase">Average</p>
                <p className="text-xl font-bold text-gray-800 mt-1">{avgTime}s</p>
              </div>
            </div>
            <p className="text-xs text-gray-400 italic text-center">Calculated across all answered technical, logical reasoning, and DSA challenges.</p>
          </div>
        </div>

        {/* Detailed Question Review Table */}
        <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-4 overflow-hidden">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div>
              <h3 className="font-bold text-gray-900">Attempt Details</h3>
              <p className="text-xs text-gray-400 mt-0.5">Click on any question row to view the full question, correct answers, and AI feedback/explanations.</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-500">
              <thead className="text-xs text-gray-700 uppercase bg-gray-50 font-bold border-b border-gray-100">
                <tr>
                  <th scope="col" className="px-6 py-3">Q#</th>
                  <th scope="col" className="px-6 py-3">Category</th>
                  <th scope="col" className="px-6 py-3">Question</th>
                  <th scope="col" className="px-6 py-3">Result</th>
                  <th scope="col" className="px-6 py-3 text-center">Time</th>
                  <th scope="col" className="px-4 py-3 text-center">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sessionResultsData.results?.map((resItem, idx) => {
                  const isSkipped = resItem.user_answer === "I'd like to skip this question." || 
                                    resItem.user_answer === "Skipped (Timeout)" || 
                                    resItem.user_answer === "";
                  const isExpanded = !!expandedQuestions[idx];
                  return (
                    <React.Fragment key={idx}>
                      <tr 
                        onClick={() => setExpandedQuestions(prev => ({ ...prev, [idx]: !prev[idx] }))}
                        className="hover:bg-gray-50/50 cursor-pointer transition-colors"
                      >
                        <td className="px-6 py-4 font-bold text-gray-900">{idx + 1}</td>
                        <td className="px-6 py-4 capitalize font-medium text-xs text-purple-700">{resItem.category}</td>
                        <td className="px-6 py-4 max-w-sm truncate text-gray-700" title={resItem.question_text}>{resItem.question_text}</td>
                        <td className="px-6 py-4">
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            resItem.is_correct 
                              ? 'bg-green-50 text-green-700 border border-green-200' 
                              : isSkipped
                              ? 'bg-yellow-50 text-yellow-750 border border-yellow-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}>
                            {resItem.is_correct ? 'Correct' : isSkipped ? 'Skipped' : 'Incorrect'}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-center text-gray-700">{resItem.time_taken_seconds}s</td>
                        <td className="px-4 py-4 text-center text-gray-400 font-semibold text-xs whitespace-nowrap">
                          {isExpanded ? '▲ Close' : '▼ View'}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr>
                          <td colSpan={6} className="bg-gray-50/50 dark:bg-gray-800/40 p-5 border-b border-gray-150 dark:border-gray-700">
                            <div className="space-y-4 text-sm text-gray-800 dark:text-gray-200">
                              <div>
                                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-400 mb-1">Question</h4>
                                <div className="font-medium markdown-container text-gray-800">
                                  <ReactMarkdown>{resItem.question_text}</ReactMarkdown>
                                </div>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-1">
                                  <h4 className="font-bold text-xs uppercase tracking-wider text-gray-400">Your Answer</h4>
                                  <div className="p-3 bg-white dark:bg-gray-900 border dark:border-gray-700 rounded-lg font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                                    {isSkipped ? <span className="italic text-gray-400">Skipped / Unanswered</span> : resItem.user_answer}
                                  </div>
                                </div>
                                <div className="space-y-1">
                                  <h4 className="font-bold text-xs uppercase tracking-wider text-gray-400">Correct Answer</h4>
                                  <div className="p-3 bg-white dark:bg-gray-900 border dark:border-gray-700 rounded-lg font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                                    {resItem.correct_answer}
                                  </div>
                                </div>
                              </div>
                              <div>
                                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-400 mb-1">Explanation</h4>
                                <p className="leading-relaxed bg-purple-50/10 dark:bg-purple-900/10 p-3 rounded-lg border border-purple-100 dark:border-purple-900/30 whitespace-pre-wrap">{resItem.explanation || 'No explanation available.'}</p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Done Actions */}
        <div className="flex gap-4">
          <button
            onClick={initQuiz}
            className="flex-1 bg-purple-600 text-white py-3.5 rounded-xl font-medium hover:bg-purple-700 transition shadow-sm"
          >
            Retake Quiz
          </button>
          <button
            onClick={() => navigate(`/dashboard/${sessionId}`)}
            className="flex-1 bg-white border border-gray-200 text-gray-700 py-3.5 rounded-xl font-medium hover:bg-gray-50 transition"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return null;
}
