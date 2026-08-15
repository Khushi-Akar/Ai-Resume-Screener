import React, { useEffect } from 'react';
import { X, AlertTriangle } from 'lucide-react';

export default function SubmitConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  unansweredCount
}) {
  // Listen for Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 transition-all duration-200"
      onClick={onClose}
    >
      <div 
        className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 max-w-md w-full p-6 space-y-5 shadow-xl animate-in fade-in zoom-in-95 duration-150 relative text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button X */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors p-1 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Warning Icon & Heading */}
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-50 dark:bg-amber-955/20 text-amber-600 dark:text-amber-450 rounded-xl">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Submit Confirmation</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Please review your progress before finishing.</p>
          </div>
        </div>

        {/* Modal Content */}
        <p className="text-sm text-gray-650 dark:text-gray-300 leading-relaxed">
          You have <strong className="text-amber-600 dark:text-amber-450 font-bold">{unansweredCount}</strong> unanswered or skipped question(s). Are you sure you want to submit?
        </p>

        {/* Modal Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-3 border-t border-gray-150 dark:border-gray-700">
          <button
            onClick={onClose}
            className="w-full sm:w-auto text-center px-5 py-2.5 rounded-xl font-semibold text-sm transition bg-white dark:bg-gray-750 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="w-full sm:w-auto text-center px-6 py-2.5 rounded-xl font-semibold text-sm transition bg-purple-600 hover:bg-purple-700 text-white dark:bg-purple-600 dark:hover:bg-purple-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            Submit Anyway
          </button>
        </div>
      </div>
    </div>
  );
}
