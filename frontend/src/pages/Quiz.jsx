import { useState, useEffect, useRef, useCallback } from 'react';
import { createSubjectQuiz, submitQuizBatch } from '../api/client';
import { useDraft } from '../context/useDraft';

import QuizIntake from '../components/quiz/QuizIntake';
import QuizLoader from '../components/quiz/QuizLoader';
import QuizQuestionCard from '../components/quiz/QuizQuestionCard';
import QuizResults from '../components/quiz/QuizResults';
import QuizNavigator from '../components/quiz/QuizNavigator';
import SubmitConfirmationModal from '../components/quiz/SubmitConfirmationModal';

export default function Quiz() {
  const {
    draftQuizJobTitle,
    setDraftQuizJobTitle,
    draftQuizSelectedSubjects,
    setDraftQuizSelectedSubjects,
    draftQuizQuestions,
    setDraftQuizQuestions,
    draftQuizCurrentIndex,
    setDraftQuizCurrentIndex,
    draftQuizAnswers,
    setDraftQuizAnswers,
    draftQuizResults,
    setDraftQuizResults,
    draftQuizPhase,
    setDraftQuizPhase,
    draftQuizTotalTimeLeft,
    setDraftQuizTotalTimeLeft,
    draftQuizQuestionStatuses,
    setDraftQuizQuestionStatuses,
    draftSourcePath,
    setDraftSourcePath,
    clearDraft,
  } = useDraft();

  const isRestoringDraft = Boolean(draftSourcePath && draftSourcePath.startsWith('/quiz'));

  // Intake States
  const [jobTitle, setJobTitle] = useState(() =>
    isRestoringDraft && draftQuizJobTitle ? draftQuizJobTitle : ''
  );
  const [selectedSubjects, setSelectedSubjects] = useState(() =>
    isRestoringDraft && draftQuizSelectedSubjects && draftQuizSelectedSubjects.length > 0
      ? draftQuizSelectedSubjects
      : []
  );

  // Quiz States
  const [questions, setQuestions] = useState(() =>
    isRestoringDraft && draftQuizQuestions && draftQuizQuestions.length > 0
      ? draftQuizQuestions
      : []
  );
  const [currentIndex, setCurrentIndex] = useState(() =>
    isRestoringDraft && draftQuizCurrentIndex ? draftQuizCurrentIndex : 0
  );
  const [answers, setAnswers] = useState(() =>
    isRestoringDraft && draftQuizAnswers && Object.keys(draftQuizAnswers).length > 0
      ? draftQuizAnswers
      : {}
  );
  const [results, setResults] = useState(() =>
    isRestoringDraft && draftQuizResults && Object.keys(draftQuizResults).length > 0
      ? draftQuizResults
      : {}
  );
  const [phase, setPhase] = useState(() =>
    isRestoringDraft && draftQuizPhase ? draftQuizPhase : 'intake'
  ); // intake | loading | question | done
  const [totalTimeLeft, setTotalTimeLeft] = useState(() =>
    isRestoringDraft && draftQuizTotalTimeLeft ? draftQuizTotalTimeLeft : 0
  );
  const [selectedOption, setSelectedOption] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmModalUnansweredCount, setConfirmModalUnansweredCount] = useState(0);

  // Non-linear navigator states
  const [questionStatuses, setQuestionStatuses] = useState(() => {
    if (isRestoringDraft && draftQuizQuestionStatuses && Object.keys(draftQuizQuestionStatuses).length > 0) {
      return draftQuizQuestionStatuses;
    }
    if (isRestoringDraft && draftQuizQuestions && draftQuizQuestions.length > 0) {
      const initial = {};
      draftQuizQuestions.forEach((q) => {
        initial[q.id] = 'unvisited';
      });
      return initial;
    }
    return {};
  });
  const [questionTimes, setQuestionTimes] = useState({});

  // Refs for tracking timer details
  const currentQuestionStartTimeRef = useRef(null);
  const answersRef = useRef(answers);
  const questionTimesRef = useRef(questionTimes);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    questionTimesRef.current = questionTimes;
  }, [questionTimes]);

  // Continuous sync to DraftContext
  useEffect(() => {
    setDraftQuizJobTitle(jobTitle);
  }, [jobTitle, setDraftQuizJobTitle]);

  useEffect(() => {
    setDraftQuizSelectedSubjects(selectedSubjects);
  }, [selectedSubjects, setDraftQuizSelectedSubjects]);

  useEffect(() => {
    setDraftQuizQuestions(questions);
  }, [questions, setDraftQuizQuestions]);

  useEffect(() => {
    setDraftQuizCurrentIndex(currentIndex);
  }, [currentIndex, setDraftQuizCurrentIndex]);

  useEffect(() => {
    setDraftQuizAnswers(answers);
  }, [answers, setDraftQuizAnswers]);

  useEffect(() => {
    setDraftQuizResults(results);
  }, [results, setDraftQuizResults]);

  useEffect(() => {
    setDraftQuizPhase(phase);
  }, [phase, setDraftQuizPhase]);

  useEffect(() => {
    setDraftQuizTotalTimeLeft(totalTimeLeft);
  }, [totalTimeLeft, setDraftQuizTotalTimeLeft]);

  useEffect(() => {
    setDraftQuizQuestionStatuses(questionStatuses);
  }, [questionStatuses, setDraftQuizQuestionStatuses]);

  // Clear draft source path after restoring into initial state
  useEffect(() => {
    if (draftSourcePath && draftSourcePath.startsWith('/quiz')) {
      setDraftSourcePath(null);
    }
  }, [draftSourcePath, setDraftSourcePath]);

  // Clear draft on successful completion
  useEffect(() => {
    if (phase === 'done') {
      clearDraft();
    }
  }, [phase, clearDraft]);

  // Loader States
  const [loaderStepIdx, setLoaderStepIdx] = useState(0);

  // Perceived loading step updates
  useEffect(() => {
    if (phase !== 'loading') return;
    const interval = setInterval(() => {
      setLoaderStepIdx((prev) => (prev < 4 ? prev + 1 : prev));
    }, 5000);
    return () => clearInterval(interval);
  }, [phase]);

  // Dynamic initialization of the subject-based quiz
  const handleIntakeSubmit = async () => {
    if (!jobTitle || selectedSubjects.length === 0) return;
    
    try {
      setLoaderStepIdx(0);
      setPhase('loading');
      setErrorMsg('');
      
      const questionsData = await createSubjectQuiz(jobTitle, selectedSubjects);
      
      if (!questionsData || questionsData.length === 0) {
        throw new Error('No questions were returned by the quiz generator.');
      }

      setQuestions(questionsData);
      setCurrentIndex(0);
      setAnswers({});
      setResults({});
      setSelectedOption('');
      
      // Initialize question statuses
      const initialStatuses = {};
      questionsData.forEach((q) => {
        initialStatuses[q.id] = 'unvisited';
      });
      setQuestionStatuses(initialStatuses);
      setQuestionTimes({});

      // Calculate dynamic time limit: ~1.25 minutes per question in seconds
      const totalMinutes = Math.ceil(questionsData.length * 1.25);
      const totalTimeLimit = totalMinutes * 60;
      setTotalTimeLeft(totalTimeLimit);
      
      setPhase('question');
    } catch (err) {
      if (err.response?.status === 401) return;
      console.error(err);
      if (err.code === 'ECONNABORTED' || err.message?.includes('timeout')) {
        setErrorMsg('Quiz generation timed out. Please try again.');
      } else {
        setErrorMsg(err.response?.data?.detail || err.message || 'Failed to generate subject-based quiz.');
      }
      setPhase('intake');
    }
  };

  // Track start time of the current question
  useEffect(() => {
    if (phase === 'question' && questions[currentIndex]) {
      currentQuestionStartTimeRef.current = Date.now();
    }
  }, [phase, currentIndex, questions]);

  const submitAllAndFinish = useCallback(async (currentAnswers, currentTimes) => {
    setLoaderStepIdx(0);
    setPhase('loading');
    
    try {
      const answersList = questions.map((q) => ({
        question_id: q.id,
        user_answer: currentAnswers[q.id] || "I'd like to skip this question.",
        time_taken_seconds: Math.max(currentTimes[q.id] || 0, 1)
      }));

      const response = await submitQuizBatch(answersList);
      
      const newResults = {};
      if (response && response.results) {
        response.results.forEach((item) => {
          newResults[item.question_id] = {
            is_correct: item.is_correct,
            correct_answer: item.correct_answer,
            explanation: item.explanation,
            user_answer: item.user_answer,
            time_taken_seconds: item.time_taken_seconds
          };
        });
      }

      setResults(newResults);
      setPhase('done');
      clearDraft();
    } catch (err) {
      console.error("Critical error during quiz submission:", err);
      // Fallback
      const newResults = {};
      questions.forEach((q) => {
        newResults[q.id] = {
          is_correct: false,
          correct_answer: q.correct_answer || 'N/A',
          explanation: 'Could not connect to backend grading service.',
          user_answer: currentAnswers[q.id] || "I'd like to skip this question.",
          time_taken_seconds: Math.max(currentTimes[q.id] || 0, 1)
        };
      });
      setResults(newResults);
      setPhase('done');
      clearDraft();
    }
  }, [questions, clearDraft]);

  // Overall countdown timer loop
  useEffect(() => {
    let interval = null;
    if (phase === 'question' && questions.length > 0) {
      interval = setInterval(() => {
        setTotalTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            
            // Record time for current question before submitting
            const currentQuestion = questions[currentIndex];
            let finalTimes = { ...questionTimesRef.current };
            if (currentQuestion && currentQuestionStartTimeRef.current) {
              const elapsed = Math.round((Date.now() - currentQuestionStartTimeRef.current) / 1000);
              finalTimes[currentQuestion.id] = (finalTimes[currentQuestion.id] || 0) + elapsed;
            }
            
            submitAllAndFinish(answersRef.current, finalTimes);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [phase, questions, currentIndex, submitAllAndFinish]);

  const recordTimeForQuestion = (qId) => {
    if (currentQuestionStartTimeRef.current) {
      const elapsed = Math.round((Date.now() - currentQuestionStartTimeRef.current) / 1000);
      if (elapsed > 0) {
        setQuestionTimes(prev => ({
          ...prev,
          [qId]: (prev[qId] || 0) + elapsed
        }));
      }
    }
  };

  const advanceToNextUnvisited = () => {
    let nextIdx = (currentIndex + 1) % questions.length;
    let found = false;

    // First search for unvisited questions
    for (let i = 0; i < questions.length; i++) {
      const idx = (currentIndex + 1 + i) % questions.length;
      const q = questions[idx];
      const status = questionStatuses[q.id] || 'unvisited';
      if (status === 'unvisited') {
        nextIdx = idx;
        found = true;
        break;
      }
    }

    // If no unvisited questions, look for skipped or marked questions next
    if (!found) {
      for (let i = 0; i < questions.length; i++) {
        const idx = (currentIndex + 1 + i) % questions.length;
        const q = questions[idx];
        const status = questionStatuses[q.id] || 'unvisited';
        if (status === 'skipped' || status === 'marked') {
          nextIdx = idx;
          found = true;
          break;
        }
      }
    }

    const nextQuestion = questions[nextIdx];
    setSelectedOption(answers[nextQuestion.id] || '');
    setCurrentIndex(nextIdx);
  };

  const handleNavigateToQuestion = (targetIndex) => {
    const currentQuestion = questions[currentIndex];
    if (currentQuestion) {
      recordTimeForQuestion(currentQuestion.id);
    }
    const targetQuestion = questions[targetIndex];
    setSelectedOption(answers[targetQuestion.id] || '');
    setCurrentIndex(targetIndex);
  };

  const handleSaveNext = () => {
    const currentQuestion = questions[currentIndex];
    if (!currentQuestion) return;

    recordTimeForQuestion(currentQuestion.id);

    setAnswers(prev => ({ ...prev, [currentQuestion.id]: selectedOption }));
    setQuestionStatuses(prev => ({ ...prev, [currentQuestion.id]: 'attempted' }));

    advanceToNextUnvisited();
  };

  const handleMarkReview = () => {
    const currentQuestion = questions[currentIndex];
    if (!currentQuestion) return;

    recordTimeForQuestion(currentQuestion.id);

    if (selectedOption) {
      setAnswers(prev => ({ ...prev, [currentQuestion.id]: selectedOption }));
    }
    setQuestionStatuses(prev => ({ ...prev, [currentQuestion.id]: 'marked' }));

    advanceToNextUnvisited();
  };

  const handleSkip = () => {
    const currentQuestion = questions[currentIndex];
    if (!currentQuestion) return;

    recordTimeForQuestion(currentQuestion.id);

    setQuestionStatuses(prev => ({ ...prev, [currentQuestion.id]: 'skipped' }));

    advanceToNextUnvisited();
  };

  const executeSubmission = () => {
    const currentQuestion = questions[currentIndex];
    let finalTimes = { ...questionTimes };
    if (currentQuestion && currentQuestionStartTimeRef.current) {
      const elapsed = Math.round((Date.now() - currentQuestionStartTimeRef.current) / 1000);
      finalTimes[currentQuestion.id] = (finalTimes[currentQuestion.id] || 0) + elapsed;
    }
    submitAllAndFinish(answers, finalTimes);
  };

  const handleSubmitQuiz = () => {
    // Count unanswered questions (unvisited or skipped)
    const count = questions.filter((q) => {
      const status = questionStatuses[q.id] || 'unvisited';
      return status === 'unvisited' || status === 'skipped';
    }).length;

    if (count > 0) {
      setConfirmModalUnansweredCount(count);
      setShowConfirmModal(true);
    } else {
      executeSubmission();
    }
  };

  const handleRetakeQuiz = () => {
    // Reset all state to Intake (Step 1)
    setQuestions([]);
    setCurrentIndex(0);
    setAnswers({});
    setResults({});
    setSelectedOption('');
    setTotalTimeLeft(0);
    setErrorMsg('');
    setQuestionStatuses({});
    setQuestionTimes({});
    setPhase('intake');
    clearDraft();
  };

  // Orchestrated phase rendering
  if (phase === 'intake') {
    return (
      <QuizIntake
        jobTitle={jobTitle}
        setJobTitle={setJobTitle}
        selectedSubjects={selectedSubjects}
        setSelectedSubjects={setSelectedSubjects}
        onSubmit={handleIntakeSubmit}
        errorMsg={errorMsg}
      />
    );
  }

  if (phase === 'loading') {
    return <QuizLoader loaderStepIdx={loaderStepIdx} />;
  }

  if (phase === 'question') {
    const currentQuestion = questions[currentIndex];
    if (!currentQuestion) return null;

    // Calculate progress stats
    const attempted = questions.filter((q) => questionStatuses[q.id] === 'attempted').length;
    const marked = questions.filter((q) => questionStatuses[q.id] === 'marked').length;
    const skipped = questions.filter((q) => questionStatuses[q.id] === 'skipped').length;
    const unvisited = questions.filter(
      (q) => !questionStatuses[q.id] || questionStatuses[q.id] === 'unvisited'
    ).length;

    return (
      <div className="w-full max-w-[90rem] px-4 md:px-8 mx-auto mt-6 space-y-6">
        {/* Active Quiz Header with Progress summary */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 shadow-sm transition-colors duration-200">
          <div>
            <h2 className="text-xl font-bold text-gray-805 dark:text-white">Active Quiz Challenge</h2>
            <p className="text-xs text-gray-400 mt-1">Preparing for: <span className="font-semibold text-purple-700 dark:text-purple-400">{jobTitle}</span></p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-3 py-1.5 rounded-xl bg-green-50 text-green-700 border border-green-200 dark:bg-green-950/20 dark:text-green-400 dark:border-green-900/30 flex items-center gap-1.5 font-bold shadow-sm">
              <span className="w-2 h-2 rounded-full bg-green-500 shadow-inner" />
              {attempted} Attempted
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-yellow-50 text-yellow-750 border border-yellow-250 dark:bg-yellow-950/20 dark:text-yellow-450 dark:border-yellow-900/30 flex items-center gap-1.5 font-bold shadow-sm">
              <span className="w-2 h-2 rounded-full bg-yellow-500 shadow-inner" />
              {marked} Marked
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/30 flex items-center gap-1.5 font-bold shadow-sm">
              <span className="w-2 h-2 rounded-full bg-red-500 shadow-inner" />
              {skipped} Skipped
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-gray-50 text-gray-600 border border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700 flex items-center gap-1.5 font-bold shadow-sm">
              <span className="w-2 h-2 rounded-full bg-gray-400 dark:bg-gray-500 shadow-inner" />
              {unvisited} Unvisited
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-10 gap-6 items-start">
          {/* Main: Question Card */}
          <div className="lg:col-span-7">
            <QuizQuestionCard
              question={currentQuestion}
              currentIndex={currentIndex}
              selectedOption={selectedOption}
              setSelectedOption={setSelectedOption}
              onSaveNext={handleSaveNext}
              onMarkReview={handleMarkReview}
              onSkip={handleSkip}
            />
          </div>

          {/* Sidebar: Navigator Grid */}
          <div className="lg:col-span-3">
            <QuizNavigator
              questions={questions}
              currentIndex={currentIndex}
              questionStatuses={questionStatuses}
              onNavigate={handleNavigateToQuestion}
              onSubmitQuiz={handleSubmitQuiz}
              totalTimeLeft={totalTimeLeft}
            />
          </div>
        </div>
        
        <SubmitConfirmationModal
          isOpen={showConfirmModal}
          onClose={() => setShowConfirmModal(false)}
          onConfirm={() => {
            setShowConfirmModal(false);
            executeSubmission();
          }}
          unansweredCount={confirmModalUnansweredCount}
        />
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <QuizResults
        questions={questions}
        results={results}
        jobTitle={jobTitle}
        onRetake={handleRetakeQuiz}
      />
    );
  }

  return null;
}
