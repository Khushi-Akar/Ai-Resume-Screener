import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { uploadAndScore } from '../api/client';
import JobTitleSelect from "../components/JobTitleSelect";


export default function Upload() {
  const navigate = useNavigate();

  const [resumeFile, setResumeFile] = useState(null);
  const [jobDescription, setJobDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [jobTitle, setJobTitle] = useState("");
  const [jobTitleError, setJobTitleError] = useState("");

  const handleSubmit = async () => {
    // Job title is mandatory, job description is optional
    if (!resumeFile || !jobTitle.trim()) {
      setError('Please upload a resume and enter a job title.');
      if (!jobTitle.trim()) {
        setJobTitleError('Please enter or select a job title');
      }
      return;
    }

    setJobTitleError('');
    setLoading(true);
    setError('');

    try {
      const result = await uploadAndScore(
        resumeFile,
        jobTitle,
        jobDescription
      );

      localStorage.setItem('latestSessionId', result.session_id);

      navigate(
        `/dashboard/${result.session_id}`,
        {
          state: result,
        }
      );
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Something went wrong. Try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDropzoneKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      document.getElementById('file-input').click();
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      {/* Header */}
      <div className="text-center mb-10">
        <h2 className="text-3xl font-bold text-gray-900 dark:text-white">
          Check Your Resume Fit
        </h2>

        <p className="text-gray-500 dark:text-gray-400 mt-2">
          Upload your resume and tell us the role you're targeting
        </p>
      </div>

      {/* Resume Upload */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 mb-4">
        <label htmlFor="file-input" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Resume (PDF only)
        </label>

        <div
          role="button"
          tabIndex={0}
          aria-label="Upload resume PDF"
          onKeyDown={handleDropzoneKeyDown}
          className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-8 text-center cursor-pointer hover:border-blue-400 dark:hover:border-blue-500 transition focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800"
          onClick={() =>
            document.getElementById('file-input').click()
          }
        >
          {resumeFile ? (
            <p className="text-blue-600 dark:text-blue-400 font-medium">
              {resumeFile.name}
            </p>
          ) : (
            <>
              <p className="text-gray-400 dark:text-gray-500 text-sm">
                Click to upload PDF
              </p>

              <p className="text-gray-300 dark:text-gray-600 text-xs mt-1">
                Max 10MB
              </p>
            </>
          )}
        </div>

        <input
          id="file-input"
          type="file"
          accept=".pdf"
          className="hidden"
          onChange={(e) =>
            setResumeFile(e.target.files[0])
          }
        />
      </div>

      {/* Job Title (mandatory) */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 mb-4">
        <JobTitleSelect
          value={jobTitle}
          onChange={(v) => {
            setJobTitle(v);
            if (v.trim()) setJobTitleError('');
          }}
          error={jobTitleError}
        />
      </div>

      {/* Job Description (optional) */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 mb-4">
        <label htmlFor="jd-textarea" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Job Description <span className="text-gray-400 dark:text-gray-500 font-normal">(optional)</span>
        </label>

        <textarea
          id="jd-textarea"
          className="w-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 rounded-lg p-3 text-sm text-gray-700 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-400 dark:focus:ring-blue-500 resize-none focus:ring-offset-2 dark:focus:ring-offset-gray-800"
          rows={8}
          placeholder="Paste the full job description here... (optional — leave blank to get a general assessment for the job title above)"
          value={jobDescription}
          onChange={(e) =>
            setJobDescription(e.target.value)
          }
        />
      </div>

      {/* Error */}
      <div role="status" aria-live="polite">
        {error && (
          <p className="text-red-500 dark:text-red-400 text-sm mb-4">
            {error}
          </p>
        )}
      </div>

      {/* Submit */}
      <button
        onClick={handleSubmit}
        disabled={loading}
        className="w-full bg-blue-600 dark:bg-blue-500 text-white py-3 rounded-xl font-medium hover:bg-blue-700 dark:hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800"
      >
        {loading
          ? 'Analyzing with AI...'
          : 'Analyze My Resume'}
      </button>

      <div role="status" aria-live="polite">
        {loading && (
          <p className="text-center text-gray-400 dark:text-gray-500 text-sm mt-3">
            This takes 10–15 seconds. AI is reading your resume...
          </p>
        )}
      </div>
    </div>
  );
}
