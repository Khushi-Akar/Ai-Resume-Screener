import React from 'react';
import { Clock, Send } from 'lucide-react';

export default function QuizNavigator({
  questions,
  currentIndex,
  questionStatuses,
  onNavigate,
  onSubmitQuiz,
  totalTimeLeft
}) {
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getStatusColorClass = (status, isCurrent) => {
    let baseClass = '';
    
    switch (status) {
      case 'attempted':
        baseClass = 'bg-green-500 hover:bg-green-600 text-white border-green-600';
        break;
      case 'marked':
        baseClass = 'bg-yellow-500 hover:bg-yellow-600 text-white border-yellow-600';
        break;
      case 'skipped':
        baseClass = 'bg-red-500 hover:bg-red-600 text-white border-red-600';
        break;
      case 'unvisited':
      default:
        baseClass = 'bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-650 text-gray-750 dark:text-gray-250 border-gray-250 dark:border-gray-600';
        break;
    }

    if (isCurrent) {
      return `${baseClass} ring-4 ring-purple-500/60 font-bold border-2`;
    }
    return `${baseClass} border`;
  };

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-3.5 shadow-sm space-y-3 transition-colors duration-200">
      {/* Timer Section */}
      <div className="flex items-center gap-3 pb-2.5 border-b border-gray-150 dark:border-gray-700">
        <div className="p-1.5 bg-purple-50 dark:bg-purple-950/20 text-purple-600 dark:text-purple-400 rounded-xl">
          <Clock className="w-5 h-5" />
        </div>
        <div>
          <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">Time Remaining</p>
          <p className={`font-mono text-xl font-bold ${
            totalTimeLeft < 5 * 60 ? 'text-red-600 dark:text-red-400 animate-pulse' : 'text-gray-805 dark:text-white'
          }`}>
            {formatTime(totalTimeLeft)}
          </p>
        </div>
      </div>

      {/* Grid Container */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Question Navigator</h4>
        <div className="grid grid-cols-5 gap-2.5">
          {questions.map((q, idx) => {
            const status = questionStatuses[q.id] || 'unvisited';
            const isCurrent = idx === currentIndex;
            return (
              <button
                key={q.id}
                onClick={() => onNavigate(idx)}
                className={`h-9 w-full rounded-xl flex items-center justify-center text-sm font-semibold transition-all shadow-sm ${getStatusColorClass(status, isCurrent)}`}
                title={`Question ${idx + 1} - ${status}`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Color Legend */}
      <div className="pt-2.5 border-t border-gray-150 dark:border-gray-700 space-y-2">
        <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">Legend</p>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded bg-gray-250 dark:bg-gray-750 border border-gray-300 dark:border-gray-650" />
            <span className="text-gray-600 dark:text-gray-300">Unvisited</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded bg-green-500 border border-green-600" />
            <span className="text-gray-600 dark:text-gray-300">Attempted</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded bg-yellow-500 border border-yellow-600" />
            <span className="text-gray-600 dark:text-gray-300">Review</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded bg-red-500 border border-red-600" />
            <span className="text-gray-600 dark:text-gray-300">Skipped</span>
          </div>
        </div>
      </div>

      {/* Finish & Submit Button */}
      <button
        onClick={onSubmitQuiz}
        className="w-full bg-purple-600 hover:bg-purple-700 text-white dark:bg-purple-600 dark:hover:bg-purple-700 py-2 rounded-xl font-bold transition duration-200 text-sm shadow-sm flex items-center justify-center gap-2"
      >
        <Send className="w-4 h-4" />
        Submit Quiz
      </button>
    </div>
  );
}
