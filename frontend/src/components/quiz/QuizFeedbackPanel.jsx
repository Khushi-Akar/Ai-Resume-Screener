import React from 'react';

export default function QuizFeedbackPanel({
  feedback,
  userAnswer,
  correctAnswer
}) {
  if (!feedback) return null;

  const isSkipped = userAnswer === "I'd like to skip this question." || 
                   userAnswer === "Skipped (Timeout)" || 
                   userAnswer === "";

  const isCorrect = feedback.is_correct;

  // Background and text colors based on correctness
  let cardClass = '';
  let titleText = '';
  
  if (isCorrect) {
    cardClass = 'border-green-200 dark:border-green-900/50 bg-green-50 dark:bg-green-950/40 text-green-900 dark:text-green-300';
    titleText = '✓ Correct Answer!';
  } else if (isSkipped) {
    cardClass = 'border-yellow-200 dark:border-yellow-900/50 bg-yellow-50 dark:bg-yellow-950/40 text-yellow-900 dark:text-yellow-300';
    titleText = '➡️ Question Skipped';
  } else {
    cardClass = 'border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-300';
    titleText = '✗ Incorrect Answer';
  }

  return (
    <div className="fixed bottom-6 left-6 right-6 max-w-3xl mx-auto z-50 animate-in slide-in-from-bottom duration-300">
      <div className={`border p-5 rounded-2xl shadow-xl space-y-2.5 backdrop-blur-sm ${cardClass}`}>
        <div className="flex items-center justify-between">
          <span className="font-bold text-base flex items-center gap-2">
            {titleText}
          </span>
          <span className="text-xs font-semibold opacity-70">Advancing in 3s...</span>
        </div>
        
        {!isCorrect && (
          <p className="text-sm font-semibold">
            Correct Option was: <span className="font-mono bg-white/70 dark:bg-gray-900/70 px-2 py-0.5 rounded border border-current">{correctAnswer}</span>
          </p>
        )}

        <p className="text-xs md:text-sm leading-relaxed opacity-90 whitespace-pre-wrap">
          <strong>Explanation:</strong> {feedback.explanation || 'No explanation provided.'}
        </p>
      </div>
    </div>
  );
}
