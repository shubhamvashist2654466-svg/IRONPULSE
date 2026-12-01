import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Zap, Mail, Lock, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { authAPI, getErrorMessage } from '../services/api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (!email || !email.includes('@')) {
      setErrorMessage('Please provide a valid athlete email address.');
      return;
    }

    setLoading(true);
    try {
      const { data } = await authAPI.forgotPassword({ email: email.trim() });
      const simulated = data?.data?.simulatedResetToken || '';
      if (simulated) setResetToken(simulated);
      setSubmitted(true);
      showToast({
        type: 'success',
        title: 'Recovery Request Sent',
        message: data?.message || 'Password recovery instructions generated.',
      });
    } catch (err) {
      const msg = getErrorMessage(err, 'Unable to send reset request.');
      setErrorMessage(msg);
      showToast({ type: 'error', title: 'Request Failed', message: msg });
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (!resetToken.trim() || newPassword.length < 8) {
      setErrorMessage('Provide the reset token and a new password (min 8 characters).');
      return;
    }

    setLoading(true);
    try {
      await authAPI.resetPassword({ token: resetToken.trim(), password: newPassword });
      showToast({
        type: 'success',
        title: 'Password Reset Successful',
        message: 'You can now sign in with your new password.',
      });
      navigate('/login');
    } catch (err) {
      const msg = getErrorMessage(err, 'Invalid or expired reset token.');
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 bg-radial-grid">
      <div className="max-w-md w-full p-8 rounded-3xl bg-dark-900 border border-dark-700/80 shadow-2xl space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-neon/15 border border-neon/30 flex items-center justify-center text-neon mx-auto shadow-neon-sm">
            <Zap className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-bold font-display text-white">
            RECOVER CREDENTIALS
          </h2>
          <p className="text-xs text-zinc-400">
            Enter your account email to receive your password reset instructions.
          </p>
        </div>

        {errorMessage && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center gap-2 text-red-400 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {submitted ? (
          <div className="p-6 rounded-2xl bg-dark-850 border border-neon/30 space-y-4">
            <div className="text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-neon mx-auto" />
              <h4 className="text-sm font-bold text-white">Recovery Token Generated</h4>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Instructions prepared for <strong className="text-neon">{email}</strong>.
              </p>
            </div>

            <form onSubmit={handleResetSubmit} className="space-y-3 pt-2 border-t border-dark-700">
              <div>
                <label className="text-[11px] font-semibold text-zinc-400 uppercase block mb-1">
                  Reset Token
                </label>
                <input
                  type="text"
                  placeholder="Paste reset token"
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  required
                  className="w-full bg-dark-800 border border-dark-600 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-neon"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-zinc-400 uppercase block mb-1">
                  New Password (8+ chars)
                </label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    placeholder="New password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={8}
                    className="w-full bg-dark-800 border border-dark-600 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-neon"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-neon text-black font-extrabold text-xs uppercase hover:bg-neon-hover transition-all"
              >
                {loading ? 'Resetting...' : 'Confirm Password Reset'}
              </button>
            </form>

            <div className="text-center">
              <Link
                to="/login"
                className="inline-block text-xs font-bold text-neon hover:underline"
              >
                Return to Login
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider block mb-1">
                Registered Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  placeholder="athlete@ironpulse.io"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full bg-dark-800 border border-dark-600 rounded-xl pl-10 pr-4 py-3 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-neon"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-neon text-black font-extrabold text-xs uppercase tracking-wide hover:bg-neon-hover shadow-neon-sm transition-all"
            >
              {loading ? 'Sending Request...' : 'Send Password Reset Link'}
            </button>
          </form>
        )}

        <div className="text-center pt-2 border-t border-dark-700/60">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Login</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
