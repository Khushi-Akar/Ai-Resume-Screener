import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { loginUser } from '../api/client';

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    setError('');
    setLoading(true);

    try {
      const data = await loginUser(email.trim(), password);
      localStorage.setItem('authToken', data.access_token);
      window.location.href = '/';
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to log in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto bg-white rounded-xl border border-gray-200 p-8 shadow-sm">
      <h1 className="text-2xl font-semibold text-gray-900 mb-4">Login</h1>
      <label className="block text-sm font-medium text-gray-700 mb-2">Email</label>
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="w-full rounded-xl border border-gray-200 p-3 mb-4 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <label className="block text-sm font-medium text-gray-700 mb-2">Password</label>
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="w-full rounded-xl border border-gray-200 p-3 mb-4 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      {error && <p className="text-red-500 text-sm mb-4">{error}</p>}
      <button
        disabled={loading}
        onClick={handleLogin}
        className="w-full rounded-xl bg-blue-600 text-white py-3 font-semibold hover:bg-blue-700 disabled:opacity-50"
      >
        {loading ? 'Logging in...' : 'Login'}
      </button>
      <p className="text-sm text-gray-500 mt-4">
        Don&apos;t have an account? <button className="text-blue-600 font-semibold" onClick={() => navigate('/register')}>Register</button>
      </p>
    </div>
  );
}
