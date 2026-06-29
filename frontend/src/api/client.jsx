import axios from 'axios';

// Base URL of your FastAPI backend
const API_BASE = 'http://127.0.0.1:8000';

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
client.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';

    if (status === 401 && !url.includes('/api/auth/login') && !url.includes('/api/auth/register')) {
      localStorage.removeItem('authToken');
      window.location.href = '/login';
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

export const uploadAndScore = async (resumeFile, jobDescription) => {
  const formData = new FormData();

  formData.append('resume', resumeFile);
  formData.append('job_description', jobDescription);

  const response = await client.post(
    '/api/resume/upload-and-score',
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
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

export default client;