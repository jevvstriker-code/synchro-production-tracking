'use client';

import { useState, useEffect, useCallback } from 'react';
import { AppUser } from '@/types';
import { userService } from '@/services/userService';

const AUTH_STORAGE_KEY = 'synchro_production_auth_user';
const PORTAL_MODE_KEY = 'synchro_portal_mode';
const ANIMATION_STORAGE_KEY = 'synchro_enable_animations';

export const PRODUCTION_PUNS = [
  "Let's build with precision! Spark the line, tighten the busbars, and keep the current flowing!",
  "Turning raw sheet metal and copper into engineering masterpieces — one panel at a time!",
  "Built tough, wired right, energized to perfection. Let's make today's production legendary!",
  "Current flows where focus goes — let's power up the assembly lines!",
  "High voltage enthusiasm, zero resistance teamwork!"
];

export const QC_PUNS = [
  "Let's check every millimeter! Catching defects today so our customers catch pure excellence tomorrow.",
  "In God we trust; everything else, we test, measure, and verify!",
  "Zero defects isn't just a goal — it's the only standard we ship!",
  "QC motto: If it's not documented and verified, it didn't pass inspection!",
  "We don't find faults to blame, we find them to build unmatched quality!"
];

export const DEV_PUNS = [
  "Master Developer override engaged. Building high-voltage systems and fault-tolerant architecture!",
  "System running at peak frequency — zero downtime, maximum throughput!"
];

