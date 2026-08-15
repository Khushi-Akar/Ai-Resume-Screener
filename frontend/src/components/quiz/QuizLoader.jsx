import React from 'react';
import { HelpCircle } from 'lucide-react';

export default function QuizLoader({ loaderStepIdx }) {
  const loaderSteps = [
    'Benchmarking job title context...',
    'Distributing questions across selected subjects...',
    'Structuring MCQ options and correct keys...',
    'Validating question quality and time limits...',
    'Finalizing personalized quiz session...'
  ];

  const currentStepMessage = loaderSteps[loaderStepIdx] || 'Preparing your quiz...';
  const progressPercent = Math.min((loaderStepIdx + 1) * 20, 100);

  return (
    <div className="flex items-center justify-center min-h-[55vh] w-full mt-8">
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-10 max-w-md w-full text-center shadow-md transition-all duration-200">
        <div className="mb-6 relative flex items-center justify-center w-20 h-20 mx-auto">
          {/* Pulsing outer ring */}
          <div className="absolute inset-0 rounded-full bg-purple-100 dark:bg-purple-900/30 animate-ping" />
          
          {/* Core loader container */}
          <div className="relative z-10 bg-purple-50 dark:bg-purple-950/40 p-4.5 rounded-2xl border border-purple-100/50 dark:border-purple-900/30 text-purple-600 dark:text-purple-400">
            <HelpCircle className="w-10 h-10 animate-pulse" />
          </div>
        </div>

        <h3 className="text-lg font-bold text-gray-900 dark:text-white">Generating Your Challenge</h3>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 mb-6">
          AI is crafting high-quality MCQ questions for you. This will take about 20-30 seconds.
        </p>

        {/* Perceived Progress Bar */}
        <div className="w-full bg-gray-100 dark:bg-gray-700 h-2 rounded-full overflow-hidden mb-5 relative">
          <div 
            className="bg-purple-600 dark:bg-purple-500 h-2 rounded-full transition-all duration-1000 ease-out" 
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Cycling Status Messages */}
        <div className="text-xs font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400 min-h-[1.5rem] animate-pulse">
          {currentStepMessage}
        </div>
      </div>
    </div>
  );
}
