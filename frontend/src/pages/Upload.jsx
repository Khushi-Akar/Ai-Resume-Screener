import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { uploadAndScore } from '../api/client';

export default function Upload() {
  const navigate = useNavigate();

  const [resumeFile, setResumeFile] = useState(null);
  const [jobDescription, setJobDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    if (!resumeFile || !jobDescription.trim()) {
      setError('Please upload a resume and paste a job description.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await uploadAndScore(
        resumeFile,
        jobDescription
      );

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

  return (
    <div className="max-w-2xl mx-auto">
      {/* Header */}
      <div className="text-center mb-10">
        <h2 className="text-3xl font-bold text-gray-900">
          Check Your Resume Fit
        </h2>

        <p className="text-gray-500 mt-2">
          Upload your resume and paste the job description
        </p>
      </div>

      {/* Resume Upload */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Resume (PDF only)
        </label>

        <div
          className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center cursor-pointer hover:border-blue-400 transition"
          onClick={() =>
            document.getElementById('file-input').click()
          }
        >
          {resumeFile ? (
            <p className="text-blue-600 font-medium">
              {resumeFile.name}
            </p>
          ) : (
            <>
              <p className="text-gray-400 text-sm">
                Click to upload PDF
              </p>

              <p className="text-gray-300 text-xs mt-1">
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

      {/* Job Description */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Job Description
        </label>

        <textarea
          className="w-full border border-gray-200 rounded-lg p-3 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-400 resize-none"
          rows={8}
          placeholder="Paste the full job description here..."
          value={jobDescription}
          onChange={(e) =>
            setJobDescription(e.target.value)
          }
        />
      </div>

      {/* Error */}
      {error && (
        <p className="text-red-500 text-sm mb-4">
          {error}
        </p>
      )}

      {/* Submit */}
      <button
        onClick={handleSubmit}
        disabled={loading}
        className="w-full bg-blue-600 text-white py-3 rounded-xl font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
      >
        {loading
          ? 'Analyzing with AI...'
          : 'Analyze My Resume'}
      </button>

      {loading && (
        <p className="text-center text-gray-400 text-sm mt-3">
          This takes 10–15 seconds. AI is reading your resume...
        </p>
      )}
    </div>
  );
}