export function useAuthController() {
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [portalMode, setPortalModeState] = useState<'production' | 'qc'>('production');
  const [animationsEnabled, setAnimationsEnabledState] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [welcomeBanner, setWelcomeBanner] = useState<string | null>(null);
  const [welcomeModalData, setWelcomeModalData] = useState<{
    user: AppUser;
    mode: 'production' | 'qc';
    quote: string;
  } | null>(null);

  useEffect(() => {
    try {
      // 1. Session persistence for active browser tab & cross-tab QR scans:
      // Persists user session so when phone camera or external QR scanner opens panel link,
      // the user is ALREADY authenticated and does NOT get blocked by login prompts or hanging modals!
      const storedUser = sessionStorage.getItem(AUTH_STORAGE_KEY) || localStorage.getItem(AUTH_STORAGE_KEY);
      if (storedUser) {
        try {
          const user: AppUser = JSON.parse(storedUser);
          setCurrentUser(user);
          // Also sync to sessionStorage if it was loaded from localStorage
          try {
            sessionStorage.setItem(AUTH_STORAGE_KEY, storedUser);
          } catch {}
          // If fitter, force production mode
          if (user.role === 'fitter') {
            setPortalModeState('production');
          } else {
            const storedMode = (sessionStorage.getItem(PORTAL_MODE_KEY) || localStorage.getItem(PORTAL_MODE_KEY)) as 'production' | 'qc' | null;
            if (storedMode) setPortalModeState(storedMode);
          }
        } catch {
          sessionStorage.removeItem(AUTH_STORAGE_KEY);
          localStorage.removeItem(AUTH_STORAGE_KEY);
        }
      } else {
        const storedMode = localStorage.getItem(PORTAL_MODE_KEY) as 'production' | 'qc' | null;
        if (storedMode) {
          setPortalModeState(storedMode);
        }
      }

      const storedAnim = localStorage.getItem(ANIMATION_STORAGE_KEY);
      if (storedAnim !== null) {
        setAnimationsEnabledState(storedAnim === 'true');
      }
    } catch (e) {
      console.error('Failed to init auth controller', e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const setPortalMode = useCallback((mode: 'production' | 'qc') => {
    // Fitters are never allowed to switch to QC mode
    if (currentUser?.role === 'fitter') {
      setPortalModeState('production');
      return;
    }
    setPortalModeState(mode);
    try {
      localStorage.setItem(PORTAL_MODE_KEY, mode);
      sessionStorage.setItem(PORTAL_MODE_KEY, mode);
    } catch (e) {
      console.error('Failed to save portal mode', e);
    }
  }, [currentUser]);

  const setAnimationsEnabled = useCallback((enabled: boolean) => {
    setAnimationsEnabledState(enabled);
    try {
      localStorage.setItem(ANIMATION_STORAGE_KEY, enabled ? 'true' : 'false');
    } catch (e) {
      console.error('Failed to save animation preference', e);
    }
  }, []);

  const getRandomQuote = (targetMode: 'production' | 'qc', role: string) => {
    if (role === 'developer') {
      return DEV_PUNS[Math.floor(Math.random() * DEV_PUNS.length)];
    }
    if (targetMode === 'qc' || role === 'qc_inspector') {
      return QC_PUNS[Math.floor(Math.random() * QC_PUNS.length)];
    }
    return PRODUCTION_PUNS[Math.floor(Math.random() * PRODUCTION_PUNS.length)];
  };

  const loginWithPin = useCallback(async (pin: string, requestedMode?: 'production' | 'qc'): Promise<AppUser | null> => {
    setIsLoading(true);
    setAuthError(null);
    try {
      const user = await userService.authenticate(pin);
      if (user) {
        setCurrentUser(user);
        // Persist session across page refreshes and external QR scans
        try {
          const userStr = JSON.stringify(user);
          sessionStorage.setItem(AUTH_STORAGE_KEY, userStr);
          localStorage.setItem(AUTH_STORAGE_KEY, userStr);
        } catch (err) {
          console.warn('Storage write failed', err);
        }
        
        // Determine portal mode: fitters are strictly production only
        let mode: 'production' | 'qc' = 'production';
        if (user.role === 'fitter') {
          mode = 'production';
        } else {
          mode = requestedMode || (user.role === 'qc_inspector' || user.role === 'dashboard_viewer' ? 'qc' : 'production');
        }
        setPortalMode(mode);

        const quote = getRandomQuote(mode, user.role);
        if (animationsEnabled) {
          setWelcomeModalData({ user, mode, quote });
        }

        setWelcomeBanner(`Welcome, ${user.full_name}!`);
        setTimeout(() => setWelcomeBanner(null), 6000);

        return user;
      } else {
        setAuthError('Invalid PIN code or inactive account.');
        return null;
      }
    } catch (e) {
      console.error('Login error', e);
      setAuthError('Authentication service error.');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [setPortalMode, animationsEnabled]);

  const loginWithCredentials = useCallback(
    async (username: string, passwordOrPin: string, requestedMode?: 'production' | 'qc'): Promise<AppUser | null> => {
      setIsLoading(true);
      setAuthError(null);
      try {
        const user = await userService.authenticate(username, passwordOrPin);
        if (user) {
          setCurrentUser(user);
          // Persist session across page refreshes and external QR scans
          try {
            const userStr = JSON.stringify(user);
            sessionStorage.setItem(AUTH_STORAGE_KEY, userStr);
            localStorage.setItem(AUTH_STORAGE_KEY, userStr);
          } catch (err) {
            console.warn('Storage write failed', err);
          }
          
          let mode: 'production' | 'qc' = 'production';
          if (user.role === 'fitter') {
            mode = 'production';
          } else {
            mode = requestedMode || (user.role === 'qc_inspector' || user.role === 'dashboard_viewer' ? 'qc' : 'production');
          }
          setPortalMode(mode);

          const quote = getRandomQuote(mode, user.role);
          if (animationsEnabled) {
            setWelcomeModalData({ user, mode, quote });
          }

          setWelcomeBanner(`Welcome, ${user.full_name}!`);
          setTimeout(() => setWelcomeBanner(null), 6000);

          return user;
        } else {
          setAuthError('Invalid username, password, or PIN.');
          return null;
        }
      } catch (e) {
        console.error('Login error', e);
        setAuthError('Authentication service error.');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [setPortalMode, animationsEnabled]
  );

  const logout = useCallback(() => {
    setCurrentUser(null);
    setWelcomeBanner(null);
    setWelcomeModalData(null);
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {}
  }, []);

  const dismissWelcomeModal = useCallback(() => {
    setWelcomeModalData(null);
  }, []);

  const canView = useCallback(
    (moduleId: string): boolean => {
      // 1. Admin and Developer always have full view access to everything
      if (currentUser?.role === 'admin' || currentUser?.role === 'developer') return true;

      // 2. Guest (unauthenticated) can only see public dashboard
      if (!currentUser) {
        return moduleId === 'dashboard' || moduleId === 'qc-dashboard';
      }

      // 3. Check granular permissions configured by Admin
      if (currentUser.permissions) {
        // Fitters can NEVER generate job cards or QR codes (only supervisors and admins can)
        if (currentUser.role === 'fitter' && moduleId === 'qr-generator') {
          return false;
        }
        // FG Line & Dispatched Panels inherit from assembly_lines / dashboard permissions
        if (moduleId === 'fg-line' || moduleId === 'dispatched-panels') {
          if (currentUser.permissions.view_assembly_lines !== undefined) {
            return !!currentUser.permissions.view_assembly_lines;
          }
        }
        const key = `view_${moduleId.replace(/-/g, '_')}` as keyof typeof currentUser.permissions;
        if (currentUser.permissions[key] !== undefined) {
          return !!currentUser.permissions[key];
        }
      }

      // 4. Default fallback matrix by role
      switch (currentUser.role) {
        case 'supervisor':
          return ['dashboard', 'job-cards', 'qr-generator', 'assembly-lines', 'fg-line', 'dispatched-panels', 'rework-register', 'reports', 'qc-dashboard', 'qc-registers'].includes(moduleId);
        case 'ppc':
          return ['dashboard', 'job-cards', 'qr-generator', 'assembly-lines', 'fg-line', 'dispatched-panels', 'reports'].includes(moduleId);
        case 'fitter': {
          // Fitters NEVER have QC access:
          if (moduleId.startsWith('qc-') || moduleId === 'qc-management') return false;
          // Fitters cannot access Admin Portal:
          if (moduleId === 'admin-portal') return false;
          // Fitters cannot access executive reports or audit trail:
          if (moduleId === 'reports' || moduleId === 'audit-trail') return false;
          // Fitters CANNOT make job cards or QR codes (only supervisors and admins can):
          if (moduleId === 'qr-generator') return false;

          // If admin explicitly approved dashboard view in permissions:
          if (moduleId === 'dashboard') {
            return currentUser.permissions?.view_dashboard === true;
          }
          // Default floor modules permitted for fitter:
          return ['assembly-lines', 'fg-line', 'dispatched-panels', 'job-cards'].includes(moduleId);
        }
        case 'qc_inspector':
          return ['qc-dashboard', 'qc-shop-floor', 'qc-registers', 'qc-reports', 'dashboard', 'job-cards', 'assembly-lines', 'fg-line', 'dispatched-panels', 'rework-register'].includes(moduleId);
        case 'dashboard_viewer':
          return ['qc-dashboard', 'qc-registers', 'qc-reports', 'dashboard', 'fg-line', 'dispatched-panels', 'reports'].includes(moduleId);
        default:
          return moduleId === 'dashboard' || moduleId === 'qc-dashboard';
      }
    },
    [currentUser]
  );

  const requiresApproval = useCallback((): boolean => {
    // Admin, Developer, Supervisor, and Fitter can update stages without approval!
    if (
      currentUser?.role === 'admin' ||
      currentUser?.role === 'developer' ||
      currentUser?.role === 'supervisor' ||
      currentUser?.role === 'fitter'
    ) {
      return false;
    }

    // Check specific user flag if configured for other roles
    if (currentUser?.permissions?.requires_admin_approval !== undefined) {
      return !!currentUser.permissions.requires_admin_approval;
    }

    return false;
  }, [currentUser]);

  const canCreateJobCard =
    currentUser?.role === 'admin' ||
    currentUser?.role === 'developer' ||
    currentUser?.role === 'supervisor' ||
    currentUser?.role === 'ppc' ||
    (currentUser?.role !== 'fitter' && !!currentUser?.permissions?.can_create_job_cards);

  return {
    currentUser,
    isLoading,
    authError,
    welcomeBanner,
    dismissWelcomeBanner: () => setWelcomeBanner(null),
    welcomeModalData,
    dismissWelcomeModal,
    animationsEnabled,
    setAnimationsEnabled,
    portalMode,
    setPortalMode,
    isLoggedIn: !!currentUser,
    isAdmin: currentUser?.role === 'admin' || currentUser?.role === 'developer',
    isDeveloper: currentUser?.role === 'developer',
    isSupervisor: currentUser?.role === 'supervisor',
    isFitter: currentUser?.role === 'fitter',
    isQCInspector: currentUser?.role === 'qc_inspector',
    isDashboardViewer: currentUser?.role === 'dashboard_viewer',
    canViewQC: currentUser
      ? currentUser.role !== 'fitter' &&
        (currentUser.role === 'admin' ||
          currentUser.role === 'developer' ||
          currentUser.role === 'qc_inspector' ||
          currentUser.role === 'supervisor' ||
          currentUser.role === 'dashboard_viewer')
      : false,
    canView,
    requiresApproval,
    canCreateJobCard,
    loginWithPin,
    loginWithCredentials,
    logout,
  };
}
