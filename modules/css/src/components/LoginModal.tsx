import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ShieldCheck,
  Check,
  AlertCircle,
  LogIn,
  LogOut,
  Phone,
  Mail,
  MapPin,
  Clock,
  Eye,
  EyeOff,
  User,
  Lock
} from 'lucide-react';
import {
  AuthUser,
  EngineerProfile,
  StaffRole,
  AdminTabType
} from '../types';
import { DEFAULT_ADMIN_USER, DEFAULT_ACCOUNT_PASSWORD, getDefaultTabsForRole, ensureUniversalTabs } from '../utils/storage';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: AuthUser | null;
  engineers: EngineerProfile[];
  onLogin: (user: AuthUser, rememberMe?: boolean) => void;
  onLogout: () => void;
  initialRememberMe?: boolean;
}

const getRoleDisplay = (role: StaffRole, dept?: string) => {
  switch (role) {
    case 'director':
      return {
        title: 'Giám đốc',
        dept: dept || 'Ban Giám Đốc'
      };
    case 'css':
      return {
        title: 'Phòng CSS',
        dept: dept || 'Phòng CSS'
      };
    case 'warehouse':
      return {
        title: 'Kho vận',
        dept: dept || 'Bộ Phận Kho'
      };
    case 'sales':
      return {
        title: 'Kinh doanh',
        dept: dept || 'Phòng Kinh Doanh'
      };
    case 'field_engineer':
    default:
      return {
        title: 'Kỹ thuật',
        dept: dept || 'Phòng Kỹ Thuật'
      };
  }
};

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  engineers,
  onLogin,
  onLogout,
  initialRememberMe = false
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(initialRememberMe);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const usernameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setRememberMe(Boolean(initialRememberMe));
      setErrorMessage('');
      setSuccessMessage('');
      setShowPassword(false);
      setTimeout(() => {
        usernameInputRef.current?.focus();
      }, 60);
    }
  }, [isOpen, initialRememberMe]);

  if (!isOpen) return null;

  const completeEngineerLogin = (eng: EngineerProfile) => {
    const roleInfo = getRoleDisplay(eng.role, eng.department);
    const baseTabs = (eng.allowedTabs && eng.allowedTabs.length > 0)
      ? eng.allowedTabs
      : getDefaultTabsForRole(eng.role);
    const resolvedAllowedTabs: AdminTabType[] = ensureUniversalTabs(baseTabs);

    const authUser: AuthUser = {
      id: eng.id,
      name: eng.name,
      username: eng.username || eng.email.split('@')[0],
      role: eng.role,
      roleTitle: roleInfo.title,
      department: eng.department || roleInfo.dept,
      phone: eng.phone,
      email: eng.email,
      avatar: eng.name.split(' ').slice(-1)[0],
      area: eng.area,
      allowedTabs: resolvedAllowedTabs,
      loginTime: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' hôm nay'
    };
    onLogin(authUser, rememberMe);
    setSuccessMessage(`Đăng nhập thành công: ${eng.name} (${roleInfo.title})!`);
    setPassword('');
    setTimeout(() => {
      setSuccessMessage('');
      onClose();
    }, 450);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const rawInput = username.trim();
    const q = rawInput.toLowerCase();
    const normalizedPhone = q.replace(/\s+/g, '');

    if (!rawInput || !password.trim()) {
      setErrorMessage('Vui lòng nhập tên đăng nhập và mật khẩu.');
      return;
    }

    if (q === 'giamdoc' || q === 'director') {
      const directorAccount = engineers.find(e => e.role === 'director');
      const expectedPassword = directorAccount?.password?.trim() || DEFAULT_ACCOUNT_PASSWORD;
      if (password !== expectedPassword) {
        setErrorMessage('Mật khẩu không chính xác. Vui lòng kiểm tra lại.');
        return;
      }
      if (directorAccount) {
        completeEngineerLogin(directorAccount);
      } else {
        onLogin({
          ...DEFAULT_ADMIN_USER,
          loginTime: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' hôm nay'
        }, rememberMe);
        onClose();
      }
      return;
    }

    const exactMatched = engineers.find(eng => {
      const emailLower = (eng.email || '').toLowerCase();
      const emailUser = emailLower.split('@')[0];
      return (
        (eng.username && eng.username.toLowerCase() === q) ||
        (emailLower && emailLower === q) ||
        (emailUser && emailUser === q) ||
        eng.phone.replace(/\s+/g, '').toLowerCase() === normalizedPhone ||
        eng.name.toLowerCase() === q
      );
    });

    if (!exactMatched) {
      setErrorMessage('Tên đăng nhập không tồn tại trong danh sách nhân sự.');
      return;
    }

    const expectedPassword = exactMatched.password?.trim() || DEFAULT_ACCOUNT_PASSWORD;
    if (password !== expectedPassword) {
      setErrorMessage('Mật khẩu không chính xác. Vui lòng kiểm tra lại.');
      return;
    }

    completeEngineerLogin(exactMatched);
  };

  const handleLogoutClick = () => {
    onLogout();
    setUsername('');
    setPassword('');
    setRememberMe(false);
    setSuccessMessage('Đã đăng xuất thành công khỏi hệ thống!');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="fixed inset-0"
        onClick={onClose}
      />
      <div className="bg-white rounded-2xl max-w-md w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 z-10 overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header Bar */}
        <div className="px-4 py-3.5 sm:px-5 sm:py-4 bg-gradient-to-r from-emerald-950 via-emerald-900 to-slate-900 text-white shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white tracking-tight leading-snug">
                  Đăng Nhập Hệ Thống ADC
                </h3>
                <p className="text-[11px] sm:text-xs text-emerald-300 font-medium">
                  Cổng Quản Trị & Điều Phối Kỹ Thuật 24/7
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              title="Đóng (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-5 space-y-3.5 text-sm overflow-y-auto flex-1 min-h-0">
          {successMessage && (
            <div className="bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl px-3 py-2.5 flex items-center gap-2 text-xs font-semibold animate-in fade-in">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="bg-red-50 border border-red-300 text-red-800 rounded-xl px-3 py-2.5 flex items-center gap-2 text-xs font-semibold animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {currentUser && (
            <div className="space-y-2.5">
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-emerald-200/80">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-emerald-700 text-white flex items-center justify-center text-sm font-bold shadow-xs shrink-0">
                      {currentUser.avatar || 'ADC'}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 truncate">
                        <span className="truncate">{currentUser.name}</span>
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                      </h4>
                      <p className="text-xs font-semibold text-emerald-800 truncate">
                        {currentUser.roleTitle}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono font-bold bg-emerald-200/80 text-emerald-950 px-2 py-0.5 rounded-full shrink-0">
                    ĐANG ĐĂNG NHẬP
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-700">
                  <div className="flex items-center gap-1.5 bg-white/80 px-2 py-1.5 rounded-lg border border-emerald-100">
                    <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate"><strong>SĐT:</strong> {currentUser.phone}</span>
                  </div>
                  <div className="flex items-center gap-1.5 bg-white/80 px-2 py-1.5 rounded-lg border border-emerald-100">
                    <Mail className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate"><strong>Email:</strong> {currentUser.email}</span>
                  </div>
                  <div className="flex items-center gap-1.5 bg-white/80 px-2 py-1.5 rounded-lg border border-emerald-100">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate"><strong>Khu vực:</strong> {currentUser.area}</span>
                  </div>
                  <div className="flex items-center gap-1.5 bg-white/80 px-2 py-1.5 rounded-lg border border-emerald-100">
                    <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate"><strong>Phiên:</strong> {currentUser.loginTime}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogoutClick}
                className="w-full py-2 px-3 bg-red-50 hover:bg-red-100 text-red-700 hover:text-red-800 border border-red-200 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-red-600" />
                <span>Đăng Xuất Khỏi Tài Khoản Này</span>
              </button>

              <p className="text-[11px] text-slate-500 text-center pt-0.5">
                Hoặc đăng nhập tài khoản khác bên dưới để chuyển đổi phiên:
              </p>
            </div>
          )}

          {/* Optimized Login Form */}
          <form onSubmit={handleFormSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Tài khoản, Email hoặc SĐT
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={usernameInputRef}
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Nhập tên đăng nhập, email hoặc số điện thoại"
                  autoComplete="username"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu truy cập"
                  autoComplete="current-password"
                  className="w-full pl-9 pr-10 py-2.5 text-sm bg-slate-50 focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(prev => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer rounded-md"
                  title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2.5 pt-0.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 accent-emerald-600 cursor-pointer shrink-0"
              />
              <span className="text-xs text-slate-700">
                <strong className="font-semibold text-slate-900">Ghi nhớ đăng nhập</strong>
                <span className="text-slate-500"> · Vào nhanh cổng quản trị lần sau</span>
              </span>
            </label>

            <button
              type="submit"
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
            >
              <LogIn className="w-4 h-4" />
              <span>Đăng Nhập</span>
            </button>
          </form>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <span>ADC Medical Tech · Nội bộ</span>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 text-slate-600 hover:text-slate-900 font-semibold cursor-pointer rounded-lg hover:bg-slate-200/60 transition-colors"
          >
            {currentUser ? 'Đóng' : 'Cổng Khách Hàng'}
          </button>
        </div>
      </div>
    </div>
  );
};
