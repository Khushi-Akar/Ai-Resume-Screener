import React from 'react';
import ReactMarkdown from 'react-markdown';
import { HelpCircle, Clock } from 'lucide-react';

const SUBJECT_COLORS = {
  'DSA': { bg: 'bg-indigo-50 dark:bg-indigo-950/20', text: 'text-indigo-700 dark:text-indigo-300', border: 'border-indigo-200 dark:border-indigo-900/50' },
  'OOP': { bg: 'bg-teal-50 dark:bg-teal-950/20', text: 'text-teal-700 dark:text-teal-300', border: 'border-teal-200 dark:border-teal-900/50' },
  'DBMS': { bg: 'bg-amber-50 dark:bg-amber-950/20', text: 'text-amber-700 dark:text-amber-300', border: 'border-amber-200 dark:border-amber-900/50' },
  'OS': { bg: 'bg-blue-50 dark:bg-blue-950/20', text: 'text-blue-700 dark:text-blue-300', border: 'border-blue-200 dark:border-blue-900/50' },
  'CN': { bg: 'bg-emerald-50 dark:bg-emerald-950/20', text: 'text-emerald-700 dark:text-emerald-300', border: 'border-emerald-200 dark:border-emerald-900/50' },
  'Aptitude': { bg: 'bg-rose-50 dark:bg-rose-950/20', text: 'text-rose-700 dark:text-rose-300', border: 'border-rose-200 dark:border-rose-900/50' },
  'System Design': { bg: 'bg-fuchsia-50 dark:bg-fuchsia-950/20', text: 'text-fuchsia-700 dark:text-fuchsia-300', border: 'border-fuchsia-200 dark:border-fuchsia-900/50' }
};

export default function QuizQuestionCard({
  question,
  currentIndex,
  selectedOption,
  setSelectedOption,
  onSaveNext,
  onMarkReview,
  onSkip
}) {
  // Get subject coloring or default
  const subjectName = question.topic || 'General';
  const subColors = SUBJECT_COLORS[subjectName] || {
    bg: 'bg-purple-50 dark:bg-purple-950/20',
    text: 'text-purple-700 dark:text-purple-300',
    border: 'border-purple-200 dark:border-purple-900/50'
  };

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-255 dark:border-gray-700 rounded-2xl p-4 md:p-5 shadow-sm space-y-4 transition-colors duration-200">
      {/* Question Header */}
      <div className="flex items-center gap-3 pb-3 border-b border-gray-150 dark:border-gray-700">
        <h3 className="text-lg font-bold text-gray-805 dark:text-white">Question {currentIndex + 1}</h3>
        <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${
          question.difficulty === 'easy' ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-950/20 dark:text-green-400 dark:border-green-900/30' :
          question.difficulty === 'hard' ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/30' :
          'bg-amber-50 text-amber-700 border-amber-250 dark:bg-amber-955/20 dark:text-amber-450 dark:border-amber-900/30'
        }`}>
          {question.difficulty || 'medium'}
        </span>
        <span 
          className={`text-xs font-semibold px-3 py-1 rounded-full border uppercase ml-auto ${subColors.bg} ${subColors.text} ${subColors.border}`}
        >
          {subjectName}
        </span>
      </div>

      {/* Question Card */}
      <div className="space-y-3">
        <div className="text-base font-bold text-gray-900 dark:text-white leading-relaxed markdown-container">
          <ReactMarkdown>{question.question_text}</ReactMarkdown>
        </div>
      </div>

      {/* Options Selection */}
      <div className="space-y-2">
        {question.options && question.options.map((option, idx) => {
          const trimmed = option.trim();
          const letter = trimmed.startsWith('A)') || trimmed.startsWith('A.') || trimmed.startsWith('A:') ? 'A' :
                         trimmed.startsWith('B)') || trimmed.startsWith('B.') || trimmed.startsWith('B:') ? 'B' :
                         trimmed.startsWith('C)') || trimmed.startsWith('C.') || trimmed.startsWith('C:') ? 'C' :
                         trimmed.startsWith('D)') || trimmed.startsWith('D.') || trimmed.startsWith('D:') ? 'D' : 
                         option[0];

          const isSelected = selectedOption === letter;

          return (
            <button
              key={idx}
              onClick={() => setSelectedOption(letter)}
              className={`w-full text-left py-2.5 px-4 rounded-xl border transition flex items-center justify-between ${
                isSelected
                  ? 'border-purple-600 dark:border-purple-500 bg-purple-50/20 dark:bg-purple-950/15 text-purple-900 dark:text-purple-300 font-semibold'
                  : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-purple-400 dark:hover:border-purple-800 text-gray-750 dark:text-gray-205 hover:bg-gray-50/50 dark:hover:bg-gray-700/30'
              }`}
            >
              <div className="flex items-center">
                <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full border text-xs font-semibold mr-2.5 shadow-inner ${
                  isSelected
                    ? 'bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-750'
                    : 'bg-gray-50 dark:bg-gray-700 text-gray-550 dark:text-gray-350 border-gray-200 dark:border-gray-600'
                }`}>
                  {letter}
                </span>
                <span className="text-sm md:text-base leading-snug">{option}</span>
              </div>
              {isSelected && <span className="text-purple-600 dark:text-purple-400 font-bold pr-2">✓</span>}
            </button>
          );
        })}
      </div>

      {/* Bottom Actions */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 mt-4 border-t border-gray-150 dark:border-gray-700">
        <button
          onClick={onSkip}
          className="w-full sm:w-auto text-center px-5 py-2.5 rounded-xl font-semibold text-sm transition-all duration-200 shadow-sm flex items-center justify-center gap-2 bg-red-50 hover:bg-red-100 dark:bg-red-950/20 dark:hover:bg-red-900/30 text-red-650 dark:text-red-400 border border-red-200 dark:border-red-900/40"
        >
          Skip
        </button>
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
          <button
            onClick={onMarkReview}
            className="w-full sm:w-auto text-center px-5 py-2.5 rounded-xl font-semibold text-sm transition-all duration-200 shadow-sm flex items-center justify-center gap-2 bg-amber-50 hover:bg-amber-100 dark:bg-amber-955/20 dark:hover:bg-amber-900/30 text-amber-700 dark:text-amber-450 border border-amber-200 dark:border-amber-900/45"
          >
            Mark for Review
          </button>
          <button
            onClick={onSaveNext}
            disabled={!selectedOption}
            className="w-full sm:w-auto text-center px-6 py-2.5 rounded-xl font-semibold text-sm transition-all duration-200 shadow-sm flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 text-white dark:bg-purple-600 dark:hover:bg-purple-700 disabled:bg-gray-100 dark:disabled:bg-gray-800 disabled:text-gray-400 dark:disabled:text-gray-655 disabled:cursor-not-allowed"
          >
            Save & Next
          </button>
        </div>
      </div>
    </div>
  );
}
