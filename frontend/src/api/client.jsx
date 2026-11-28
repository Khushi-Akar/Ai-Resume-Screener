import axios from 'axios';

// Base URL of your FastAPI backend
const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

const client = axios.create({
  baseURL: API_BASE,
});

client.interceptors.request.use((config) => {
  const token = localStorage.getItem('authToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});
let navigateCallback = null;
let saveDraftCallback = null;

export const setClientRedirectHandler = (navigate, saveDraft) => {
  navigateCallback = navigate;
  saveDraftCallback = saveDraft;
};

client.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';

    if (status === 401 && !url.includes('/api/auth/login') && !url.includes('/api/auth/register')) {
      localStorage.removeItem('authToken');
      if (saveDraftCallback) {
        saveDraftCallback(window.location.pathname);
      }
      if (navigateCallback) {
        navigateCallback('/login');
      } else {
        window.location.href = '/login';
      }
    }

    return Promise.reject(error);
  }
);
// ====================
// Auth API
// ====================

export const loginUser = async (email, password) => {
  const params = new URLSearchParams();
  params.append('username', email);
  params.append('password', password);

  const response = await client.post('/api/auth/login', params);
  return response.data;
};

export const registerUser = async (email, password) => {
  const response = await client.post('/api/auth/register', {
    email,
    password,
  });
  return response.data;
};

// ====================
// Resume API
// ====================

// jobTitle is required; jobDescription is optional (pass '' or undefined if not provided)
export const uploadAndScore = async (resumeFile, jobTitle, jobDescription = '', generateQuestions = true) => {
  const formData = new FormData();

  formData.append('resume', resumeFile);
  formData.append('job_title', jobTitle);
  formData.append('job_description', jobDescription || '');

  const response = await client.post(
    `/api/resume/upload-and-score?generate_questions=${generateQuestions}`,
    formData,
    {
      timeout: 120000,
    }
  );

  return response.data;
};

export const uploadAndAtsCheck = async (resumeFile, sessionId = 0) => {
  const formData = new FormData();

  formData.append('resume', resumeFile);

  const response = await client.post(
    `/api/resume/session/${sessionId}/ats-check`,
    formData
  );

  return response.data;
};

export const runContentAnalysis = async (sessionId) => {
  const response = await client.post(
    `/api/resume/session/${sessionId}/content-analysis`
  );
  return response.data;
};

export const uploadForTailoring = async (resumeFile) => {
  const formData = new FormData();
  formData.append('resume', resumeFile);

  const response = await client.post(
    '/api/resume/session/0/ats-check',
    formData
  );

  return response.data;
};

export const getSession = async (sessionId) => {
  const response = await client.get(
    `/api/resume/session/${sessionId}`
  );

  return response.data;
};

export const getSessionHistory = async () => {
  const response = await client.get('/api/resume/sessions');
  return response.data;
};

// ====================
// Interview API
// ====================

export const prepareInterview = async (sessionId) => {
  const response = await client.post(
    `/api/interview/prepare/${sessionId}`
  );

  return response.data;
};

export const getQuestions = async (sessionId) => {
  const response = await client.get(
    `/api/interview/questions/${sessionId}`
  );

  return response.data;
};

export const submitAnswer = async (questionId, transcript) => {
  const response = await client.post('/api/interview/submit-answer', {
    question_id: questionId,
    answer_transcript: transcript
  });
  return response.data;
};

export const getSessionSummary = async (sessionId) => {
  const response = await client.get(
    `/api/interview/session-summary/${sessionId}`
  );

  return response.data;
};

// ====================
// Quiz API
// ====================

export const generateQuizQuestions = async (category, difficulty, count = 5) => {
  const response = await client.get('/api/quiz/generate', {
    params: { category, difficulty, count },
    timeout: 60000,
  });
  return response.data;
};

export const submitQuizAnswer = async (questionId, answer, timeTakenSeconds, language = null) => {
  const payload = {
    question_id: questionId,
    answer,
    time_taken: timeTakenSeconds
  };
  if (language) {
    payload.language = language;
  }
  const response = await client.post('/api/quiz/submit', payload);
  return response.data;
};

export const getLeaderboard = async () => {
  const response = await client.get('/api/quiz/leaderboard');
  return response.data;
};

export const getMyStats = async () => {
  const response = await client.get('/api/quiz/my-stats');
  return response.data;
};

export const getSuggestedSubjects = async (jobTitle) => {
  const response = await client.get('/api/quiz/suggested-subjects', {
    params: { job_title: jobTitle }
  });
  return response.data;
};


export const getResumeHistory = async (userId) => {
  const response = await client.get(`/api/resume/history/${userId}`);
  return response.data;
};

export const getResumeDiff = async (sessionIdA, sessionIdB) => {
  const response = await client.get(`/api/resume/diff/${sessionIdA}/${sessionIdB}`);
  return response.data;
};

export const getJobRecommendations = async (sessionId) => {
  const response = await client.get(`/api/jobs/recommendations/${sessionId}`);
  return response.data;
};

export const addJobPosting = async (title, company, description, location = "Remote", salaryRange = "Not Specified", sourceUrl = "") => {
  const response = await client.post('/api/jobs/add', {
    title,
    company,
    description,
    location,
    salary_range: salaryRange,
    source_url: sourceUrl,
  });
  return response.data;
};

export const getAdminAnalytics = async () => {
  const response = await client.get('/api/admin/analytics');
  return response.data;
};

export const getResumePercentile = async (sessionId) => {
  const response = await client.get(`/api/resume/percentile/${sessionId}`);
  return response.data;
};

export const getInterviewPercentile = async (sessionId) => {
  const response = await client.get(`/api/interview/percentile/${sessionId}`);
  return response.data;
};

export const createSubjectQuiz = async (jobTitle, subjects) => {
  const response = await client.post('/api/quiz/subject-quiz', {
    job_title: jobTitle,
    subjects: subjects,
  }, {
    timeout: 160000,
  });
  return response.data;
};

export const submitQuizAnswerDetailed = async (questionId, userAnswer, timeTakenSeconds, language = null) => {
  const payload = {
    question_id: questionId,
    user_answer: userAnswer,
    time_taken_seconds: timeTakenSeconds
  };
  if (language) {
    payload.language = language;
  }
  const response = await client.post('/api/quiz/submit-answer', payload);
  return response.data;
};

export const submitQuizBatch = async (answers) => {
  const response = await client.post('/api/quiz/submit-batch', { answers });
  return response.data;
};

export const getSessionResults = async (sessionId) => {
  const response = await client.get(`/api/quiz/session-results/${sessionId}`);
  return response.data;
};

// ====================
// Resume Rewrite / Download
// ====================

// Fetches the ATS-optimized PDF for a session and triggers a browser download.
// Returns nothing on success; throws on failure (caller should catch and show an error).
export const downloadFixedResume = async (sessionId) => {
  const response = await client.get(
    `/api/resume/session/${sessionId}/download-fixed-resume`,
    { responseType: 'blob' }
  );

  // Try to pull the filename the backend suggested
  const disposition = response.headers['content-disposition'] || '';
  const match = disposition.match(/filename="?([^"]+)"?/);
  const filename = match ? match[1] : 'Fixed_Resume.pdf';

  const blob = new Blob([response.data], { type: 'application/pdf' });
  const url = window.URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  window.URL.revokeObjectURL(url);
};

