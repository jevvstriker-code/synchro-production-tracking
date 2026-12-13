'use client';

import React from 'react';
import Image from 'next/image';
import { useAuth } from '@/components/AuthContext';
import { useTheme } from '@/components/ThemeContext';
import {
  Zap,
  BarChart3,
  QrCode,
  Layers,
  AlertTriangle,
  FileText,
  Users,
  Settings,
  Camera,
  LogOut,
  UserCheck,
  FileJson,
  Microscope,
  Factory,
  PackageCheck,
  Truck,
  Bell,
  Sun,
  Moon,
  LayoutGrid,
  ShieldCheck,
  Cpu,
} from 'lucide-react';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  openScanner: () => void;
  openLoginModal: () => void;
  openImportExportModal?: () => void;
  qcReadyCount?: number;
  qcAlertCount?: number;
  fgCount?: number;
  dispatchedCount?: number;
}

export function Navbar({
  activeTab,
  setActiveTab,
  openScanner,
  openLoginModal,
  openImportExportModal,
  qcReadyCount = 0,
  qcAlertCount = 0,
  fgCount = 0,
  dispatchedCount = 0,
}: NavbarProps) {
  const { currentUser, isLoggedIn, logout, isAdmin, isDeveloper, isFitter, canViewQC, canView, portalMode, setPortalMode } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const allNavItems = [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'master-dashboard', label: 'Master Display', icon: Cpu },
    { id: 'assembly-lines', label: 'Assembly Lines', icon: Layers },
    { id: 'fg-line', label: 'FG Line', icon: PackageCheck, badge: fgCount },
    { id: 'dispatched-panels', label: 'Dispatched', icon: Truck, badge: dispatchedCount },
    { id: 'qr-generator', label: 'Job Card & QR', icon: QrCode },
    { id: 'rework-register', label: 'QC Alerts & Rework', icon: AlertTriangle, alertBadge: qcAlertCount },
    { id: 'reports', label: 'Reports', icon: FileText },
    { id: 'team-performance', label: 'Team Performance', icon: Users },
    { id: 'audit-trail', label: 'Audit Trail', icon: ShieldCheck },
    { id: 'admin-portal', label: isDeveloper ? 'Dev & Admin' : 'Admin Portal', icon: Settings },
  ];

  // Filter tabs according to Admin-configured permissions
  const navItems = allNavItems.filter((item) => {
    if (item.id === 'admin-portal') return isAdmin;
    return canView(item.id);
  });

  return (
    <>
    <header
      className={`sticky top-0 z-40 select-none print:hidden transition-colors border-b ${
        isDark
          ? 'bg-slate-900/85 backdrop-blur-xl border-white/10 text-white shadow-lg'
          : 'bg-blue-600 md:bg-blue-600 text-white border-blue-700 shadow-sm'
      }`}
    >
      <div className="w-full max-w-full px-3 sm:px-5 lg:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Official Synchro Brand Emblem */}
        <div className="flex items-center space-x-2.5 shrink-0">
          <div
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center space-x-2 sm:space-x-2.5 cursor-pointer group"
          >
            <div className="relative w-8 h-8 sm:w-10 sm:h-10 bg-white rounded-xl p-1 shadow-sm border border-blue-200 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
              <Image
                src="/synchro-logo.png"
                alt="Synchro Logo"
                width={36}
                height={36}
                className="object-contain w-full h-full rounded-lg"
                priority
              />
            </div>

            <div>
              <div className="flex items-center space-x-1.5">
                <span className="font-extrabold text-sm sm:text-base tracking-tight text-white font-sans">
                  <span className="sm:hidden">Synchro</span>
                  <span className="hidden sm:inline">Synchro Electricals Pvt. Ltd.</span>
                </span>
              </div>
              <p className="text-[10px] sm:text-xs text-blue-100 font-medium hidden sm:block">
                Industrial Production, FG Line &amp; Live QR Tracking
              </p>
            </div>
          </div>
        </div>

        {/* Center: Mode Switcher */}
        <div className="flex items-center justify-center shrink-0">
          {canViewQC ? (
            <div className={`flex items-center p-1 rounded-2xl border shadow-inner text-xs ${isDark ? 'bg-slate-800/90 border-white/15' : 'bg-blue-700/80 border-blue-500/60'}`}>
              <button
                onClick={() => {
                  setPortalMode('production');
                  setActiveTab('dashboard');
                }}
                className={`px-2 sm:px-3.5 py-1.5 rounded-xl font-bold flex items-center space-x-1 transition-all text-[11px] sm:text-xs relative ${
                  portalMode === 'production'
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-blue-100 hover:text-white hover:bg-white/10'
                }`}
              >
                <Factory className="w-3.5 h-3.5" />
                <span className="tracking-wide">Prod<span className="hidden sm:inline">uction</span></span>
                {qcAlertCount > 0 && (
                  <span
                    className="ml-1 bg-rose-500 text-white text-[9px] font-extrabold px-1.5 py-0.2 rounded-full shadow-xs animate-pulse"
                    title={`${qcAlertCount} QC Rework/Rejection alert(s)`}
                  >
                    {qcAlertCount}
                  </span>
                )}
              </button>

              <button
                onClick={() => {
                  setPortalMode('qc');
                  setActiveTab('qc-management');
                }}
                className={`px-2 sm:px-3.5 py-1.5 rounded-xl font-bold flex items-center space-x-1 transition-all text-[11px] sm:text-xs relative ${
                  portalMode === 'qc'
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-blue-100 hover:text-white hover:bg-white/10'
                }`}
              >
                <Microscope className="w-3.5 h-3.5" />
                <span className="tracking-wide">QC<span className="hidden sm:inline"> Inspection</span></span>
                {qcReadyCount > 0 && (
                  <span
                    className="ml-1 bg-amber-500 text-white text-[9px] font-extrabold px-1.5 py-0.2 rounded-full shadow-xs animate-pulse"
                    title={`${qcReadyCount} panel(s) ready for Final QC`}
                  >
                    {qcReadyCount}
                  </span>
                )}
              </button>
            </div>
          ) : isFitter ? (
            <div className={`flex items-center space-x-1.5 px-2.5 sm:px-4 py-1.5 rounded-2xl border shadow-inner text-xs font-bold text-white ${isDark ? 'bg-slate-800 border-white/15' : 'bg-blue-700/90 border-blue-500/60'}`}>
              <Factory className="w-3.5 h-3.5 text-blue-200" />
              <span className="hidden sm:inline">Shop Floor Station</span>
              {qcAlertCount > 0 && (
                <button
                  onClick={() => setActiveTab('rework-register')}
                  className="ml-1 bg-rose-500 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded-full animate-pulse flex items-center space-x-0.5"
                >
                  <Bell className="w-2.5 h-2.5" />
                  <span>{qcAlertCount}</span>
                </button>
              )}
            </div>
          ) : (
            <div className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-2xl border text-xs font-bold text-white ${isDark ? 'bg-slate-800 border-white/15' : 'bg-blue-700/80 border-blue-500/60'}`}>
              <Factory className="w-3.5 h-3.5 text-blue-200" />
              <span>Production Flow</span>
            </div>
          )}
        </div>

        {/* Desktop Navigation Tabs */}
        {portalMode === 'production' && (
          <nav className="hidden 2xl:flex items-center space-x-1 shrink-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center space-x-1.5 ${
                    isActive
                      ? 'bg-white/20 text-white shadow-xs'
                      : 'text-blue-100 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {item.alertBadge !== undefined && item.alertBadge > 0 && (
                    <span className="bg-rose-500 text-white text-[9px] font-extrabold px-1.5 rounded-full animate-pulse">
                      {item.alertBadge}
                    </span>
                  )}
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="bg-emerald-500 text-white text-[9px] font-bold px-1.5 rounded-full">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}

        {/* Right: Master Theme Toggle, Backup, Scan QR, Profile */}
        <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
          {/* Master Light / Dark Theme Button (Always visible on Phone & Desktop!) */}
          <button
            type="button"
            onClick={toggleTheme}
            className={`p-2 rounded-xl border transition flex items-center space-x-1 ${
              isDark
                ? 'bg-slate-800 border-white/20 text-amber-300 hover:bg-slate-700'
                : 'bg-blue-700/80 border-blue-500/50 text-white hover:bg-blue-800'
            }`}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span className="hidden lg:inline text-[11px] font-bold">{isDark ? 'Light' : 'Dark'}</span>
          </button>

          {openImportExportModal && (isAdmin || canView('backup_restore')) && (
            <button
              onClick={openImportExportModal}
              className={`hidden sm:flex px-2.5 py-1.5 rounded-xl text-xs font-semibold border shadow-xs transition items-center space-x-1.5 ${
                isDark ? 'bg-slate-800 border-white/15 text-white hover:bg-slate-700' : 'bg-blue-700 hover:bg-blue-800 text-white border-blue-500/50'
              }`}
              title="Backup and JSON Import/Export"
            >
              <FileJson className="w-3.5 h-3.5 text-blue-200" />
              <span className="hidden md:inline">Backup</span>
            </button>
          )}

          <button
            onClick={openScanner}
            className="bg-white hover:bg-blue-50 text-blue-700 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold shadow-sm transition flex items-center space-x-1 border border-blue-200"
            title="Scan panel QR code with camera"
          >
            <Camera className="w-3.5 h-3.5 text-blue-600" />
            <span className="hidden sm:inline">Scan QR</span>
          </button>

          {isLoggedIn && currentUser ? (
            <div className={`flex items-center space-x-1.5 px-2 sm:px-3 py-1.5 rounded-xl border shadow-xs ${
              isDark ? 'bg-slate-800 border-white/15' : 'bg-blue-700/90 border-blue-500/50'
            }`}>
              <div className="text-left hidden md:block">
                <div className="text-xs font-bold text-white truncate max-w-[120px]">
                  {currentUser.full_name}
                </div>
                <div className="text-[10px] text-blue-200 font-medium uppercase tracking-wider">
                  {currentUser.role.replace(/_/g, ' ')}
                </div>
              </div>
              <button
                onClick={logout}
                className="p-1 hover:bg-white/10 text-blue-200 hover:text-white rounded-lg transition"
                title="Log out from console"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={openLoginModal}
              className="bg-white hover:bg-blue-50 text-blue-700 px-3 py-1.5 rounded-xl text-xs font-bold border border-blue-200 flex items-center space-x-1.5 shadow-sm"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Login</span>
            </button>
          )}
        </div>
      </div>

      {/* Tablet/Medium Horizontal Nav Strip */}
      {portalMode === 'production' && (
        <div className={`flex 2xl:hidden overflow-x-auto px-3 py-1.5 border-t space-x-1.5 scrollbar-none ${
          isDark ? 'bg-slate-900/70 border-white/10' : 'bg-[#1e40af] border-blue-500/30'
        }`}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center space-x-1.5 ${
                  isActive
                    ? 'bg-white/20 text-white shadow-xs'
                    : 'text-blue-200 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{item.label}</span>
                {item.alertBadge !== undefined && item.alertBadge > 0 && (
                  <span className="bg-rose-500 text-white text-[9px] font-extrabold px-1.5 rounded-full animate-pulse">
                    {item.alertBadge}
                  </span>
                )}
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="bg-emerald-500 text-white text-[9px] font-bold px-1.5 rounded-full">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      </header>

      {/* Native Apple iOS Glassmorphic Bottom Dock (Phone Screens < md) — outside <header> so backdrop-blur-xl never traps position:fixed */}
      {portalMode === 'production' && (
        <nav className="md:hidden fixed bottom-2 left-2 right-2 z-40 rounded-3xl ios-glass-card px-2 py-1.5 flex items-center justify-around print:hidden">
          <button
            onClick={() => setActiveTab('mobile-home')}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-2xl text-[10px] font-bold transition ${
              activeTab === 'mobile-home' ? 'text-[#0A84FF]' : 'text-slate-600'
            }`}
          >
            <LayoutGrid className="w-4 h-4 mb-0.5" />
            <span>Home</span>
          </button>

          <button
            onClick={() => setActiveTab('assembly-lines')}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-2xl text-[10px] font-bold transition ${
              activeTab === 'assembly-lines' ? 'text-[#0A84FF]' : 'text-slate-600'
            }`}
          >
            <Layers className="w-4 h-4 mb-0.5" />
            <span>Lines</span>
          </button>

          {/* Center Prominent iOS Scan QR Button */}
          <button
            onClick={openScanner}
            className="flex flex-col items-center justify-center -mt-5 bg-[#0A84FF] hover:bg-blue-600 text-white w-14 h-14 rounded-2xl shadow-lg border-4 border-white/80 active:scale-95 transition"
            title="Scan QR"
          >
            <Camera className="w-5 h-5" />
            <span className="text-[9px] font-extrabold mt-0.5">SCAN</span>
          </button>

          <button
            onClick={() => setActiveTab('fg-line')}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-2xl text-[10px] font-bold transition relative ${
              activeTab === 'fg-line' ? 'text-[#0A84FF]' : 'text-slate-600'
            }`}
          >
            <PackageCheck className="w-4 h-4 mb-0.5" />
            <span>FG</span>
            {fgCount > 0 && (
              <span className="absolute -top-0.5 right-0.5 bg-emerald-500 text-white text-[8px] font-extrabold px-1 rounded-full">
                {fgCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('rework-register')}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-2xl text-[10px] font-bold transition relative ${
              activeTab === 'rework-register' ? 'text-[#0A84FF]' : 'text-slate-600'
            }`}
          >
            <Bell className="w-4 h-4 mb-0.5" />
            <span>Alerts</span>
            {qcAlertCount > 0 && (
              <span className="absolute -top-0.5 right-0.5 bg-rose-500 text-white text-[8px] font-extrabold px-1 rounded-full animate-pulse">
                {qcAlertCount}
              </span>
            )}
          </button>
        </nav>
      )}
    </>
  );
}
