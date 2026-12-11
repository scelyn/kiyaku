import { loginOwner, week3Enabled } from '../services/week3';
import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, User } from 'lucide-react';
import { useAuthStore } from '../hooks/useAuthStore';
import { useProfileStore } from '../hooks/useProfileStore';
import { PasswordRecoveryFlow, RecoveryMethod } from '../components/auth/PasswordRecoveryFlow';

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isValidPhone(value: string): boolean {
  if (!/^[+\d\s()-]+$/.test(value)) return false;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { isLoggedIn, login } = useAuthStore();
  const { profile } = useProfileStore();

  const [identifier, setIdentifier] = useState(profile.email || 'jajanankiyaku@gmail.com');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isRecovering, setIsRecovering] = useState(false);

  if (isLoggedIn) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = identifier.trim();

    if (!trimmed || (!week3Enabled && !isValidEmail(trimmed) && !isValidPhone(trimmed))) {
      setError(week3Enabled ? 'Masukkan nama pengguna Kiyaku.' : 'Masukkan email atau nomor HP yang valid.');
      return;
    }

    if (!password || password.length < 6) {
      setError('Kata sandi minimal 6 karakter.');
      return;
    }

    setError('');
    try {
      if (week3Enabled) await loginOwner(trimmed, password);
      login(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke Kiyaku.');
      return;
    }
    navigate('/dashboard', { replace: true });
  };

  const trimmedIdentifier = identifier.trim();
  const inferredMethod: RecoveryMethod =
    trimmedIdentifier && !trimmedIdentifier.includes('@') && isValidPhone(trimmedIdentifier)
      ? 'phone'
      : 'email';

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-gradient-to-br from-[#EAE4F5] via-[#F8F7FC] to-[#DDD3F0] flex items-center justify-center px-4 py-8 sm:p-8 font-['Plus_Jakarta_Sans'] text-[#1C1635]">
      <div className="w-full max-w-[440px] bg-white/95 backdrop-blur-md rounded-[28px] border border-white shadow-xl p-6 sm:p-9">
        {/* Brand Header */}
        <div className="flex items-center gap-3 mb-7">
          <img
            src="/logo-kiyaku.png"
            alt="Jajanan Kiyaku"
            className="w-11 h-11 rounded-2xl object-cover shadow-xs border border-purple-100 shrink-0"
          />
          <span className="text-base sm:text-lg font-bold tracking-tight text-[#1C1635]">
            Jajanan Kiyaku
          </span>
        </div>

        {isRecovering ? (
          <PasswordRecoveryFlow
            initialMethod={inferredMethod}
            initialEmail={
              inferredMethod === 'email' && isValidEmail(trimmedIdentifier)
                ? trimmedIdentifier
                : profile.email
            }
            initialPhone={
              inferredMethod === 'phone' ? trimmedIdentifier : profile.phone
            }
            backLabel="Kembali ke Login"
            doneLabel="Kembali ke Login"
            successDescription="Kata sandi berhasil diperbarui. Silakan masuk kembali ke akun Anda."
            onBack={() => setIsRecovering(false)}
            onDone={() => setIsRecovering(false)}
          />
        ) : (
          <>
            <div className="mb-7 space-y-1.5">
              <h1 className="text-xl sm:text-2xl font-bold text-[#1C1635] tracking-tight">
                Selamat Datang Kembali
              </h1>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label
                  htmlFor="login-identifier"
                  className="text-xs font-semibold text-slate-700 block mb-2"
                >
                  {week3Enabled ? "Nama Pengguna" : "Email atau Nomor HP"}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-identifier"
                    type="text"
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder={week3Enabled ? "Nama pengguna Kiyaku" : "Email atau nomor HP"}
                    className="w-full pl-11 pr-4 py-3 rounded-2xl text-xs sm:text-sm bg-slate-50 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6C47FF]/20 focus:border-[#6C47FF] font-medium text-[#1C1635]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-3 mb-2.5">
                  <label
                    htmlFor="login-password"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Kata Sandi
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setIsRecovering(true);
                    }}
                    className="text-xs font-semibold text-[#6C47FF] hover:text-[#5835E5] hover:underline cursor-pointer py-0.5"
                  >
                    Lupa kata sandi?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Masukkan kata sandi"
                    className="w-full pl-11 pr-11 py-3 rounded-2xl text-xs sm:text-sm bg-slate-50 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6C47FF]/20 focus:border-[#6C47FF] font-medium text-[#1C1635]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-600 text-xs font-medium">
                  {error}
                </div>
              )}

              <div className="pt-1">
                <button
                  type="submit"
                  className="w-full py-3 px-4 rounded-2xl bg-[#6C47FF] hover:bg-[#5835E5] text-white text-xs sm:text-sm font-bold shadow-sm transition-all cursor-pointer active:scale-[0.99]"
                >
                  Masuk
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