// ====================
// Conversational Interview API
// ====================

export const startConversation = async (sessionId, signal) => {
  const response = await client.post(`/api/conversation/start/${sessionId}`, null, {
    signal,
    timeout: 70000,
  });
  return response.data;
};

export const respondToConversation = async (sessionId, answer) => {
  const response = await client.post(`/api/conversation/respond/${sessionId}`, { answer }, {
    timeout: 70000,
  });
  return response.data;
};

export const evaluateConversation = async (sessionId) => {
  const response = await client.post(`/api/conversation/evaluate/${sessionId}`, null, {
    timeout: 80000,
  });
  return response.data;
};
export const tailorForJD = async (sessionId, jobDescription, jobTitle = null) => {
  const response = await client.post(`/api/resume/session/${sessionId}/tailor-for-jd`, {
    job_description: jobDescription,
    job_title: jobTitle,
  }, {
    timeout: 120000,
  });
  return response.data;
};

export const downloadTailoredResume = async (tailoredId) => {
  const response = await client.get(`/api/resume/tailored/${tailoredId}/download`, {
    responseType: "blob",
  });
  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement("a");
  link.href = url;
  const disposition = response.headers["content-disposition"];
  const match = disposition && disposition.match(/filename="(.+)"/);
  link.setAttribute("download", match ? match[1] : "Tailored_Resume.pdf");
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

export default client;

