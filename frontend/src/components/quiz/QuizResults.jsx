import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { HelpCircle, ChevronDown, ChevronUp, Clock, RotateCcw } from 'lucide-react';

const getGrade = (correct, total) => {
  const ratio = total > 0 ? correct / total : 0;
  if (ratio >= 0.9) { // A (Green/Emerald)
    return {
      grade: 'A',
      color: '#10B981', // emerald-500
      textColor: 'text-green-600 dark:text-green-400',
      bg: 'bg-green-50 dark:bg-green-950/20',
      border: 'border-green-200 dark:border-green-900/30'
    };
  }
  if (ratio >= 0.8) { // B (Blue)
    return {
      grade: 'B',
      color: '#3B82F6', // blue-500
      textColor: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-50 dark:bg-blue-950/20',
      border: 'border-blue-200 dark:border-blue-900/30'
    };
  }
  if (ratio >= 0.7) { // C (Amber/Orange)
    return {
      grade: 'C',
      color: '#F59E0B', // amber-500
      textColor: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-50 dark:bg-amber-950/20',
      border: 'border-amber-200 dark:border-amber-900/30'
    };
  }
  if (ratio >= 0.6) { // D (Red/Rose)
    return {
      grade: 'D',
      color: '#EF4444', // red-500
      textColor: 'text-red-600 dark:text-red-400',
      bg: 'bg-red-50 dark:bg-red-950/20',
      border: 'border-red-200 dark:border-red-900/30'
    };
  }
  // F (Red/Rose)
  return {
    grade: 'F',
    color: '#EF4444', // red-500
    textColor: 'text-red-600 dark:text-red-400',
    bg: 'bg-red-50 dark:bg-red-950/20',
    border: 'border-red-200 dark:border-red-900/30'
  };
};

const SUBJECT_COLORS = {
  'DSA': { bg: 'bg-indigo-50 dark:bg-indigo-950/20', text: 'text-indigo-700 dark:text-indigo-300', border: 'border-indigo-200 dark:border-indigo-900/50' },
  'OOP': { bg: 'bg-teal-50 dark:bg-teal-950/20', text: 'text-teal-700 dark:text-teal-300', border: 'border-teal-200 dark:border-teal-900/50' },
  'DBMS': { bg: 'bg-amber-50 dark:bg-amber-950/20', text: 'text-amber-700 dark:text-amber-300', border: 'border-amber-250 dark:border-amber-900/50' },
  'OS': { bg: 'bg-blue-50 dark:bg-blue-950/20', text: 'text-blue-700 dark:text-blue-300', border: 'border-blue-200 dark:border-blue-900/50' },
  'CN': { bg: 'bg-emerald-50 dark:bg-emerald-950/20', text: 'text-emerald-700 dark:text-emerald-300', border: 'border-emerald-200 dark:border-emerald-900/50' },
  'Aptitude': { bg: 'bg-rose-50 dark:bg-rose-950/20', text: 'text-rose-700 dark:text-rose-300', border: 'border-rose-200 dark:border-rose-900/50' },
  'System Design': { bg: 'bg-fuchsia-50 dark:bg-fuchsia-950/20', text: 'text-fuchsia-700 dark:text-fuchsia-300', border: 'border-fuchsia-200 dark:border-fuchsia-900/50' }
};

