import { useState, useEffect, useCallback } from 'react';
import client from '../api/client';

export default function Settings() {
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const fetchSettings = useCallback(async () => {
    try {
      const res = await client.get('/api/auth/me');
      setEnabled(res.data.email_notifications_enabled);
    } catch (err) {
      console.error("[Settings] Error fetching settings:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleToggle = async (e) => {
    const val = e.target.checked;
    setEnabled(val);
    try {
      setSaving(true);
      setMessage('');
      await client.post('/api/auth/preferences', null, {
        params: { enabled: val }
      });
      setMessage('Preferences updated successfully!');
      setTimeout(() => setMessage(''), 3000);
    } catch (err) {
      console.error("[Settings] Error saving settings:", err);
      setMessage('Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[200px]">
        <div className="text-gray-500 font-medium animate-pulse">Loading settings...</div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
      <h2 className="text-xl font-bold text-gray-900 mb-2 flex items-center gap-2">
        ⚙️ Settings
      </h2>
      <p className="text-sm text-gray-500 mb-6">
        Configure your preferences and system account settings below.
      </p>
      
      <div className="space-y-6">
        <div>
          <h3 className="text-sm font-semibold text-gray-800 mb-2">Email Notifications</h3>
          <p className="text-xs text-gray-500 leading-relaxed mb-4">
            Control the automated notifications sent from AI Resume Screener to your registered inbox.
          </p>
          
          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-200">
            <div>
              <span className="text-sm font-semibold text-gray-700 block">Weekly Digest Emails</span>
              <span className="text-xs text-gray-500">Includes practice streaks, score history trends, and coding challenges.</span>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input 
                type="checkbox" 
                checked={enabled} 
                onChange={handleToggle}
                className="sr-only peer"
                disabled={saving}
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
            </label>
          </div>
        </div>
      </div>
      
      {message && (
        <div className={`mt-4 p-3 rounded-lg text-xs font-semibold ${message.includes('fail') ? 'bg-red-50 text-red-600 border border-red-100' : 'bg-green-50 text-green-600 border border-green-100'}`}>
          {message}
        </div>
      )}
    </div>
  );
}
