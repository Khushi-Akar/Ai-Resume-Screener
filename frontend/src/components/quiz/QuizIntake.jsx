import { useState, useRef, useEffect } from 'react';
import { ChevronDown, BookOpen } from 'lucide-react';
import JobTitleSelect from '../JobTitleSelect';
import { getSuggestedSubjects } from '../../api/client';

const DEFAULT_SUBJECTS = ['DSA', 'OOP', 'DBMS', 'OS', 'CN', 'Aptitude', 'System Design'];

export default function QuizIntake({
  jobTitle,
  setJobTitle,
  selectedSubjects,
  setSelectedSubjects,
  onSubmit,
  errorMsg
}) {
  const [prevJobTitle, setPrevJobTitle] = useState(jobTitle);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [subjects, setSubjects] = useState(DEFAULT_SUBJECTS);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef(null);

  if (jobTitle !== prevJobTitle) {
    setPrevJobTitle(jobTitle);
    if (!jobTitle || !jobTitle.trim()) {
      setSubjects(DEFAULT_SUBJECTS);
    }
  }

  // Debounced fetch of suggested subjects when job title changes
  useEffect(() => {
    if (!jobTitle || !jobTitle.trim()) {
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      try {
        setLoadingSubjects(true);
        const res = await getSuggestedSubjects(jobTitle);
        if (res && res.length > 0) {
          setSubjects(res);
        }
      } catch (err) {
        console.error("Failed to fetch suggested subjects:", err);
      } finally {
        setLoadingSubjects(false);
      }
    }, 600);

    return () => clearTimeout(delayDebounceFn);
  }, [jobTitle]);

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleToggleSubject = (subject) => {
    if (selectedSubjects.includes(subject)) {
      setSelectedSubjects(selectedSubjects.filter(sub => sub !== subject));
    } else {
      setSelectedSubjects([...selectedSubjects, subject]);
    }
  };

  const handleAddCustomSubjectInline = () => {
    const cleaned = searchQuery.trim();
    if (!cleaned) return;

    if (!subjects.includes(cleaned)) {
      setSubjects((prev) => [...prev, cleaned]);
    }
    if (!selectedSubjects.includes(cleaned)) {
      setSelectedSubjects((prev) => [...prev, cleaned]);
    }
    setSearchQuery('');
  };

  const filteredSubjects = subjects.filter((sub) =>
    sub.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const exactMatchExists = subjects.some(
    (sub) => sub.toLowerCase() === searchQuery.trim().toLowerCase()
  );

  const isFormValid = jobTitle && selectedSubjects.length > 0;

  return (
    <div className="max-w-2xl mx-auto bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-6 md:p-8 space-y-8 shadow-md mt-8 transition-colors duration-200">
      {/* Header Treatment */}
      <div className="flex flex-col items-center text-center pb-6 border-b border-gray-100 dark:border-gray-700/60">
        <div className="w-14 h-14 bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 rounded-2xl flex items-center justify-center text-2xl shadow-sm mb-4">
          🎯
        </div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Subject-Based Quiz Challenge</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mt-1.5 leading-relaxed">
          Test your engineering fundamentals. Select your target job title and choose the subject domains you'd like to be assessed on.
        </p>
      </div>

      {errorMsg && (
        <div className="text-red-600 dark:text-red-400 text-sm text-center bg-red-50 dark:bg-red-950/20 p-3.5 rounded-xl border border-red-200 dark:border-red-900/40">
          {errorMsg}
        </div>
      )}

      <div className="space-y-6">
        {/* Job Title Select with Conversational Label */}
        <div>
          <JobTitleSelect
            value={jobTitle}
            onChange={setJobTitle}
            required={true}
            label="What job are you preparing for?"
          />
        </div>

        {/* Subjects Multi-Select Combobox */}
        <div className="relative" ref={containerRef}>
          <label className="block font-semibold text-gray-900 dark:text-white mb-2">
            Select Subjects {loadingSubjects && <span className="text-xs font-normal text-purple-600 dark:text-purple-400 ml-2 animate-pulse">(loading suggestions...)</span>} <span className="text-red-500">*</span>
          </label>
          
          <div className="relative">
            <div className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-405">
              <BookOpen className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            </div>
            <input
              type="text"
              placeholder={selectedSubjects.length > 0 
                ? `${selectedSubjects.length} Subject(s) Selected - type to filter/add...` 
                : "Search or add subjects..."}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setDropdownOpen(true);
              }}
              onFocus={() => setDropdownOpen(true)}
              className="w-full rounded-xl border border-gray-205 dark:border-gray-700 pl-11 pr-10 py-3 text-gray-750 dark:text-gray-200 bg-white dark:bg-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-500 font-medium shadow-sm transition-all"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (searchQuery.trim() !== '' && !exactMatchExists) {
                    handleAddCustomSubjectInline();
                  }
                } else if (e.key === 'Escape') {
                  setDropdownOpen(false);
                }
              }}
            />
            <button
              type="button"
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-650 transition focus:outline-none"
            >
              <ChevronDown className={`w-5 h-5 transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {dropdownOpen && (
            <div className="absolute z-30 mt-1.5 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-xl p-2.5 space-y-1 max-h-60 overflow-y-auto animate-in fade-in duration-150">
              {filteredSubjects.map((sub) => {
                const isSelected = selectedSubjects.includes(sub);
                return (
                  <label
                    key={sub}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg cursor-pointer transition-colors select-none ${
                      isSelected
                        ? 'bg-purple-50 dark:bg-purple-950/20 text-purple-900 dark:text-purple-300 font-semibold'
                        : 'hover:bg-gray-50 dark:hover:bg-gray-700/50 text-gray-750 dark:text-gray-200'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleToggleSubject(sub)}
                      className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 border-gray-300 dark:border-gray-650 bg-transparent transition"
                    />
                    <span className="text-sm">{sub}</span>
                  </label>
                );
              })}

              {searchQuery.trim() !== '' && !exactMatchExists && (
                <button
                  type="button"
                  onClick={handleAddCustomSubjectInline}
                  className="w-full text-left flex items-center gap-2 px-3 py-2.5 rounded-lg text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/20 font-semibold text-sm transition border-t border-gray-100 dark:border-gray-700/60 mt-1"
                >
                  ➕ Add "{searchQuery.trim()}" as custom subject
                </button>
              )}

              {filteredSubjects.length === 0 && searchQuery.trim() === '' && (
                <div className="text-xs text-gray-400 text-center py-4 select-none">
                  No subjects suggested. Type to add a custom subject.
                </div>
              )}
            </div>
          )}

          {/* Selected Subject Chips */}
          {selectedSubjects.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-3.5">
              {selectedSubjects.map((sub) => (
                <span
                  key={sub}
                  className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 border border-purple-200/50 dark:border-purple-900/35"
                >
                  {sub}
                  <button
                    type="button"
                    onClick={() => handleToggleSubject(sub)}
                    className="hover:text-purple-800 dark:hover:text-purple-100 font-bold ml-0.5 text-sm transition animate-in zoom-in-50"
                    aria-label={`Remove ${sub}`}
                  >
                    &times;
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Visual separator for Info panel */}
        <div className="pt-2 border-t border-gray-100 dark:border-gray-700/40">
          {/* Info panel */}
          <div className="bg-gray-50 dark:bg-gray-800/40 rounded-xl p-5 border border-gray-100 dark:border-gray-800 space-y-2.5 text-xs text-gray-650 dark:text-gray-350 shadow-inner">
            <p className="font-bold text-gray-805 dark:text-gray-200">Assessment Rules & Scaling:</p>
            <ul className="list-disc pl-5 space-y-1.5 leading-relaxed">
              <li>Quizzes are generated as <strong>100% Multiple Choice Questions (MCQ)</strong>.</li>
              <li>Questions scale with subject count: <strong>15 questions</strong> for 1 subject, plus <strong>5 additional questions</strong> per extra subject (up to 45 questions).</li>
              <li>Each question has a <strong>60-second limit</strong>.</li>
              <li>You receive a generous overall quiz time of <strong>2 minutes per question</strong>.</li>
            </ul>
          </div>
        </div>

        {/* Submit action - Corrected background & text colors for visible light/dark styling */}
        <button
          onClick={onSubmit}
          disabled={!isFormValid}
          className="w-full bg-purple-600 hover:bg-purple-700 text-white dark:bg-purple-600 dark:hover:bg-purple-700 py-3.5 rounded-xl font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition duration-200 text-base shadow-sm"
        >
          Start Custom Quiz
        </button>
      </div>
    </div>
  );
}