export default function QuizResults({
  questions,
  results,
  jobTitle,
  onRetake
}) {
  const [expandedQuestions, setExpandedQuestions] = useState({});
  const [revealedAnswers, setRevealedAnswers] = useState({});

  const toggleRevealAnswer = (idx) => {
    setRevealedAnswers(prev => ({ ...prev, [idx]: !prev[idx] }));
  };

  const totalQuestions = questions.length;
  const attemptsList = questions.map(q => {
    const res = results[q.id] || {};
    return {
      id: q.id,
      question_text: q.question_text,
      topic: q.topic || 'General',
      category: q.category,
      difficulty: q.difficulty,
      user_answer: res.user_answer || '',
      correct_answer: res.correct_answer || q.correct_answer || '',
      is_correct: res.is_correct || false,
      explanation: res.explanation || '',
      time_taken_seconds: res.time_taken_seconds || 0
    };
  });

  const correctCount = attemptsList.filter(a => a.is_correct).length;
  const accuracy = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const gr = getGrade(correctCount, totalQuestions);

  // Time metrics
  const timeTakenList = attemptsList.map(a => a.time_taken_seconds).filter(t => t > 0);
  const fastest = timeTakenList.length > 0 ? Math.min(...timeTakenList) : 0;
  const slowest = timeTakenList.length > 0 ? Math.max(...timeTakenList) : 0;
  const avgTime = timeTakenList.length > 0 ? Math.round(timeTakenList.reduce((a, b) => a + b, 0) / timeTakenList.length) : 0;

  // Subjects performance breakdown (derived dynamically from the attempts list)
  const subjectBreakdown = {};
  attemptsList.forEach(a => {
    const sub = a.topic;
    if (!subjectBreakdown[sub]) {
      subjectBreakdown[sub] = { correct: 0, total: 0 };
    }
    subjectBreakdown[sub].total += 1;
    if (a.is_correct) {
      subjectBreakdown[sub].correct += 1;
    }
  });

  const toggleRow = (idx) => {
    setExpandedQuestions(prev => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20 mt-4 transition-colors duration-200">
      {/* Results Header Card */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-8 shadow-sm flex flex-col md:flex-row items-center gap-8 justify-between transition-colors">
        <div className="flex items-center gap-5">
          <div className="relative flex-shrink-0 flex flex-col items-center">
            <div className="relative w-24 h-24 flex items-center justify-center">
              {/* SVG Progress Ring */}
              <svg className="absolute inset-0 w-full h-full transform -rotate-90" viewBox="0 0 96 96" fill="none">
                {/* Background Ring Track */}
                <circle
                  cx="48"
                  cy="48"
                  r="42"
                  className="text-gray-200 dark:text-gray-700"
                  strokeWidth="6"
                  stroke="currentColor"
                  fill="none"
                />
                {/* Foreground Accuracy Progress */}
                <circle
                  cx="48"
                  cy="48"
                  r="42"
                  stroke={gr.color}
                  strokeWidth="6"
                  fill="none"
                  strokeDasharray={2 * Math.PI * 42}
                  strokeDashoffset={2 * Math.PI * 42 - (accuracy / 100) * (2 * Math.PI * 42)}
                  strokeLinecap="round"
                  className="transition-all duration-500 ease-out"
                />
              </svg>
              {/* Inner Grade Letter */}
              <div className={`w-18 h-18 rounded-full flex flex-col items-center justify-center font-extrabold text-3xl shadow-inner ${gr.textColor} ${gr.bg} ${gr.border} border`}>
                {gr.grade}
              </div>
            </div>
            {/* Caption Label */}
            <span className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mt-1.5">
              Grade
            </span>
          </div>
          <div>
            <p className="text-xs font-semibold text-purple-600 dark:text-purple-400 uppercase tracking-widest">Challenge Completed</p>
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">Quiz Report Card</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Personalized assessment for: <strong className="text-gray-750 dark:text-gray-200">{jobTitle || 'General Role'}</strong>
            </p>
          </div>
        </div>
        <div className="flex gap-4 w-full md:w-auto">
          <div className="bg-gray-50 dark:bg-gray-750 border border-gray-150 dark:border-gray-700 px-6 py-4 rounded-xl text-center flex-1 md:min-w-[120px] transition-colors">
            <p className="text-gray-400 dark:text-gray-500 text-[10px] font-semibold uppercase tracking-wider">Score</p>
            <p className="text-2xl font-bold text-gray-800 dark:text-gray-200 mt-1">{correctCount} / {totalQuestions}</p>
          </div>
          <div className="bg-gray-50 dark:bg-gray-750 border border-gray-150 dark:border-gray-700 px-6 py-4 rounded-xl text-center flex-1 md:min-w-[120px] transition-colors">
            <p className="text-gray-400 dark:text-gray-500 text-[10px] font-semibold uppercase tracking-wider">Accuracy</p>
            <p className="text-2xl font-bold text-gray-800 dark:text-gray-200 mt-1">{accuracy}%</p>
          </div>
        </div>
      </div>

      {/* Breakdown & Speed grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Subject-based performance breakdown */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-6 shadow-sm space-y-5 transition-colors">
          <h3 className="font-bold text-gray-900 dark:text-white border-b border-gray-100 dark:border-gray-700 pb-3">Topic Performance</h3>
          <div className="space-y-4">
            {Object.keys(subjectBreakdown).map(sub => {
              const stats = subjectBreakdown[sub];
              const pct = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0;
              return { sub, ...stats, pct };
            }).sort((a, b) => a.pct - b.pct).map(({ sub, correct, total, pct }) => {
              const isStrong = pct >= 70;
              const indicator = isStrong ? 'Strong' : 'Weak';
              return (
                <div key={sub} className="space-y-2">
                  <div className="flex justify-between text-xs font-medium text-gray-700 dark:text-gray-300">
                    <span className="font-semibold flex items-center gap-1.5">
                      <span className={`inline-block w-2 h-2 rounded-full ${isStrong ? 'bg-green-500' : 'bg-red-500'}`} />
                      {indicator}: {sub} ({correct}/{total})
                    </span>
                    <span className="font-bold text-gray-900 dark:text-white">
                      {pct}%
                    </span>
                  </div>
                  <div className="w-full bg-gray-100 dark:bg-gray-700 h-2 rounded-full overflow-hidden">
                    <div className={`h-full transition-all ${isStrong ? 'bg-green-500' : 'bg-red-500'}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Speed analysis */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-6 shadow-sm space-y-5 transition-colors">
          <h3 className="font-bold text-gray-900 dark:text-white border-b border-gray-100 dark:border-gray-700 pb-3">Time Analysis</h3>
          <div className="grid grid-cols-3 gap-4">
            <div className="text-center p-3 bg-gray-50 dark:bg-gray-750 border border-gray-100 dark:border-gray-700 rounded-xl transition-colors">
              <p className="text-[10px] text-gray-400 dark:text-gray-500 font-semibold uppercase tracking-wider">Fastest</p>
              <p className="text-xl font-bold text-gray-800 dark:text-gray-200 mt-1">{fastest}s</p>
            </div>
            <div className="text-center p-3 bg-gray-50 dark:bg-gray-750 border border-gray-100 dark:border-gray-700 rounded-xl transition-colors">
              <p className="text-[10px] text-gray-400 dark:text-gray-500 font-semibold uppercase tracking-wider">Slowest</p>
              <p className="text-xl font-bold text-gray-800 dark:text-gray-200 mt-1">{slowest}s</p>
            </div>
            <div className="text-center p-3 bg-gray-50 dark:bg-gray-750 border border-gray-100 dark:border-gray-700 rounded-xl transition-colors">
              <p className="text-[10px] text-gray-400 dark:text-gray-500 font-semibold uppercase tracking-wider">Average</p>
              <p className="text-xl font-bold text-gray-800 dark:text-gray-200 mt-1">{avgTime}s</p>
            </div>
          </div>
          <p className="text-xs text-gray-400 dark:text-gray-500 italic text-center leading-relaxed">
            Time analysis is calculated across all answered multiple-choice questions.
          </p>
        </div>
      </div>

      {/* Attempt details card list */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-6 shadow-sm space-y-5 transition-colors">
        <div>
          <h3 className="font-bold text-gray-900 dark:text-white">Attempt Details</h3>
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
            Click on any question card to expand full details, correctness evaluation, and detailed explanations.
          </p>
        </div>

        <div className="space-y-4">
          {attemptsList.map((resItem, idx) => {
            const isSkipped = resItem.user_answer === "I'd like to skip this question." || 
                              resItem.user_answer === "Skipped (Timeout)" || 
                              resItem.user_answer === "";
            const isExpanded = !!expandedQuestions[idx];
            const subColors = SUBJECT_COLORS[resItem.topic] || {
              bg: 'bg-purple-50 dark:bg-purple-950/20',
              text: 'text-purple-700 dark:text-purple-300',
              border: 'border-purple-200 dark:border-purple-900/50'
            };
            
            return (
              <div 
                key={idx}
                className={`border rounded-xl transition-all duration-200 overflow-hidden ${
                  isExpanded 
                    ? 'border-purple-300 dark:border-purple-900/80 bg-gray-50/30 dark:bg-gray-800/40 shadow-sm' 
                    : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/80 hover:border-gray-300 dark:hover:border-gray-650'
                }`}
              >
                {/* Header: Clickable to Toggle */}
                <div 
                  onClick={() => toggleRow(idx)}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer select-none"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    {/* Question Number */}
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-gray-100 dark:bg-gray-700 text-xs font-extrabold text-gray-800 dark:text-gray-205 shadow-inner">
                      #{idx + 1}
                    </span>
                    
                    {/* Subject Tag */}
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${subColors.bg} ${subColors.text} ${subColors.border}`}>
                      {resItem.topic}
                    </span>
                    
                    {/* Difficulty Tag */}
                    <span className={`text-[9px] font-extrabold uppercase tracking-widest px-2 py-0.5 rounded-full border ${
                      resItem.difficulty === 'easy' ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-950/10 dark:text-green-400 dark:border-green-900/20' :
                      resItem.difficulty === 'hard' ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/10 dark:text-red-400 dark:border-red-900/20' :
                      'bg-amber-50 text-amber-700 border-amber-250 dark:bg-amber-955/10 dark:text-amber-450 dark:border-amber-900/20'
                    }`}>
                      {resItem.difficulty || 'medium'}
                    </span>

                    {/* Result Badge */}
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      resItem.is_correct 
                        ? 'bg-green-50 dark:bg-green-950/20 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-900/30' 
                        : isSkipped
                        ? 'bg-yellow-50 dark:bg-yellow-950/20 text-yellow-600 dark:text-yellow-450 border border-yellow-250 dark:border-yellow-900/30'
                        : 'bg-red-50 dark:bg-red-950/20 text-red-655 dark:text-red-400 border border-red-200 dark:border-red-900/30'
                    }`}>
                      {resItem.is_correct ? 'Correct' : isSkipped ? 'Skipped' : 'Incorrect'}
                    </span>
                  </div>

                  {/* Time & Expand Indicator */}
                  <div className="flex items-center gap-3 self-end sm:self-auto text-xs font-semibold text-gray-500 dark:text-gray-400">
                    <span className="flex items-center gap-1 bg-gray-50 dark:bg-gray-900 px-2 py-1 rounded-lg border border-gray-150 dark:border-gray-750 text-[10px] font-bold text-gray-500 dark:text-gray-400">
                      <Clock className="w-3 h-3" />
                      {resItem.time_taken_seconds}s
                    </span>
                    
                    {isExpanded ? (
                      <span className="flex items-center gap-1 text-[10px] uppercase font-bold text-purple-650 dark:text-purple-400">
                        Close <ChevronUp className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[10px] uppercase font-bold text-gray-400 dark:text-gray-500">
                        View <ChevronDown className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                </div>

                {/* Full Question Text (always visible in card body) */}
                <div className="px-4 pb-4 border-t border-gray-100 dark:border-gray-700/60 pt-3">
                  <div className="text-sm font-bold text-gray-800 dark:text-gray-205 leading-relaxed markdown-container">
                    <ReactMarkdown>{resItem.question_text}</ReactMarkdown>
                  </div>
                </div>

                {/* Expandable Section: User selected answer, correct answer, explanation */}
                {isExpanded && (
                  <div className="px-4 pb-5 pt-1 space-y-4 border-t border-gray-100 dark:border-gray-700/50 bg-gray-50/50 dark:bg-gray-800/30 text-sm">
                    {/* Your Answer */}
                    <div className="space-y-1">
                      <h4 className="font-bold text-xs uppercase tracking-wider text-gray-450 dark:text-gray-500">Your Answer</h4>
                      <div className="p-3 bg-white dark:bg-gray-900 border dark:border-gray-750 rounded-xl font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                        {isSkipped ? <span className="italic text-gray-450">Skipped / Unanswered</span> : resItem.user_answer}
                      </div>
                    </div>

                    {revealedAnswers[idx] ? (
                      <div className="space-y-4">
                        {/* Correct Answer */}
                        <div className="space-y-1">
                          <h4 className="font-bold text-xs uppercase tracking-wider text-gray-450 dark:text-gray-500">Correct Answer</h4>
                          <div className="p-3 bg-white dark:bg-gray-900 border dark:border-gray-750 rounded-xl font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                            {resItem.correct_answer}
                          </div>
                        </div>

                        {/* Explanation */}
                        <div>
                          <h4 className="font-bold text-xs uppercase tracking-wider text-gray-450 dark:text-gray-500 mb-1">AI Explanation</h4>
                          <p className="leading-relaxed bg-purple-50/20 dark:bg-purple-900/10 p-3.5 rounded-xl border border-purple-100 dark:border-purple-900/30 whitespace-pre-wrap">
                            {resItem.explanation || 'No explanation available.'}
                          </p>
                        </div>

                        <button
                          onClick={(e) => { e.stopPropagation(); toggleRevealAnswer(idx); }}
                          className="bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-650 text-gray-700 dark:text-gray-250 px-4 py-2 rounded-xl text-xs font-semibold transition"
                        >
                          Hide Answer
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={(e) => { e.stopPropagation(); toggleRevealAnswer(idx); }}
                        className="bg-purple-600 hover:bg-purple-700 text-white dark:bg-purple-600 dark:hover:bg-purple-700 px-4 py-2.5 rounded-xl text-xs font-semibold transition shadow-sm"
                      >
                        Show Answer & Explanation
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Done Actions */}
      <div className="flex gap-4">
        <button
          onClick={onRetake}
          className="flex-1 bg-purple-600 hover:bg-purple-700 text-white dark:bg-purple-600 dark:hover:bg-purple-700 py-3 rounded-xl font-semibold transition shadow-sm flex items-center justify-center gap-2"
        >
          <RotateCcw className="w-4 h-4" />
          Retake Quiz
        </button>
      </div>
    </div>
  );
}
