'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '@/components/AuthContext';
import { useTheme } from '@/components/ThemeContext';
import { Navbar } from '@/components/Navbar';
import { DashboardCharts } from '@/components/DashboardCharts';
import { FastStageWizardModal } from '@/components/FastStageWizardModal';
import { PrintableJobCardModal } from '@/components/PrintableJobCardModal';
import { PrintablePanelReportModal } from '@/components/PrintablePanelReportModal';
import { PrintableBatchReportModal } from '@/components/PrintableBatchReportModal';
import { AddAssemblyLineModal } from '@/components/AddAssemblyLineModal';
import { ImportExportModal } from '@/components/ImportExportModal';
import { LiveCameraModal } from '@/components/LiveCameraModal';
import { LoginModal } from '@/components/LoginModal';
import { TeamPerformanceView } from '@/components/TeamPerformanceView';
import { AdminPortalView } from '@/components/AdminPortalView';
import { ElectricCurrentTracker } from '@/components/ElectricCurrentTracker';
import { OpeningSplashAnimation } from '@/components/OpeningSplashAnimation';
import { WelcomeCelebrationModal } from '@/components/WelcomeCelebrationModal';
import { OperationsPortalGateway } from '@/components/OperationsPortalGateway';
import { MasterDashboardView } from '@/components/MasterDashboardView';
import { QCManagementView } from '@/components/qc/QCManagementView';

import { jobCardService } from '@/services/jobCardService';
import { stageLogService } from '@/services/stageLogService';
import { reworkService } from '@/services/reworkService';
import { auditService } from '@/services/auditService';
import { analyticsService } from '@/services/analyticsService';
import { assemblyLineService } from '@/services/assemblyLineService';
import { approvalService } from '@/services/approvalService';
import { qcService } from '@/services/qcService';
import { formatLocalDate, formatLocalDateDaysAgo, formatDisplayDate, formatDisplayDateTime } from '@/lib/timeUtils';
import { supabase, supabaseQC } from '@/lib/supabase/client';
import { JobCard, StageLog, ReworkLog, AuditTrail, AssemblyLine, PRODUCTION_STAGES, ASSEMBLY_LINES } from '@/types';
import { ReworkRecord } from '@/types/qc';

import {
  Boxes,
  CheckCircle,
  Clock,
  Timer,
  RotateCcw,
  AlertTriangle,
  QrCode,
  Search,
  Plus,
  Printer,
  Trash2,
  ExternalLink,
  ChevronRight,
  Filter,
  FileDown,
  Layers,
  ArrowRight,
  Camera,
  Share2,
  X,
  FileText,
  CheckSquare,
  Square,
  Factory,
  Zap,
  FileJson,
  ShieldAlert,
  Calendar,
  PackageCheck,
  Truck,
  Bell,
  Sun,
  Moon,
  Microscope,
  Users,
  Settings,
  CheckCircle2,
  Send,
  BarChart3,
  ShieldCheck,
  Cpu
} from 'lucide-react';

export default function HomePage() {
  const {
    currentUser,
    isLoggedIn,
    isAdmin,
    isSupervisor,
    isFitter,
    isDeveloper,
    isQCInspector,
    canView,
    canViewQC,
    requiresApproval,
    canCreateJobCard,
    canLogRework,
    welcomeBanner,
    dismissWelcomeBanner,
    welcomeModalData,
    dismissWelcomeModal,
    animationsEnabled,
    portalMode,
    setPortalMode,
  } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const hasAutoMobileHomeRef = useRef<boolean>(false);

  // Splash Screen State
  const [showSplash, setShowSplash] = useState<boolean>(true);

  // Production Dashboard Date Filter State
  const [prodPeriod, setProdPeriod] = useState<string>('all');
  const [prodStartDate, setProdStartDate] = useState<string>('');
  const [prodEndDate, setProdEndDate] = useState<string>('');
  const [isProdCustomDate, setIsProdCustomDate] = useState<boolean>(false);

  // Tab State
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [selectedAssemblyLine, setSelectedAssemblyLine] = useState<string>('Assembly Line 1');

  // Data States
  const [jobCards, setJobCards] = useState<JobCard[]>([]);
  const [assemblyLines, setAssemblyLines] = useState<AssemblyLine[]>([]);
  const [reworkLogs, setReworkLogs] = useState<ReworkLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditTrail[]>([]);
  const [analyticsData, setAnalyticsData] = useState<{
    activeCount: number;
    completedCount: number;
    delayedCount: number;
    avgCycleHours: number;
    reworkCount: number;
    delayCauses: { [reason: string]: number };
    stageVelocity: { stageName: string; completedCount: number }[];
    lineBreakdown: {
      lineName: string;
      total: number;
      active: number;
      completed: number;
      delays: number;
      efficiency: number;
    }[];
    stageLogs?: StageLog[];
  } | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [qcReadyCount, setQcReadyCount] = useState<number>(0);
  const [activeQCAlerts, setActiveQCAlerts] = useState<ReworkRecord[]>([]);
  const [acceptedFinalSet, setAcceptedFinalSet] = useState<Set<string>>(new Set());

  // FG Line, Dispatched, Mobile Home & QC Alert Resolution States
  const [fgSearch, setFgSearch] = useState<string>('');
  const [dispatchedSearch, setDispatchedSearch] = useState<string>('');
  const [mobileHomeSearch, setMobileHomeSearch] = useState<string>('');
  const [assemblyLineSearch, setAssemblyLineSearch] = useState<string>('');
  const [resolvingQCAlert, setResolvingQCAlert] = useState<ReworkRecord | null>(null);
  const [qcFixActionText, setQcFixActionText] = useState<string>('');
  const [qcFixNotesText, setQcFixNotesText] = useState<string>('');
  const [prodDrilldown, setProdDrilldown] = useState<{
    title: string;
    subtitle: string;
    items: {
      jobCardNo: string;
      productName: string;
      line: string;
      stageName: string;
      operator: string;
      date: string;
      extra: string;
    }[];
  } | null>(null);
  const [isSubmittingQCFix, setIsSubmittingQCFix] = useState<boolean>(false);

  // Selection state for multiple records print
  const [selectedPanelIds, setSelectedPanelIds] = useState<Set<string>>(new Set());
  const [reportsSelectedIds, setReportsSelectedIds] = useState<Set<string>>(new Set());

  // Modals
  const [isScannerOpen, setIsScannerOpen] = useState<boolean>(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [pendingWizardJcNo, setPendingWizardJcNo] = useState<string | null>(null);
  const [isWizardOpen, setIsWizardOpen] = useState<boolean>(false);
  const [selectedWizardJobCard, setSelectedWizardJobCard] = useState<JobCard | null>(null);
  const [selectedWizardStages, setSelectedWizardStages] = useState<StageLog[]>([]);

  const [isStickerModalOpen, setIsStickerModalOpen] = useState<boolean>(false);
  const [selectedStickerJobCard, setSelectedStickerJobCard] = useState<JobCard | null>(null);

  // Individual Panel Report Modal
  const [isReportModalOpen, setIsReportModalOpen] = useState<boolean>(false);
  const [selectedReportJobCard, setSelectedReportJobCard] = useState<JobCard | null>(null);

  // Batch Report Modal
  const [isBatchReportModalOpen, setIsBatchReportModalOpen] = useState<boolean>(false);
  const [batchReportCards, setBatchReportCards] = useState<JobCard[]>([]);

  // Add Assembly Line Modal
  const [isAddLineModalOpen, setIsAddLineModalOpen] = useState<boolean>(false);

  // Backup & JSON Import/Export Modal
  const [isImportExportModalOpen, setIsImportExportModalOpen] = useState<boolean>(false);
  const [importExportTab, setImportExportTab] = useState<'export' | 'import'>('export');

  // Reports Tab Filters
  const [reportsFilterLine, setReportsFilterLine] = useState<string>('all');
  const [reportsFilterStatus, setReportsFilterStatus] = useState<string>('all');
  const [reportsSearch, setReportsSearch] = useState<string>('');

  const [isAddReworkModalOpen, setIsAddReworkModalOpen] = useState<boolean>(false);
  const [reworkFormJc, setReworkFormJc] = useState<string>('');
  const [reworkFormProcess, setReworkFormProcess] = useState<string>('Testing');
  const [reworkFormReason, setReworkFormReason] = useState<string>('');
  const [reworkFormSupervisor, setReworkFormSupervisor] = useState<string>('Amit Verma');

  // Job Card Creation Form State
  const [formJcNo, setFormJcNo] = useState<string>(() => {
    const now = new Date();
    const yy = String(now.getFullYear()).slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    return `SE${yy}${mm}${String(Date.now()).slice(-4)}`;
  });
  const [formCustCode, setFormCustCode] = useState<string>('CUST-050');
  const [formDate, setFormDate] = useState<string>(() => formatLocalDate());
  const [formLotQty, setFormLotQty] = useState<number>(1);
  const [formProductName, setFormProductName] = useState<string>('800 KVAR APFC Panel');
  const [formPanelType, setFormPanelType] = useState<string>('Indoor');
  const [formLine, setFormLine] = useState<string>('Assembly Line 1');
  const [formStartDate, setFormStartDate] = useState<string>(() => formatLocalDate());
  const [formEndDate, setFormEndDate] = useState<string>('');
  const [formPpcName, setFormPpcName] = useState<string>('Rajesh Sharma');
  const [formSupName, setFormSupName] = useState<string>('Amit Verma');

  // Load all data with optional silent background refresh
  const loadAllData = useCallback(async (isSilent = false) => {
    if (!isSilent) setIsLoading(true);
    try {
      const activeStart = isProdCustomDate ? prodStartDate : undefined;
      const activeEnd = isProdCustomDate ? prodEndDate : undefined;
      await stageLogService.autoPauseTimersAt7PM();
      const [cards, lines, reworks, audits, analytics, qcRes, qcAlerts] = await Promise.all([
        jobCardService.getAllJobCards(),
        assemblyLineService.getAll(),
        reworkService.getAllReworkLogs(),
        auditService.getAuditLogs(50),
        analyticsService.getDashboardAnalytics(isProdCustomDate ? 'custom' : prodPeriod, activeStart, activeEnd),
        supabaseQC.from('qc_records').select('job_card_no, serial_no, stage, status').eq('stage', 'Final QC').eq('status', 'Accepted'),
        qcService.getActiveProductionQCAlerts(),
      ]);
      setJobCards(cards);
      setAssemblyLines(lines);
      setReworkLogs(reworks);
      setAuditLogs(audits);
      setAnalyticsData(analytics);
      setActiveQCAlerts(qcAlerts);

      const finalAccSet = new Set(
        (qcRes.data || []).flatMap((r: any) => [r.job_card_no, r.serial_no].filter(Boolean))
      );
      setAcceptedFinalSet(finalAccSet);
      const readyCnt = cards.filter(
        (c) => c.current_stage_idx >= 7 && c.status !== 'dispatched' && !finalAccSet.has(c.job_card_no)
      ).length;
      setQcReadyCount(readyCnt);
    } catch (e) {
      console.error('Failed to load application data', e);
    } finally {
      if (!isSilent) setIsLoading(false);
    }
  }, [prodPeriod, prodStartDate, prodEndDate, isProdCustomDate]);

  // Initial load
  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  // Real-time synchronization across devices (Laptop & Mobile):
  // 1) 3-second silent background poller ensures instant updates without refreshing page
  // 2) Supabase Realtime WebSocket subscription for live push
  useEffect(() => {
    const timer = setInterval(() => {
      loadAllData(true);
    }, 3000);

    const channel = supabase
      .channel('synchro-floor-sync')
      .on('postgres_changes', { event: '*', schema: 'synchro_production_tracking', table: 'job_cards' }, () => {
        loadAllData(true);
      })
      .on('postgres_changes', { event: '*', schema: 'synchro_production_tracking', table: 'stage_logs' }, () => {
        loadAllData(true);
      })
      .on('postgres_changes', { event: '*', schema: 'synchro_production_tracking', table: 'approval_requests' }, () => {
        loadAllData(true);
      })
      .on('postgres_changes', { event: '*', schema: 'synchro_qc_app', table: 'reworks' }, () => {
        loadAllData(true);
      })
      .subscribe();

    return () => {
      clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [loadAllData]);

  // Default Phone (< 768px) users to the Apple iOS Glassmorphic Home Grid on entry
  useEffect(() => {
    if (isLoggedIn && !hasAutoMobileHomeRef.current && typeof window !== 'undefined' && window.innerWidth < 768) {
      hasAutoMobileHomeRef.current = true;
      if (portalMode === 'production' && activeTab === 'dashboard') {
        setActiveTab('mobile-home');
      }
    }
  }, [isLoggedIn, portalMode, activeTab]);

  // Fitter Role Access Restriction:
  // If a fitter logs in without admin dashboard approval, redirect them directly to Assembly Lines
  // Also redirect fitters away from qr-generator (only supervisors & admins create job cards)
  useEffect(() => {
    if (currentUser?.role === 'fitter') {
      if (!canView('dashboard') && activeTab === 'dashboard') {
        setActiveTab('assembly-lines');
      }
      if (activeTab === 'qr-generator') {
        setActiveTab('assembly-lines');
      }
    } else if (currentUser?.role === 'qr_supervisor') {
      if (activeTab !== 'mobile-home' && !canView(activeTab)) {
        setActiveTab('qr-generator');
      }
    }
  }, [currentUser, activeTab, canView]);

  // Keep Job Card creation form default line synced with active lines
  useEffect(() => {
    const activeNames = assemblyLines.filter((l) => l.is_active).map((l) => l.name);
    if (activeNames.length > 0 && !activeNames.includes(formLine)) {
      setFormLine(activeNames[0]);
    }
  }, [assemblyLines, formLine]);

  // Open Stage Wizard for a panel
  const handleOpenWizard = async (jobCardNo: string) => {
    try {
      const res = await jobCardService.getJobCardWithStages(jobCardNo);
      if (res) {
        setSelectedWizardJobCard(res.jobCard);
        setSelectedWizardStages(res.stages);
        setIsWizardOpen(true);
      }
    } catch (e) {
      console.error('Error opening stage wizard:', e);
    }
  };

  // Live refresh callback for FastStageWizardModal: updates both dashboard AND active wizard stage list
  const handleRefreshWizardAndData = useCallback(async () => {
    await loadAllData(true);
    if (selectedWizardJobCard) {
      try {
        const latest = await jobCardService.getJobCardWithStages(selectedWizardJobCard.job_card_no);
        if (latest) {
          setSelectedWizardJobCard(latest.jobCard);
          setSelectedWizardStages(latest.stages);
        }
      } catch (e) {
        console.error('Error refreshing open wizard stages:', e);
      }
    }
  }, [loadAllData, selectedWizardJobCard]);

  // Automatically ensure login modal is closed when user is authenticated, and open any pending scanned wizard
  useEffect(() => {
    if (isLoggedIn) {
      setIsLoginModalOpen(false);
      if (pendingWizardJcNo) {
        const jc = pendingWizardJcNo;
        setPendingWizardJcNo(null);
        setTimeout(() => {
          handleOpenWizard(jc);
        }, 300);
      }
    }
  }, [isLoggedIn, pendingWizardJcNo]);

  // Open QR Sticker Modal
  const handleOpenSticker = (card: JobCard) => {
    setSelectedStickerJobCard(card);
    setIsStickerModalOpen(true);
  };

  // Open Individual Panel Report
  const handleOpenPanelReport = (card: JobCard) => {
    setSelectedReportJobCard(card);
    setIsReportModalOpen(true);
  };

  // Toggle Panel Selection for Batch Print
  const handleToggleSelectPanel = (id: string) => {
    const next = new Set(selectedPanelIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedPanelIds(next);
  };

  // Select / Deselect All Panels
  const handleToggleSelectAll = (visibleCards: JobCard[]) => {
    if (selectedPanelIds.size === visibleCards.length && visibleCards.length > 0) {
      setSelectedPanelIds(new Set());
    } else {
      setSelectedPanelIds(new Set(visibleCards.map((c) => c.id)));
    }
  };

  const handleToggleReportSelectPanel = (id: string) => {
    const next = new Set(reportsSelectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setReportsSelectedIds(next);
  };

  const handleToggleReportSelectAll = (visibleCards: JobCard[]) => {
    if (reportsSelectedIds.size === visibleCards.length && visibleCards.length > 0) {
      setReportsSelectedIds(new Set());
    } else {
      setReportsSelectedIds(new Set(visibleCards.map((c) => c.id)));
    }
  };

  // Trigger Batch Print
  const handleOpenBatchReport = (panelsToPrint?: JobCard[]) => {
    const list = panelsToPrint || jobCards.filter((c) => selectedPanelIds.has(c.id));
    if (list.length === 0) {
      alert('Please select at least one panel record to print.');
      return;
    }
    setBatchReportCards(list);
    setIsBatchReportModalOpen(true);
  };

  // Handle Scan QR from Camera or Manual Input
  const handleScanResult = async (decodedText: string) => {
    if (!decodedText) return;
    let clean = decodedText.trim();

    // 1. Cleanly parse Serial Number from URL or query
    if (clean.includes('/track/')) {
      const parts = clean.split('/track/');
      clean = parts[parts.length - 1].split('?')[0].split('#')[0].replace(/\/+$/, '').trim();
    } else if (clean.includes('jc=')) {
      const match = clean.match(/jc=([^&/?#]+)/);
      if (match) clean = match[1].trim();
    }
    clean = decodeURIComponent(clean).trim();

    // 2. Look in memory first
    let targetJc = jobCards.find((j) => j.job_card_no.toLowerCase() === clean.toLowerCase())?.job_card_no;

    // 3. Fallback: Query database directly so we NEVER fail on freshly created or remote records
    if (!targetJc) {
      try {
        const direct = await jobCardService.getJobCardWithStages(clean);
        if (direct && direct.jobCard) {
          targetJc = direct.jobCard.job_card_no;
        }
      } catch (err) {
        console.error('Error looking up scanned job card in database:', err);
      }
    }

    if (targetJc) {
      if (!isLoggedIn) {
        setPendingWizardJcNo(targetJc);
        setIsLoginModalOpen(true);
      } else {
        handleOpenWizard(targetJc);
      }
    } else {
      alert(`Scanned Job Card "${clean}" not found in current database. Please verify the serial number.`);
    }
  };

  // Create New Job Card
  const handleCreateJobCard = async (e: React.FormEvent) => {
    e.preventDefault();

    // Only Supervisors, PPC (when permitted) and Admins can create Job Cards & QR codes
    if (isFitter || !canCreateJobCard) {
      alert('Only authorized Supervisors, PPC, and Administrators can create Job Cards and generate QR codes.');
      return;
    }

    // Respect Admin "Require Admin Approval" toggle when enabled
    const needsApproval = !isAdmin && requiresApproval();
    if (needsApproval) {
      try {
        await approvalService.createRequest({
          request_type: 'job_card_create',
          job_card_no: formJcNo.trim(),
          panel_name: formProductName.trim(),
          requester_name: currentUser?.full_name || formSupName.trim() || formPpcName,
          requester_role: currentUser?.role || 'supervisor',
          requester_id: currentUser?.id,
          action_payload: {
            job_card_no: formJcNo.trim(),
            customer_code: formCustCode.trim(),
            date: formDate,
            lot_qty: Number(formLotQty) || 1,
            product_name: formProductName.trim(),
            panel_type: formPanelType,
            assembly_line: formLine,
            current_stage: PRODUCTION_STAGES[0].name,
            current_stage_idx: 0,
            status: 'in_progress',
            production_start_date: formStartDate,
            production_end_date: formEndDate || null,
            ppc_name: formPpcName.trim(),
            supervisor_name: formSupName.trim(),
          },
        });

        alert(`✓ Job Card "${formJcNo.trim()}" submitted for Admin Manager Approval! Changes will launch once approved in the Admin Portal.`);
        setFormJcNo(`SE26090${Math.floor(400 + Math.random() * 100)}`);
        await loadAllData();
      } catch (err: any) {
        alert(`Error submitting job card: ${err.message}`);
      }
      return;
    }

    try {
      const newCard = await jobCardService.createJobCard({
        job_card_no: formJcNo.trim(),
        customer_code: formCustCode.trim(),
        date: formDate,
        lot_qty: Number(formLotQty) || 1,
        product_name: formProductName.trim(),
        panel_type: formPanelType,
        assembly_line: formLine,
        current_stage: PRODUCTION_STAGES[0].name,
        status: 'in_progress',
        production_start_date: formStartDate,
        production_end_date: formEndDate || null,
        ppc_name: formPpcName.trim(),
        supervisor_name: formSupName.trim(),
      });

      await auditService.logAudit({
        job_card_no: newCard.job_card_no,
        action: 'Created Job Card & QR Code',
        actor_name: currentUser?.full_name || formSupName.trim() || formPpcName,
        actor_role: currentUser?.role || 'supervisor',
        details: `Line: ${newCard.assemblyLine} | Product: ${newCard.product_name}`,
      });

      await loadAllData();
      handleOpenSticker(newCard);
      // Generate next random JC No
      setFormJcNo(`SE26090${Math.floor(400 + Math.random() * 100)}`);
    } catch (err: any) {
      alert(`Error creating job card: ${err.message || 'Already exists'}`);
    }
  };

  // Delete Job Card
  const handleDeleteJobCard = async (card: JobCard) => {
    if (!isAdmin) {
      alert('Only the System Administrator is authorized to delete production records.');
      return;
    }
    if (confirm(`Delete Job Card ${card.job_card_no}? This will also delete all stage logs.`)) {
      try {
        await jobCardService.deleteJobCard(card.id);
        await auditService.logAudit({
          job_card_no: card.job_card_no,
          action: 'Deleted Job Card',
          actor_name: currentUser?.full_name || 'Admin',
          actor_role: currentUser?.role || 'admin',
          details: `Panel: ${card.product_name}`,
        });
        loadAllData();
      } catch (e) {
        console.error('Delete error', e);
      }
    }
  };

  // Save Rework Log
  const handleSaveRework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canLogRework) {
      alert('Your account does not have permission to log rework defects.');
      return;
    }
    const jc = jobCards.find((j) => j.job_card_no === reworkFormJc);

    // Manager approval check: respects Admin toggle
    if (!isAdmin && requiresApproval()) {
      try {
        await approvalService.createRequest({
          request_type: 'rework_log',
          job_card_no: reworkFormJc,
          panel_name: jc?.product_name || 'Electrical Panel',
          stage_name: reworkFormProcess,
          requester_name: currentUser?.full_name || reworkFormSupervisor,
          requester_role: currentUser?.role || 'supervisor',
          requester_id: currentUser?.id,
          action_payload: {
            job_card_no: reworkFormJc,
            product_name: jc?.product_name || 'APFC Panel',
            assembly_line: jc?.assemblyLine || 'Assembly Line 1',
            process_name: reworkFormProcess,
            reason: reworkFormReason,
            supervisor_name: reworkFormSupervisor,
          },
        });

        alert(`✓ Rework defect submitted for Admin Manager Approval! Once approved, it will be added to the register.`);
        setIsAddReworkModalOpen(false);
        setReworkFormReason('');
        await loadAllData();
      } catch (err: any) {
        alert(`Error submitting rework log: ${err.message}`);
      }
      return;
    }

    try {
      await reworkService.createReworkLog({
        job_card_no: reworkFormJc,
        product_name: jc?.product_name || 'APFC Panel',
        assembly_line: jc?.assemblyLine || 'Assembly Line 1',
        process_name: reworkFormProcess,
        reason: reworkFormReason,
        supervisor_name: reworkFormSupervisor,
      });

      await auditService.logAudit({
        job_card_no: reworkFormJc,
        action: 'Logged Rework / Rejection',
        actor_name: currentUser?.full_name || reworkFormSupervisor,
        actor_role: currentUser?.role || 'supervisor',
        details: `Process: ${reworkFormProcess} | Reason: ${reworkFormReason}`,
      });

      setIsAddReworkModalOpen(false);
      setReworkFormReason('');
      loadAllData();
    } catch (e) {
      console.error('Failed to save rework', e);
    }
  };

  // Derived Collections: Active Floor vs FG Line vs Dispatched + QC Alert Mapping
  const activeFloorPanels = jobCards.filter((jc) => jc.status !== 'completed' && jc.status !== 'dispatched');
  const fgPanels = jobCards.filter((jc) => jc.status === 'completed');
  const dispatchedPanels = jobCards.filter((jc) => jc.status === 'dispatched');

  const qcAlertMap = new Map<string, ReworkRecord>();
  activeQCAlerts.forEach((rw) => {
    const key = rw.job_card_no || '';
    if (!key) return;
    const existing = qcAlertMap.get(key);
    if (!existing || (existing.floor_status === 'sent_to_qc' && rw.floor_status === 'qc_alert')) {
      qcAlertMap.set(key, rw);
    }
  });

  const handleMarkPanelDispatched = async (card: JobCard) => {
    const openAlert = qcAlertMap.get(card.job_card_no);
    if (openAlert) {
      const overrideOpen = confirm(
        `⚠️ WARNING: Panel ${card.job_card_no} still has an unresolved QC ${openAlert.defect_type} alert ("${openAlert.reason}").\n\nAre you sure you want to dispatch this panel anyway?`
      );
      if (!overrideOpen) return;
    } else if (!confirm(`Confirm gate pass & final dispatch handover for ${card.job_card_no} (${card.product_name})?`)) {
      return;
    }
    try {
      await jobCardService.markPanelDispatched(card.id);
      await auditService.logAudit({
        job_card_no: card.job_card_no,
        action: 'Dispatched Panel from FG Line',
        actor_name: currentUser?.full_name || currentUser?.username || 'Supervisor',
        actor_role: currentUser?.role || 'supervisor',
        details: `Transferred ${card.product_name} (Lot: ${card.lot_qty || 1}) from FG Line to Dispatched Panels`,
      });
      await loadAllData();
    } catch (err: any) {
      alert('Failed to dispatch panel: ' + err.message);
    }
  };

  const handleOpenResolveQCAlert = (rw: ReworkRecord) => {
    setResolvingQCAlert(rw);
    setQcFixActionText(rw.action_taken || '');
    setQcFixNotesText(rw.floor_notes || '');
  };

  const handleSubmitQCFix = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingQCAlert || !qcFixActionText.trim()) return;
    setIsSubmittingQCFix(true);
    try {
      const actorName = currentUser?.full_name || currentUser?.username || 'Production Team';
      await qcService.markProductionCorrectedAndSendToQC(resolvingQCAlert.id, {
        fixedBy: actorName,
        actionTaken: qcFixActionText.trim(),
        notes: qcFixNotesText.trim(),
      });
      await auditService.logAudit({
        job_card_no: resolvingQCAlert.job_card_no || resolvingQCAlert.item_name,
        action: 'Production Fixed QC Alert & Sent to QC',
        actor_name: actorName,
        actor_role: currentUser?.role || 'fitter',
        details: `Defect: ${resolvingQCAlert.reason} | Correction: ${qcFixActionText.trim()}`,
      });
      setResolvingQCAlert(null);
      setQcFixActionText('');
      setQcFixNotesText('');
      await loadAllData();
    } catch (err: any) {
      alert('Error sending correction to QC: ' + err.message);
    } finally {
      setIsSubmittingQCFix(false);
    }
  };

  const matchesProdPeriod = (raw?: string | null): boolean => {
    if (!isProdCustomDate && prodPeriod === 'all') return true;
    if (!raw) return false;
    let d = raw.slice(0, 10);
    if (raw.includes('T')) {
      const parsed = new Date(raw);
      if (!Number.isNaN(parsed.getTime())) d = formatLocalDate(parsed);
    }
    if (!d) return false;
    if (isProdCustomDate) {
      if (prodStartDate && d < prodStartDate) return false;
      if (prodEndDate && d > prodEndDate) return false;
      return true;
    }
    if (prodPeriod === 'today') {
      return d === formatLocalDate();
    }
    if (prodPeriod === '7d' || prodPeriod === '30d' || prodPeriod === '90d') {
      const days = prodPeriod === '7d' ? 7 : prodPeriod === '30d' ? 30 : 90;
      return d >= formatLocalDateDaysAgo(days);
    }
    return true;
  };

  const periodStageCardIds = new Set<string>(
    (analyticsData?.stageLogs || []).map((s) => s.job_card_id).filter(Boolean)
  );

  const periodJobCards = jobCards.filter(
    (jc) =>
      periodStageCardIds.has(jc.id) ||
      matchesProdPeriod(jc.date) ||
      matchesProdPeriod(jc.production_start_date) ||
      matchesProdPeriod(jc.production_end_date)
  );
  const periodActiveFloor = periodJobCards.filter((jc) => jc.status !== 'completed' && jc.status !== 'dispatched');
  const periodFG = periodJobCards.filter((jc) => jc.status === 'completed');
  const periodDispatched = periodJobCards.filter((jc) => jc.status === 'dispatched');
  const periodReworkLogs = reworkLogs.filter((rw) => matchesProdPeriod(rw.created_at));
  const periodAuditLogs = auditLogs.filter((log) => matchesProdPeriod(log.timestamp));

  // Filter panels for dashboard table
  const filteredPanels = periodJobCards.filter((jc) => {
    const q = searchFilter.toLowerCase();
    return (
      jc.job_card_no.toLowerCase().includes(q) ||
      jc.product_name.toLowerCase().includes(q) ||
      (jc.assemblyLine || jc.assembly_line || '').toLowerCase().includes(q) ||
      jc.current_stage.toLowerCase().includes(q)
    );
  });

  // 1. If animations are enabled and opening splash is active, render ONLY the Opening Splash Screen
  if (animationsEnabled && showSplash) {
    return (
      <OpeningSplashAnimation
        onFinish={() => {
          setShowSplash(false);
        }}
      />
    );
  }

  // 2. If not logged in, render the dedicated Operations Portal Gateway Screen
  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex flex-col antialiased text-slate-800">
        {/* Post-Login Welcome Celebration Animation with Name & Pun/Quote */}
        {welcomeModalData && (
          <WelcomeCelebrationModal
            user={welcomeModalData.user}
            mode={welcomeModalData.mode}
            quote={welcomeModalData.quote}
            onFinish={dismissWelcomeModal}
          />
        )}

        {/* Dedicated Operations Portal Gateway Screen matching user design */}
        <OperationsPortalGateway
          onClose={() => setIsLoginModalOpen(false)}
          onSuccess={() => {
            setIsLoginModalOpen(false);
            loadAllData();
          }}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col antialiased text-slate-900">
      {/* 0.1 Post-Login Welcome Celebration Animation with Name & Pun/Quote */}
      {welcomeModalData && (
        <WelcomeCelebrationModal
          user={welcomeModalData.user}
          mode={welcomeModalData.mode}
          quote={welcomeModalData.quote}
          onFinish={dismissWelcomeModal}
        />
      )}

      {/* Underlying Web Application (Hidden during print so only printable modals render) */}
      <div className="print:hidden flex flex-col flex-1">
        {/* Top Navbar */}
        <Navbar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          openScanner={() => setIsScannerOpen(true)}
          openLoginModal={() => setIsLoginModalOpen(true)}
          openImportExportModal={() => {
            setImportExportTab('export');
            setIsImportExportModalOpen(true);
          }}
          qcReadyCount={qcReadyCount}
          qcAlertCount={activeQCAlerts.filter((rw) => rw.floor_status === 'qc_alert').length}
          fgCount={fgPanels.length}
          dispatchedCount={dispatchedPanels.length}
        />

        {/* Welcome Toast Notification Banner */}
        {welcomeBanner && (
          <div className="bg-gradient-to-r from-blue-700 via-indigo-600 to-cyan-600 text-white px-4 py-2.5 shadow-md flex items-center justify-between animate-in slide-in-from-top-2 duration-300">
            <div className="flex items-center space-x-2.5 text-xs sm:text-sm font-semibold">
              <Zap className="w-4 h-4 text-amber-300 fill-amber-300 animate-pulse" />
              <span>{welcomeBanner}</span>
            </div>
            <button
              onClick={dismissWelcomeBanner}
              className="p-1 text-white/80 hover:text-white hover:bg-white/20 rounded-lg transition"
              aria-label="Dismiss banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Main Container */}
        <main className="flex-1 w-full max-w-full px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 md:pb-6 overflow-y-auto">
        {portalMode === 'qc' ? (
          <QCManagementView />
        ) : activeTab !== 'mobile-home' && !isAdmin && !canView(activeTab) ? (
          <div className="bg-white border border-slate-200 rounded-3xl p-8 sm:p-12 text-center max-w-lg mx-auto shadow-sm space-y-4 my-8">
            <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto border border-amber-200 shadow-sm">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">Access Restricted</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              You do not have permission to view the <strong className="text-slate-800 capitalize">{activeTab.replace('-', ' ')}</strong> module. Access permissions are strictly managed by the System Administrator in the Enterprise Admin Portal.
            </p>
            {!isLoggedIn ? (
              <button
                onClick={() => setIsLoginModalOpen(true)}
                className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-xl text-xs font-bold shadow transition"
              >
                Staff Login
              </button>
            ) : (
              <div className="text-[11px] text-slate-400">
                Logged in as <span className="font-semibold text-slate-600">{currentUser?.full_name}</span> ({currentUser?.role})
              </div>
            )}
          </div>
        ) : (
          <>
        {/* ================= MOBILE APPLE iOS FROSTED HOME GRID ================= */}
        {activeTab === 'mobile-home' && (() => {
          const hour = new Date().getHours();
          const greetingText = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';
          const firstName = (currentUser?.full_name || currentUser?.username || 'Operator').split(' ')[0];
          const quickMatches =
            mobileHomeSearch.trim().length >= 2
              ? jobCards
                  .filter(
                    (jc) =>
                      jc.job_card_no.toLowerCase().includes(mobileHomeSearch.toLowerCase()) ||
                      jc.product_name.toLowerCase().includes(mobileHomeSearch.toLowerCase()) ||
                      (jc.customer_code || '').toLowerCase().includes(mobileHomeSearch.toLowerCase())
                  )
                  .slice(0, 5)
              : [];

          const mobileApps = [
            { id: 'dashboard', label: 'Dashboard', icon: BarChart3, color: 'bg-[#0A84FF]', allowed: isAdmin || canView('dashboard') },
            { id: 'master-dashboard', label: 'Master Bus', icon: Cpu, color: 'bg-gradient-to-br from-amber-500 to-blue-600', allowed: isAdmin || canView('master-dashboard') },
            { id: 'assembly-lines', label: 'Assembly', icon: Layers, color: 'bg-[#30D158]', badge: activeFloorPanels.length, allowed: isAdmin || canView('assembly-lines') },
            { id: 'fg-line', label: 'FG Line', icon: PackageCheck, color: 'bg-teal-500', badge: fgPanels.length, allowed: isAdmin || canView('fg-line') },
            { id: 'dispatched-panels', label: 'Dispatched', icon: Truck, color: 'bg-indigo-500', badge: dispatchedPanels.length, allowed: isAdmin || canView('dispatched-panels') },
            { id: 'rework-register', label: 'QC Alerts', icon: Bell, color: 'bg-[#FF453A]', alertBadge: activeQCAlerts.filter((a) => a.floor_status === 'qc_alert').length, allowed: isAdmin || canView('rework-register') },
            { id: 'qr-generator', label: 'Job & QR', icon: QrCode, color: 'bg-sky-500', allowed: isAdmin || canView('qr-generator') },
            { id: 'qc-switch', label: 'QC Mode', icon: Microscope, color: 'bg-purple-500', badge: qcReadyCount, allowed: canViewQC },
            { id: 'reports', label: 'Reports', icon: FileText, color: 'bg-[#FF9F0A]', allowed: isAdmin || canView('reports') },
            { id: 'team-performance', label: 'Team KPI', icon: Users, color: 'bg-cyan-600', allowed: isAdmin || canView('team-performance') },
            { id: 'audit-trail', label: 'Audit Trail', icon: ShieldCheck, color: 'bg-emerald-600', allowed: isAdmin || canView('audit-trail') },
            { id: 'admin-portal', label: 'Admin', icon: Settings, color: 'bg-slate-700', allowed: isAdmin },
          ].filter((app) => app.allowed);

          return (
            <section className="space-y-4 pb-6 animate-in fade-in">
              {/* Desktop helper card if resized wider while on mobile-home */}
              <div className="hidden md:flex ios-glass-card rounded-3xl p-6 items-center justify-between">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">Mobile Apple Glass Home</h2>
                  <p className="text-xs text-slate-600">You are viewing in laptop/desktop width.</p>
                </div>
                <button
                  onClick={() => setActiveTab(canView('dashboard') ? 'dashboard' : 'assembly-lines')}
                  className="bg-[#0A84FF] text-white px-4 py-2 rounded-2xl text-xs font-bold shadow"
                >
                  Open Desktop Workspace →
                </button>
              </div>

              {/* iOS Greeting Header */}
              <div className="ios-glass-card rounded-3xl p-4 flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
                    Hello, {firstName} 👋
                  </h2>
                  <p className="text-xs text-slate-600 font-medium mt-0.5">
                    {greetingText} • <span className="capitalize">{currentUser?.role?.replace('_', ' ') || 'Staff'}</span>
                  </p>
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    onClick={toggleTheme}
                    className="w-10 h-10 rounded-2xl ios-glass-card flex items-center justify-center text-slate-800 active:scale-95 transition"
                    title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                  >
                    {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
                  </button>
                  <button
                    onClick={() => setActiveTab('rework-register')}
                    className="relative w-10 h-10 rounded-2xl ios-glass-card flex items-center justify-center text-slate-800 active:scale-95 transition"
                    title="QC Alerts & Rework"
                  >
                    <Bell className="w-4 h-4" />
                    {activeQCAlerts.length > 0 && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#FF453A] text-white text-[9px] font-extrabold flex items-center justify-center animate-pulse">
                        {activeQCAlerts.length}
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* Frosted Search Pill */}
              <div className="ios-glass-card rounded-2xl px-3.5 py-2.5 flex items-center space-x-2.5">
                <Search className="w-4 h-4 text-slate-500 shrink-0" />
                <input
                  type="text"
                  placeholder="Search panel number, name, customer..."
                  value={mobileHomeSearch}
                  onChange={(e) => setMobileHomeSearch(e.target.value)}
                  className="ios-transparent-input w-full bg-transparent text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:outline-none border-none"
                />
                {mobileHomeSearch && (
                  <button onClick={() => setMobileHomeSearch('')} className="text-slate-400 hover:text-slate-700">
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Quick Instant Search Hits */}
              {quickMatches.length > 0 && (
                <div className="ios-glass-card rounded-2xl p-3 space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 px-1">
                    Instant Panel Results
                  </p>
                  {quickMatches.map((jc) => (
                    <button
                      key={jc.id}
                      onClick={() => handleOpenWizard(jc.job_card_no)}
                      className="ios-glass-card w-full text-left p-2.5 rounded-xl flex items-center justify-between gap-2 transition"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-extrabold text-xs text-blue-600">{jc.job_card_no}</span>
                        <p className="text-xs font-bold text-slate-900 truncate">{jc.product_name}</p>
                        <p className="text-[10px] text-slate-500">{jc.current_stage}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {/* Live QC Alert Notification Tile if Pending */}
              {activeQCAlerts.length > 0 && (
                <button
                  onClick={() => setActiveTab('rework-register')}
                  className="w-full text-left ios-glass-card rounded-2xl p-3.5 border border-rose-300/80 flex items-center justify-between gap-3 active:scale-[0.99] transition"
                >
                  <div className="flex items-center space-x-3">
                    <div className="w-9 h-9 rounded-xl bg-[#FF453A] text-white flex items-center justify-center shrink-0 shadow">
                      <AlertTriangle className="w-4 h-4 animate-pulse" />
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-rose-700">
                        {activeQCAlerts.length} QC Rework Alert{activeQCAlerts.length > 1 ? 's' : ''} Active
                      </p>
                      <p className="text-[11px] text-slate-600">Tap to review defects &amp; send fixes back to QC</p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-rose-600 shrink-0" />
                </button>
              )}

              {/* 3x3 Frosted Apple iOS App Icon Grid */}
              <div className="ios-glass-card rounded-3xl p-4">
                <div className="grid grid-cols-3 gap-3">
                  {mobileApps.map((app) => {
                    const AppIcon = app.icon;
                    return (
                      <button
                        key={app.id}
                        onClick={() => {
                          if (app.id === 'qc-switch') {
                            setPortalMode('qc');
                          } else {
                            setActiveTab(app.id);
                          }
                        }}
                        className="ios-glass-tile relative flex flex-col items-center justify-center p-3 rounded-2xl border border-white/40 shadow-xs active:scale-95 transition"
                      >
                        <div className={`w-11 h-11 rounded-2xl ${app.color} text-white flex items-center justify-center shadow-md mb-2`}>
                          <AppIcon className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-bold text-slate-900 tracking-tight">{app.label}</span>
                        {app.alertBadge !== undefined && app.alertBadge > 0 && (
                          <span className="absolute top-1.5 right-1.5 bg-[#FF453A] text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded-full shadow animate-pulse">
                            {app.alertBadge}
                          </span>
                        )}
                        {app.badge !== undefined && app.badge > 0 && (
                          <span className="absolute top-1.5 right-1.5 bg-[#0A84FF] text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full shadow">
                            {app.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Glassmorphic Status Summary Tiles (Mockup Card Examples) */}
              <div className="grid grid-cols-2 gap-3">
                <div
                  onClick={() => setActiveTab('assembly-lines')}
                  className="ios-glass-card rounded-2xl p-3.5 cursor-pointer active:scale-95 transition"
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Active Floor</p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-2xl font-extrabold text-slate-900">{activeFloorPanels.length}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                      Live
                    </span>
                  </div>
                </div>

                <div
                  onClick={() => setActiveTab('fg-line')}
                  className="ios-glass-card rounded-2xl p-3.5 cursor-pointer active:scale-95 transition"
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">FG Line Ready</p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-2xl font-extrabold text-emerald-600">{fgPanels.length}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                      Ship: {dispatchedPanels.length}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          );
        })()}

        {/* ================= GLOBAL PRODUCTION PERIOD BAR (ALL PRODUCTION TABS) ================= */}
        {activeTab !== 'mobile-home' && activeTab !== 'master-dashboard' && activeTab !== 'admin-portal' && (
          <div className="bg-white rounded-2xl p-3 sm:p-4 shadow-sm border border-slate-200/90 flex flex-wrap items-center justify-between gap-3 mb-4 sm:mb-5 print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              <div className="p-1.5 bg-blue-50 text-blue-700 rounded-lg flex items-center space-x-1.5">
                <Calendar className="w-4 h-4" />
                <span className="text-xs font-bold uppercase tracking-wider">Production Period:</span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {[
                  { id: 'all', label: 'All Time' },
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: 'Last 7 Days' },
                  { id: '30d', label: 'Last 30 Days' },
                  { id: '90d', label: 'Last 90 Days' },
                  { id: 'custom', label: 'Specific Dates' },
                ].map((btn) => (
                  <button
                    key={btn.id}
                    onClick={() => {
                      if (btn.id === 'custom') {
                        setIsProdCustomDate(true);
                        setProdPeriod('custom');
                      } else {
                        setIsProdCustomDate(false);
                        setProdPeriod(btn.id);
                      }
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition ${
                      (btn.id === 'custom' && isProdCustomDate) || (!isProdCustomDate && prodPeriod === btn.id)
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>

            {isProdCustomDate && (
              <div className="flex items-center space-x-2 text-xs bg-slate-50 border border-slate-200 rounded-xl p-1.5">
                <span className="text-[11px] font-semibold text-slate-600 uppercase">From:</span>
                <input
                  type="date"
                  value={prodStartDate}
                  onChange={(e) => setProdStartDate(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-800 focus:outline-none focus:border-blue-500 text-xs"
                />
                <span className="text-slate-500 font-bold">to</span>
                <input
                  type="date"
                  value={prodEndDate}
                  onChange={(e) => setProdEndDate(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-800 focus:outline-none focus:border-blue-500 text-xs"
                />
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 0.5: MASTER BUSBAR COMMAND DISPLAY ================= */}
        {activeTab === 'master-dashboard' && (
          <MasterDashboardView
            jobCards={jobCards}
            assemblyLines={assemblyLines}
            activeQCAlerts={activeQCAlerts}
            acceptedFinalSet={acceptedFinalSet}
            onNavigateTab={setActiveTab}
            onOpenPanelWizard={handleOpenWizard}
            onRefreshAll={() => loadAllData(false)}
          />
        )}

        {/* ================= TAB 1: DASHBOARD ================= */}
        {activeTab === 'dashboard' && (
          <section className="space-y-4 sm:space-y-6">
            {/* Delay Bottleneck Banner */}
            {analyticsData && analyticsData.delayedCount > 0 && (
              <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-2xl shadow-xs border border-amber-200 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
                    <AlertTriangle className="w-5 h-5 animate-pulse" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900">
                      Shop Floor Bottleneck Warning
                    </h4>
                    <p className="text-xs text-amber-800 mt-0.5">
                      {analyticsData.delayedCount} panel(s) flagged with material, fabrication, busbar or testing delays.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setActiveTab('assembly-lines')}
                  className="text-xs font-bold text-amber-800 hover:text-amber-900 hover:underline flex items-center space-x-1"
                >
                  <span>Investigate Lines</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* KPI Cards Row */}
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
              <div
                onClick={() => setActiveTab('assembly-lines')}
                className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200/90 transition hover:shadow-md cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Active Panels
                  </span>
                  <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                    <Boxes className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-2 flex items-baseline">
                  <span className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                    {activeFloorPanels.length}
                  </span>
                  <span className="ml-2 text-xs text-slate-500">Live On Floor</span>
                </div>
              </div>

              <div
                onClick={() => setActiveTab('dispatched-panels')}
                className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200/90 transition hover:shadow-md cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Dispatched &amp; FG
                  </span>
                  <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                    <Truck className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-1">
                  <div>
                    <span className="text-2xl sm:text-3xl font-extrabold text-emerald-600">
                      {dispatchedPanels.length}
                    </span>
                    <span className="ml-1.5 text-xs text-slate-500">Shipped</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveTab('fg-line');
                    }}
                    className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full hover:bg-emerald-100"
                  >
                    FG: {fgPanels.length} →
                  </button>
                </div>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200/90 transition hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Delayed Panels
                  </span>
                  <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
                    <Clock className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-2 flex items-baseline">
                  <span className="text-2xl sm:text-3xl font-extrabold text-amber-600">
                    {analyticsData?.delayedCount ?? 0}
                  </span>
                  <span className="ml-2 text-xs text-slate-500">Wait Time</span>
                </div>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200/90 transition hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Avg Cycle Time
                  </span>
                  <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                    <Timer className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-2 flex items-baseline">
                  <span className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                    {analyticsData?.avgCycleHours ?? 0}h
                  </span>
                  <span className="ml-2 text-xs text-slate-500">Per Stage</span>
                </div>
              </div>

              <div
                onClick={() => setActiveTab('rework-register')}
                className="col-span-2 sm:col-span-1 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200/90 transition hover:shadow-md cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    QC Alerts &amp; Rework
                  </span>
                  <div className="p-2 bg-rose-50 text-rose-600 rounded-xl">
                    <RotateCcw className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <div>
                    <span className="text-2xl sm:text-3xl font-extrabold text-rose-600">
                      {reworkLogs.length + activeQCAlerts.length}
                    </span>
                    <span className="ml-2 text-xs text-slate-500">Cases</span>
                  </div>
                  {activeQCAlerts.length > 0 && (
                    <span className="text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-full animate-pulse">
                      {activeQCAlerts.length} QC Open
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Dashboard Charts & Lines Grid */}
            {analyticsData && (
              <DashboardCharts
                delayCauses={analyticsData.delayCauses}
                stageVelocity={analyticsData.stageVelocity}
                lineBreakdown={analyticsData.lineBreakdown}
                onSelectLine={(line) => {
                  setSelectedAssemblyLine(line);
                  setActiveTab('assembly-lines');
                }}
                onSelectDelayReason={async (reason) => {
                  try {
                    const sourceStages = analyticsData?.stageLogs;
                    const rows = sourceStages
                      ? sourceStages.filter((s) => s.delay_reason === reason)
                      : (
                          await supabase
                            .from('stage_logs')
                            .select('job_card_id, stage_name, delay_reason, delay_notes, start_date, operator_name')
                            .eq('delay_reason', reason)
                        ).data || [];
                    const jcMap = new Map(jobCards.map((j) => [j.id, j]));
                    const items = rows.map((row: any) => {
                      const jc = jcMap.get(row.job_card_id);
                      return {
                        jobCardNo: jc?.job_card_no || row.job_card_id,
                        productName: jc?.product_name || 'Panel',
                        line: jc?.assemblyLine || jc?.assembly_line || '—',
                        stageName: row.stage_name || '—',
                        operator: row.operator_name || '—',
                        date: formatDisplayDate(row.start_date),
                        extra: row.delay_notes || reason,
                      };
                    });
                    setProdDrilldown({
                      title: `Delay Root Cause: ${reason}`,
                      subtitle: `${items.length} stage record(s) logged with this delay`,
                      items,
                    });
                  } catch (e) {
                    console.error('Delay drilldown error:', e);
                  }
                }}
                onSelectStage={async (shortLabel) => {
                  try {
                    const cleanLabel = shortLabel.trim();
                    const numMatch = cleanLabel.match(/^(\d+)\.\s*(.*)$/);
                    let stageIdx = numMatch ? Number(numMatch[1]) - 1 : -1;
                    if (stageIdx < 0 || stageIdx >= PRODUCTION_STAGES.length) {
                      const stripped = (numMatch ? numMatch[2] : cleanLabel).trim().toLowerCase();
                      stageIdx = PRODUCTION_STAGES.findIndex(
                        (s) =>
                          s.name.toLowerCase() === stripped ||
                          s.name.toLowerCase().startsWith(stripped)
                      );
                    }
                    const stageName = stageIdx >= 0 ? PRODUCTION_STAGES[stageIdx].name : cleanLabel;
                    const sourceStages = analyticsData?.stageLogs;
                    const rows = sourceStages
                      ? sourceStages.filter(
                          (s) =>
                            s.status === 'completed' &&
                            (stageIdx >= 0 ? s.stage_index === stageIdx : s.stage_name === stageName) &&
                            matchesProdPeriod(s.end_date || s.completed_at || s.start_date)
                        )
                      : (
                          await (stageIdx >= 0
                            ? supabase
                                .from('stage_logs')
                                .select('job_card_id, stage_index, stage_name, status, operator_name, end_date, duration_hours')
                                .eq('status', 'completed')
                                .eq('stage_index', stageIdx)
                            : supabase
                                .from('stage_logs')
                                .select('job_card_id, stage_index, stage_name, status, operator_name, end_date, duration_hours')
                                .eq('status', 'completed')
                                .eq('stage_name', stageName))
                        ).data || [];
                    const jcMap = new Map(jobCards.map((j) => [j.id, j]));
                    const items = rows.map((row: any) => {
                      const jc = jcMap.get(row.job_card_id);
                      return {
                        jobCardNo: jc?.job_card_no || row.job_card_id,
                        productName: jc?.product_name || 'Panel',
                        line: jc?.assemblyLine || jc?.assembly_line || '—',
                        stageName: row.stage_name || stageName,
                        operator: row.operator_name || '—',
                        date: formatDisplayDate(row.end_date),
                        extra: row.duration_hours ? `${Number(row.duration_hours).toFixed(1)}h` : 'Completed',
                      };
                    });
                    setProdDrilldown({
                      title: `Stage Completed: ${stageName}`,
                      subtitle: `${items.length} panel(s) cleared this stage`,
                      items,
                    });
                  } catch (e) {
                    console.error('Stage drilldown error:', e);
                  }
                }}
              />
            )}

            {/* Live Panel Production Table */}
            <div className="bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-200/90 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center space-x-2.5">
                  <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                    <Boxes className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-slate-900 leading-tight">
                      Live Panel Production Registry
                    </h3>
                    <p className="text-xs text-slate-500">
                      Sequential shop floor stage tracking, timers &amp; camera QR diagnostics
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Search JC No, Panel or Line..."
                      value={searchFilter}
                      onChange={(e) => setSearchFilter(e.target.value)}
                      className="w-full rounded-xl pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 text-slate-800 focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30 focus:outline-none transition"
                    />
                  </div>
                </div>
              </div>

              {/* Batch Action Toolbar */}
              {selectedPanelIds.size > 0 && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 animate-in fade-in duration-150">
                  <div className="flex items-center space-x-2 text-xs font-bold text-blue-900">
                    <CheckSquare className="w-4 h-4 text-blue-600" />
                    <span>{selectedPanelIds.size} Panel Record{selectedPanelIds.size > 1 ? 's' : ''} Selected</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => handleOpenBatchReport()}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-3 py-1.5 rounded-lg text-xs shadow-xs transition flex items-center space-x-1"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Batch Dossier</span>
                    </button>
                    <button
                      onClick={() => setSelectedPanelIds(new Set())}
                      className="text-xs text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-lg hover:bg-slate-200 transition"
                    >
                      Clear Selection
                    </button>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse min-w-[700px] text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 uppercase font-semibold text-[11px] tracking-wider border-b border-slate-200">
                      <th className="py-3 px-3 w-10 text-center">
                        <button
                          onClick={() => handleToggleSelectAll(filteredPanels)}
                          className="p-0.5 hover:bg-slate-200 rounded"
                          title="Select / Deselect All Visible"
                        >
                          {selectedPanelIds.size === filteredPanels.length && filteredPanels.length > 0 ? (
                            <CheckSquare className="w-4 h-4 text-blue-600" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400" />
                          )}
                        </button>
                      </th>
                      <th className="py-3 px-4">Job Card No.</th>
                      <th className="py-3 px-4">Product Name</th>
                      <th className="py-3 px-4">Line</th>
                      <th className="py-3 px-4">Current Stage</th>
                      <th className="py-3 px-4">Progress</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {isLoading ? (
                      <tr>
                        <td colSpan={8} className="text-center py-8 text-slate-500">Loading panel registry...</td>
                      </tr>
                    ) : filteredPanels.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center py-8 text-slate-500">No panels match filter.</td>
                      </tr>
                    ) : (
                      filteredPanels.map((jc) => {
                        const isDone = jc.status === 'completed' || jc.status === 'dispatched';
                        const isDelayed = jc.status === 'delayed';
                        const progress = isDone ? 100 : Math.round(((jc.current_stage_idx || 0) / PRODUCTION_STAGES.length) * 100);
                        const isSelected = selectedPanelIds.has(jc.id);

                        return (
                          <tr
                            key={jc.id}
                            className={`transition ${isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'}`}
                          >
                            <td className="py-3 px-3 text-center">
                              <button
                                onClick={() => handleToggleSelectPanel(jc.id)}
                                className="p-0.5 hover:bg-slate-200 rounded"
                              >
                                {isSelected ? (
                                  <CheckSquare className="w-4 h-4 text-blue-600" />
                                ) : (
                                  <Square className="w-4 h-4 text-slate-400" />
                                )}
                              </button>
                            </td>
                            <td className="py-3 px-4 font-mono font-bold text-blue-600">
                              <button
                                onClick={() => handleOpenWizard(jc.job_card_no)}
                                className="hover:underline flex items-center space-x-1"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                                <span>{jc.job_card_no}</span>
                              </button>
                            </td>
                            <td className="py-3 px-4 font-semibold text-slate-900">{jc.product_name}</td>
                            <td className="py-3 px-4">
                              <span className="px-2 py-0.5 bg-slate-100 border border-slate-200 text-slate-700 rounded text-[11px] font-medium">
                                {jc.assemblyLine || jc.assembly_line}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-700">{jc.current_stage}</td>
                            <td className="py-3 px-4">
                              <div className="flex items-center space-x-2">
                                <span className="font-mono text-[11px] w-7 text-slate-600">{progress}%</span>
                                <div className="w-20 bg-slate-100 rounded-full h-1.5 overflow-hidden border border-slate-200">
                                  <div
                                    className={`h-full rounded-full transition-all duration-300 ${
                                      isDone
                                        ? 'bg-emerald-500'
                                        : isDelayed
                                        ? 'bg-amber-500'
                                        : 'bg-blue-600'
                                    }`}
                                    style={{ width: `${progress}%` }}
                                  ></div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              {jc.status === 'dispatched' ? (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  DISPATCHED
                                </span>
                              ) : jc.status === 'completed' ? (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  FG LINE READY
                                </span>
                              ) : isDelayed ? (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  DELAYED
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                  IN PRODUCTION
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right space-x-1.5">
                              <button
                                onClick={() => handleOpenWizard(jc.job_card_no)}
                                className="bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 rounded-lg text-xs font-semibold shadow-xs transition"
                                title="Update stage"
                              >
                                Update
                              </button>
                              <button
                                onClick={() => handleOpenPanelReport(jc)}
                                className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-2 py-1 rounded-lg text-xs transition inline-flex items-center space-x-1 font-semibold"
                                title="Print Official Panel Dossier"
                              >
                                <Printer className="w-3 h-3 text-slate-500" />
                                <span>Report</span>
                              </button>
                              <button
                                onClick={() => handleOpenSticker(jc)}
                                className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-2 py-1 rounded-lg text-xs transition"
                                title="View & Print QR Sticker"
                              >
                                <QrCode className="w-3.5 h-3.5 inline" />
                              </button>
                              <a
                                href={`/track/${encodeURIComponent(jc.job_card_no)}`}
                                target="_blank"
                                rel="noreferrer"
                                className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-2 py-1 rounded-lg text-xs transition inline-block"
                                title="Open Live Tracking URL"
                              >
                                <ExternalLink className="w-3.5 h-3.5 inline" />
                              </a>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* ================= TAB 2: JOB CARD & QR GENERATOR ================= */}
        {activeTab === 'qr-generator' && (
          <section className="space-y-4 sm:space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
              {/* Creation Form */}
              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
                  <div className="flex items-center space-x-2">
                    <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                      <QrCode className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <h3 className="font-bold text-base text-slate-900 leading-tight">
                          Generate New Job Card & Live QR Tracking
                        </h3>
                        <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-full uppercase">
                          Supervisor &amp; Admin
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        Registers panel in database and assigns unique tracking URL
                      </p>
                    </div>
                  </div>
                </div>

                {!canCreateJobCard ? (
                  <div className="p-8 text-center space-y-3 bg-amber-50 rounded-2xl border border-amber-200 my-4">
                    <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
                    <h4 className="font-bold text-amber-900 text-sm">Line Supervisor Authorization Required</h4>
                    <p className="text-xs text-amber-700 max-w-md mx-auto">
                      Only Line Supervisors and Administrators are authorized to generate new Job Cards &amp; QR tracking stickers. Floor fitters can scan and update active assembly line stages.
                    </p>
                  </div>
                ) : (
                <form onSubmit={handleCreateJobCard} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Job Card No. (Serial) *</label>
                    <input
                      type="text"
                      required
                      value={formJcNo}
                      onChange={(e) => setFormJcNo(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Customer Code</label>
                    <input
                      type="text"
                      value={formCustCode}
                      onChange={(e) => setFormCustCode(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Registration Date *</label>
                    <input
                      type="date"
                      required
                      value={formDate}
                      onChange={(e) => setFormDate(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Lot Quantity *</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={formLotQty}
                      onChange={(e) => setFormLotQty(parseInt(e.target.value) || 1)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Product Description *</label>
                    <input
                      type="text"
                      required
                      value={formProductName}
                      onChange={(e) => setFormProductName(e.target.value)}
                      placeholder="e.g. 1025 KVAR APFC Panel"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Panel Type *</label>
                    <select
                      value={formPanelType}
                      onChange={(e) => setFormPanelType(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                    >
                      <option value="Indoor">Indoor</option>
                      <option value="Outdoor">Outdoor</option>
                      <option value="HT Panel">HT Panel</option>
                      <option value="LT Distribution">LT Distribution</option>
                    </select>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-slate-700">Assembly Line *</label>
                      {(isAdmin || isSupervisor) && (
                        <button
                          type="button"
                          onClick={() => setIsAddLineModalOpen(true)}
                          className="text-[11px] text-blue-600 hover:text-blue-800 font-semibold flex items-center space-x-0.5"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Line</span>
                        </button>
                      )}
                    </div>
                    <select
                      value={formLine}
                      onChange={(e) => setFormLine(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                    >
                      {(assemblyLines.filter((l) => l.is_active).length > 0
                        ? assemblyLines.filter((l) => l.is_active).map((l) => l.name)
                        : ASSEMBLY_LINES
                      ).map((line) => (
                        <option key={line} value={line}>
                          {line}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Supervisor Name *</label>
                    <input
                      type="text"
                      required
                      value={formSupName}
                      onChange={(e) => setFormSupName(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">PPC In-Charge *</label>
                    <input
                      type="text"
                      required
                      value={formPpcName}
                      onChange={(e) => setFormPpcName(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="sm:col-span-2 pt-2 flex justify-end space-x-2">
                    <button
                      type="submit"
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl text-sm shadow transition flex items-center space-x-2"
                    >
                      <QrCode className="w-4 h-4" />
                      <span>Create Job Card & Generate QR</span>
                    </button>
                  </div>
                </form>
                )}
              </div>

              {/* Side Info / Fast Instructions */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4 flex flex-col justify-between">
                <div className="space-y-3">
                  <h4 className="font-bold text-sm text-slate-900">QR Code Workflow</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    1. When you create a Job Card, an industrial barcode/QR sticker is automatically created with a direct tracking URL.
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    2. Print and paste this sticker directly onto the panel enclosure on the shop floor.
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    3. Anyone scanning the QR code using any native smartphone camera instantly opens the live panel tracking view.
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    4. Logged-in Fitters and Supervisors can immediately update the status on floor with the step-by-step wizard.
                  </p>
                </div>

                <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 font-medium">
                  Scan QR stickers anytime with normal camera or the in-app camera scanner.
                </div>
              </div>
            </div>

            {/* Registered Job Cards Registry */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <h3 className="font-bold text-sm text-slate-900">Registered Job Cards ({jobCards.length})</h3>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse min-w-[700px] text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200">
                      <th className="py-2.5 px-3">Job Card No</th>
                      <th className="py-2.5 px-3">Product Name</th>
                      <th className="py-2.5 px-3">Line</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Supervisor / PPC</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {jobCards.map((jc) => (
                      <tr key={jc.id} className="hover:bg-slate-50 transition">
                        <td className="py-2.5 px-3 font-mono font-bold text-blue-600">{jc.job_card_no}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{jc.product_name}</td>
                        <td className="py-2.5 px-3">{jc.assemblyLine}</td>
                        <td className="py-2.5 px-3">{jc.panel_type}</td>
                        <td className="py-2.5 px-3 text-slate-500">{formatDisplayDate(jc.date)}</td>
                        <td className="py-2.5 px-3 text-slate-500">
                          {jc.supervisor_name} / {jc.ppc_name}
                        </td>
                        <td className="py-2.5 px-3 text-right space-x-1">
                          <button
                            onClick={() => handleOpenSticker(jc)}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-slate-700 font-semibold"
                          >
                            Sticker
                          </button>
                          <button
                            onClick={() => handleDeleteJobCard(jc)}
                            className="p-1 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* ================= TAB 3: ASSEMBLY LINES (Dynamic) ================= */}
        {activeTab === 'assembly-lines' && (
          <section className="space-y-4 sm:space-y-6">
            {/* Line Selection Buttons */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                <h3 className="font-bold text-sm text-slate-900 flex items-center space-x-2">
                  <Factory className="w-4 h-4 text-blue-600" />
                  <span>Assembly Workstations & Production Lines</span>
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Search panel no, name, client..."
                      value={assemblyLineSearch}
                      onChange={(e) => setAssemblyLineSearch(e.target.value)}
                      className="w-full pl-8 pr-7 py-1.5 rounded-xl text-xs bg-slate-50 border border-slate-200 text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none"
                    />
                    {assemblyLineSearch && (
                      <button
                        type="button"
                        onClick={() => setAssemblyLineSearch('')}
                        className="absolute right-2 top-2 text-slate-400 hover:text-slate-700"
                        title="Clear search"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <span className="text-xs bg-blue-100 text-blue-800 px-3 py-1 rounded-full font-bold">
                    {assemblyLineSearch.trim() ? 'All Lines Search' : `Active: ${selectedAssemblyLine}`}
                  </span>
                  {(isAdmin || isSupervisor) && (
                    <button
                      onClick={() => setIsAddLineModalOpen(true)}
                      className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded-xl text-xs font-bold shadow-sm transition flex items-center space-x-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Line</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {(assemblyLines.filter((l) => l.is_active).length > 0
                  ? assemblyLines.filter((l) => l.is_active).map((l) => l.name)
                  : ASSEMBLY_LINES
                ).map((line) => {
                  const isActive = selectedAssemblyLine === line;
                  const count = activeFloorPanels.filter((j) => (j.assemblyLine || j.assembly_line) === line).length;
                  return (
                    <button
                      key={line}
                      onClick={() => setSelectedAssemblyLine(line)}
                      className={`p-3 rounded-xl border text-left transition ${
                        isActive
                          ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <div className="font-bold text-xs sm:text-sm">{line}</div>
                      <div className={`text-[11px] mt-0.5 ${isActive ? 'text-blue-100' : 'text-slate-500'}`}>
                        {count} Panels
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Line Power Load & Throughput Banner */}
            {(() => {
              const linePanels = activeFloorPanels.filter((j) => (j.assemblyLine || j.assembly_line) === selectedAssemblyLine);
              const delayedCount = linePanels.filter((j) => j.status === 'delayed').length;
              const inProgressCount = linePanels.filter((j) => j.status === 'in_progress').length;
              const total = linePanels.length;
              const avgProgress =
                total > 0
                  ? Math.round(
                      linePanels.reduce((acc, p) => acc + ((p.current_stage_idx || 0) / PRODUCTION_STAGES.length) * 100, 0) /
                        total
                    )
                  : 100;

              return (
                <div className="bg-white border border-slate-200/90 rounded-2xl p-4 text-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shadow-2xs">
                      <Zap className="w-5 h-5 fill-current" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 flex flex-wrap items-center gap-2">
                        <span>{selectedAssemblyLine} Grid Power Load</span>
                        <span className="text-[10px] bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-0.5 rounded-full font-mono font-bold">
                          {avgProgress}% AVG LOAD
                        </span>
                      </h4>
                      <p className="text-xs text-slate-500 font-medium">
                        {total} Active on Floor • {inProgressCount} Running • Stage 11 (Send to FG Line) transfers finished panels automatically
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 text-xs">
                    <div className="text-right font-mono">
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Delayed</span>
                      <strong className={delayedCount > 0 ? 'text-amber-600 font-bold' : 'text-slate-400'}>
                        {delayedCount} Panels
                      </strong>
                    </div>
                    <button
                      onClick={() => setActiveTab('fg-line')}
                      className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-3 py-1.5 rounded-xl font-bold flex items-center space-x-1.5 transition"
                    >
                      <PackageCheck className="w-4 h-4" />
                      <span>FG Line ({fgPanels.length})</span>
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Live QC Rework Alert Strip inside Assembly Lines */}
            {activeQCAlerts.filter((a) => a.floor_status === 'qc_alert').length > 0 && (
              <div className="bg-rose-50 border border-rose-300 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center space-x-3">
                  <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 animate-pulse">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-extrabold text-rose-900">
                      {activeQCAlerts.filter((a) => a.floor_status === 'qc_alert').length} Panel(s) Reverted by QC for Rework!
                    </h4>
                    <p className="text-[11px] text-rose-700">
                      Review defect alerts below or open QC Alerts to fix &amp; send panels back to QC Inspection.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setActiveTab('rework-register')}
                  className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-3.5 py-2 rounded-xl text-xs shadow-xs transition shrink-0"
                >
                  Open QC Alerts ({activeQCAlerts.length}) →
                </button>
              </div>
            )}

            {/* Panels in selected line (or across all lines when searching) */}
            <div className="space-y-4">
              {(() => {
                const q = assemblyLineSearch.trim().toLowerCase();
                const list = q
                  ? periodActiveFloor.filter(
                      (j) =>
                        j.job_card_no?.toLowerCase().includes(q) ||
                        j.product_name?.toLowerCase().includes(q) ||
                        (j.customer_code || '').toLowerCase().includes(q) ||
                        (j.assemblyLine || j.assembly_line || '').toLowerCase().includes(q)
                    )
                  : periodActiveFloor.filter((j) => (j.assemblyLine || j.assembly_line) === selectedAssemblyLine);

                if (list.length === 0) {
                  return (
                    <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-xs text-slate-400 space-y-2">
                      <p>
                        {q
                          ? `No active panels matching "${assemblyLineSearch.trim()}" across any assembly line.`
                          : `No active in-production panels remaining in ${selectedAssemblyLine}.`}
                      </p>
                      {!q && fgPanels.length > 0 && (
                        <button
                          onClick={() => setActiveTab('fg-line')}
                          className="text-emerald-600 font-bold hover:underline"
                        >
                          View {fgPanels.length} completed panel(s) on FG Line →
                        </button>
                      )}
                    </div>
                  );
                }

                return list.map((jc) => (
                  <div
                    key={jc.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4 hover:border-slate-300 transition"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
                      <div>
                        <div className="flex items-center space-x-2 flex-wrap">
                          <span className="font-mono font-bold text-blue-600 text-sm">
                            {jc.job_card_no}
                          </span>
                          {q && (
                            <span className="bg-blue-50 text-blue-700 border border-blue-200 text-[10px] px-2 py-0.5 rounded font-bold">
                              {jc.assemblyLine || jc.assembly_line}
                            </span>
                          )}
                          <span className="bg-slate-100 text-slate-700 text-xs px-2 py-0.5 rounded font-medium">
                            {jc.panel_type}
                          </span>
                          <span className="text-xs text-slate-500">Lot: {jc.lot_qty}</span>
                          <span className="text-xs text-slate-400">• Cust: {jc.customer_code || 'Stock'}</span>
                        </div>
                        <h4 className="font-bold text-base text-slate-900 mt-1">{jc.product_name}</h4>
                      </div>

                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => handleOpenPanelReport(jc)}
                          className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center space-x-1"
                        >
                          <Printer className="w-3.5 h-3.5 text-slate-500" />
                          <span>Print Dossier</span>
                        </button>
                        <button
                          onClick={() => handleOpenSticker(jc)}
                          className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-xl text-xs font-semibold transition"
                        >
                          Print QR
                        </button>
                        <button
                          onClick={() => handleOpenWizard(jc.job_card_no)}
                          className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold shadow transition flex items-center space-x-1.5"
                        >
                          <Camera className="w-4 h-4" />
                          <span>Open Wizard</span>
                        </button>
                      </div>
                    </div>

                    {/* LIVE ELECTRIC CURRENT RUNNING TRACKER LINE */}
                    <ElectricCurrentTracker
                      jobCard={jc}
                      onOpenWizard={handleOpenWizard}
                      onOpenReport={handleOpenPanelReport}
                      onRefresh={loadAllData}
                      activeQCAlert={qcAlertMap.get(jc.job_card_no) || null}
                      onResolveQCAlert={handleOpenResolveQCAlert}
                    />
                  </div>
                ));
              })()}
            </div>
          </section>
        )}

        {/* ================= TAB 3B: FG LINE (READY FOR DISPATCH) ================= */}
        {activeTab === 'fg-line' && (() => {
          const filteredFG = periodFG.filter((jc) => {
            const q = fgSearch.trim().toLowerCase();
            if (!q) return true;
            return (
              jc.job_card_no.toLowerCase().includes(q) ||
              jc.product_name.toLowerCase().includes(q) ||
              (jc.customer_code || '').toLowerCase().includes(q) ||
              (jc.assemblyLine || jc.assembly_line || '').toLowerCase().includes(q)
            );
          });
          const fgTotalQty = filteredFG.reduce((sum, p) => sum + (Number(p.lot_qty) || 1), 0);

          return (
            <section className="space-y-4 sm:space-y-5">
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center space-x-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center shrink-0">
                    <PackageCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-slate-900">FG Line — Finished Goods Inspection &amp; Handover</h3>
                    <p className="text-xs text-slate-500">
                      Panels that finished Stage 11 (Send to FG Line) • Verify clearance &amp; mark Dispatched
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Search FG panels..."
                      value={fgSearch}
                      onChange={(e) => setFgSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-1.5 rounded-xl text-xs bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <button
                    onClick={() => setActiveTab('dispatched-panels')}
                    className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition"
                  >
                    <Truck className="w-4 h-4" />
                    <span>Dispatched ({dispatchedPanels.length})</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                  <span className="text-[10px] font-bold uppercase text-slate-500">FG Panels Ready</span>
                  <div className="text-2xl font-extrabold text-emerald-600 mt-1">{filteredFG.length}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                  <span className="text-[10px] font-bold uppercase text-slate-500">Total FG Lot Qty</span>
                  <div className="text-2xl font-extrabold text-slate-900 mt-1">{fgTotalQty}</div>
                </div>
                <div className="col-span-2 sm:col-span-1 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                  <span className="text-[10px] font-bold uppercase text-slate-500">Shipped to Customer</span>
                  <div className="text-2xl font-extrabold text-indigo-600 mt-1">{dispatchedPanels.length}</div>
                </div>
              </div>

              {filteredFG.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500">
                  No panels currently waiting on FG Line. Complete Stage 11 (&quot;Send to FG Line&quot;) on Assembly Lines to transfer panels here.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredFG.map((jc) => {
                    const qcCleared = acceptedFinalSet.has(jc.job_card_no);
                    const openAlert = qcAlertMap.get(jc.job_card_no);
                    return (
                      <div
                        key={jc.id}
                        className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between space-y-3 hover:border-emerald-300 transition"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-extrabold text-xs text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-200">
                              {jc.job_card_no}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {openAlert ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200 animate-pulse">
                                  QC Alert Open
                                </span>
                              ) : qcCleared ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 border border-emerald-200">
                                  ✓ Final QC OK
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  FG Line
                                </span>
                              )}
                            </div>
                          </div>

                          <h4 className="font-bold text-slate-900 text-sm">{jc.product_name}</h4>
                          <div className="text-[11px] text-slate-600 space-y-0.5">
                            <p>
                              <strong>Line:</strong> {jc.assemblyLine || jc.assembly_line} • <strong>Type:</strong> {jc.panel_type}
                            </p>
                            <p>
                              <strong>Customer:</strong> {jc.customer_code || 'Stock'} • <strong>Lot Qty:</strong> {jc.lot_qty || 1}
                            </p>
                            <p>
                              <strong>FG Transfer Date:</strong> {jc.production_end_date || jc.date}
                            </p>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center space-x-1.5">
                            <button
                              onClick={() => handleOpenPanelReport(jc)}
                              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[11px] font-semibold flex items-center space-x-1"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Dossier</span>
                            </button>
                            <button
                              onClick={() => handleOpenSticker(jc)}
                              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[11px] font-semibold"
                            >
                              QR
                            </button>
                          </div>

                          {(isAdmin || isSupervisor) && (
                            <button
                              onClick={() => handleMarkPanelDispatched(jc)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3.5 py-1.5 rounded-xl text-xs shadow-xs transition flex items-center space-x-1.5"
                            >
                              <Truck className="w-3.5 h-3.5" />
                              <span>Mark Dispatched →</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })()}

        {/* ================= TAB 3C: DISPATCHED PANELS REGISTRY ================= */}
        {activeTab === 'dispatched-panels' && (() => {
          const filteredDispatched = periodDispatched.filter((jc) => {
            const q = dispatchedSearch.trim().toLowerCase();
            if (!q) return true;
            return (
              jc.job_card_no.toLowerCase().includes(q) ||
              jc.product_name.toLowerCase().includes(q) ||
              (jc.customer_code || '').toLowerCase().includes(q) ||
              (jc.assemblyLine || jc.assembly_line || '').toLowerCase().includes(q)
            );
          });
          const totalDispatchedQty = filteredDispatched.reduce((sum, p) => sum + (Number(p.lot_qty) || 1), 0);

          return (
            <section className="space-y-4 sm:space-y-5">
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center space-x-3">
                  <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center shrink-0">
                    <Truck className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-slate-900">Dispatched Panels Archive &amp; Handover Summary</h3>
                    <p className="text-xs text-slate-500">
                      Complete record of dispatched electrical panels, customer deliveries, and quantities
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Search dispatched JC, customer..."
                      value={dispatchedSearch}
                      onChange={(e) => setDispatchedSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-1.5 rounded-xl text-xs bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  {filteredDispatched.length > 0 && (
                    <button
                      onClick={() => {
                        setBatchReportCards(filteredDispatched);
                        setIsBatchReportModalOpen(true);
                      }}
                      className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold shadow-xs flex items-center space-x-1.5 transition"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Dispatched Report</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                  <span className="text-[10px] font-bold uppercase text-slate-500">Total Dispatched Panels</span>
                  <div className="text-2xl sm:text-3xl font-extrabold text-indigo-600 mt-1">{filteredDispatched.length}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                  <span className="text-[10px] font-bold uppercase text-slate-500">Total Dispatched Qty (Units)</span>
                  <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">{totalDispatchedQty}</div>
                </div>
              </div>

              {filteredDispatched.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500">
                  No dispatched panels yet. Panels moved from FG Line via &quot;Mark Dispatched&quot; will be permanently logged here.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                  {/* Mobile Cards */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {filteredDispatched.map((jc) => (
                      <div key={jc.id} className="p-4 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-extrabold text-blue-600">{jc.job_card_no}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            Dispatched {jc.production_end_date || jc.date}
                          </span>
                        </div>
                        <h4 className="font-bold text-slate-900 text-sm">{jc.product_name}</h4>
                        <p className="text-slate-600 text-[11px]">
                          Cust: <strong>{jc.customer_code || 'Stock'}</strong> • Qty: <strong>{jc.lot_qty || 1}</strong> • {jc.assemblyLine || jc.assembly_line}
                        </p>
                        <div className="flex items-center space-x-2 pt-1">
                          <button
                            onClick={() => handleOpenPanelReport(jc)}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[11px] font-semibold flex items-center space-x-1"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Print Dossier</span>
                          </button>
                          <button
                            onClick={() => handleOpenSticker(jc)}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[11px] font-semibold"
                          >
                            QR Sticker
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-slate-500 uppercase font-bold text-[11px] border-b border-slate-200">
                          <th className="py-3 px-4">Job Card No</th>
                          <th className="py-3 px-4">Panel / Product</th>
                          <th className="py-3 px-4">Customer</th>
                          <th className="py-3 px-4">Line</th>
                          <th className="py-3 px-4">Qty</th>
                          <th className="py-3 px-4">Dispatched Date</th>
                          <th className="py-3 px-4 text-right">Records</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {filteredDispatched.map((jc) => (
                          <tr key={jc.id} className="hover:bg-slate-50/70 transition">
                            <td className="py-3 px-4 font-mono font-bold text-blue-600">{jc.job_card_no}</td>
                            <td className="py-3 px-4 font-bold text-slate-900">{jc.product_name}</td>
                            <td className="py-3 px-4">{jc.customer_code || 'Stock'}</td>
                            <td className="py-3 px-4">{jc.assemblyLine || jc.assembly_line}</td>
                            <td className="py-3 px-4 font-bold text-slate-900">{jc.lot_qty || 1}</td>
                            <td className="py-3 px-4 whitespace-nowrap font-semibold text-indigo-700">
                              {jc.production_end_date || jc.date}
                            </td>
                            <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                              <button
                                onClick={() => handleOpenPanelReport(jc)}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold inline-flex items-center space-x-1"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>Dossier</span>
                              </button>
                              <button
                                onClick={() => handleOpenSticker(jc)}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                              >
                                QR
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          );
        })()}

        {/* ================= TAB 4: AUDIT TRAIL ================= */}
        {activeTab === 'audit-trail' && (
          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="font-bold text-base text-slate-900">Enterprise Audit Log</h3>
                <p className="text-xs text-slate-500">Tamper-evident record of all stage updates and overrides</p>
              </div>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse min-w-[700px] text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200">
                    <th className="py-2.5 px-3">Timestamp</th>
                    <th className="py-2.5 px-3">Job Card No</th>
                    <th className="py-2.5 px-3">Action</th>
                    <th className="py-2.5 px-3">Actor</th>
                    <th className="py-2.5 px-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {periodAuditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50 transition">
                      <td className="py-2.5 px-3 font-mono text-slate-500 whitespace-nowrap">{formatDisplayDateTime(log.timestamp)}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-blue-600">{log.job_card_no}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{log.action}</td>
                      <td className="py-2.5 px-3 text-slate-600">{log.actor_name}</td>
                      <td className="py-2.5 px-3 text-slate-500">{log.details || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ================= TAB 5: QC ALERTS & REWORK REGISTER ================= */}
        {activeTab === 'rework-register' && (
          <section className="space-y-4 sm:space-y-5">
            {/* Bidirectional QC Rework & Rejection Notification Queue */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div className="flex items-center space-x-2.5">
                  <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-slate-900">
                      QC Rework &amp; Rejection Alerts ({activeQCAlerts.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Defects reverted from QC Inspection • Fix on Assembly Floor &amp; send back for QC Approval
                    </p>
                  </div>
                </div>
              </div>

              {activeQCAlerts.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                  No open QC Alerts right now. All reverted defects have been fixed and approved by QC.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {activeQCAlerts.map((rw) => {
                    const isSentToQC = rw.floor_status === 'sent_to_qc';
                    return (
                      <div
                        key={rw.id}
                        className={`rounded-2xl p-4 border space-y-2.5 text-xs ${
                          isSentToQC
                            ? 'bg-indigo-50 border-indigo-200'
                            : 'bg-rose-50 border-rose-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center space-x-2">
                            {rw.job_card_no && (
                              <span className="font-mono font-extrabold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                {rw.job_card_no}
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold text-[10px] border ${
                                rw.defect_type === 'Rejected'
                                  ? 'bg-rose-100 text-rose-700 border-rose-300'
                                  : 'bg-amber-100 text-amber-800 border-amber-300'
                              }`}
                            >
                              {rw.defect_type}
                            </span>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border ${
                              isSentToQC
                                ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                                : 'bg-rose-600 text-white border-rose-700 animate-pulse'
                            }`}
                          >
                            {isSentToQC ? 'Sent to QC • Awaiting Approval' : 'QC Alert • Action Needed'}
                          </span>
                        </div>

                        <div>
                          <h4 className="font-bold text-slate-900 text-sm">{rw.item_name}</h4>
                          <p className="text-[11px] text-slate-500">
                            Defect Stage: <strong>{rw.stage}</strong> • Qty: <strong>{rw.qty}</strong> • Reported: {rw.issue_date}
                          </p>
                          <p className="font-semibold text-rose-700 mt-1">{rw.reason}</p>
                          {rw.root_cause && (
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              <strong>Root Cause:</strong> {rw.root_cause}
                            </p>
                          )}
                          {rw.action_taken && (
                            <p className="text-[11px] text-indigo-700 mt-1 font-medium">
                              <strong>Production Fix:</strong> {rw.action_taken}
                              {rw.floor_fixed_by ? ` — by ${rw.floor_fixed_by}` : ''}
                            </p>
                          )}
                        </div>

                        {!isSentToQC && (
                          <div className="pt-2 border-t border-rose-200/70 flex justify-end">
                            <button
                              onClick={() => handleOpenResolveQCAlert(rw)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3.5 py-1.5 rounded-xl text-xs shadow-xs transition flex items-center space-x-1.5"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Mark Corrected &amp; Send Back to QC →</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="font-bold text-base text-slate-900">Rework & Rejection Register</h3>
                <p className="text-xs text-slate-500">Shop-floor rejection reasons, supervisor corrective actions</p>
              </div>
              {canLogRework && (
                <button
                  onClick={() => setIsAddReworkModalOpen(true)}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-semibold shadow transition flex items-center space-x-1"
                >
                  <Plus className="w-4 h-4" />
                  <span>Log Rework Case</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse min-w-[700px] text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200">
                    <th className="py-2.5 px-3">Job Card No</th>
                    <th className="py-2.5 px-3">Product Name</th>
                    <th className="py-2.5 px-3">Line</th>
                    <th className="py-2.5 px-3">Process Stage</th>
                    <th className="py-2.5 px-3">Re-work Reason</th>
                    <th className="py-2.5 px-3">Supervisor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {reworkLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-6 text-slate-400">No rework cases logged.</td>
                    </tr>
                  ) : (
                    periodReworkLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50 transition">
                        <td className="py-2.5 px-3 font-mono font-bold text-blue-600">{log.job_card_no}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{log.product_name}</td>
                        <td className="py-2.5 px-3">{log.assembly_line}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{log.process_name}</td>
                        <td className="py-2.5 px-3 text-amber-700 font-medium">{log.reason}</td>
                        <td className="py-2.5 px-3 text-slate-600">{log.supervisor_name}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            </div>
          </section>
        )}

        {/* ================= TAB 6: REPORTS & EXPORTS ================= */}
        {activeTab === 'reports' && (() => {
          const reportFilteredPanels = periodJobCards.filter((jc) => {
            const lineMatch = reportsFilterLine === 'all' || (jc.assemblyLine || jc.assembly_line) === reportsFilterLine;
            const statusMatch = reportsFilterStatus === 'all' || jc.status === reportsFilterStatus;
            const searchMatch =
              !reportsSearch ||
              jc.job_card_no.toLowerCase().includes(reportsSearch.toLowerCase()) ||
              jc.product_name.toLowerCase().includes(reportsSearch.toLowerCase()) ||
              (jc.customer_code || '').toLowerCase().includes(reportsSearch.toLowerCase());
            return lineMatch && statusMatch && searchMatch;
          });

          const activeLinesList =
            assemblyLines.filter((l) => l.is_active).length > 0
              ? assemblyLines.filter((l) => l.is_active).map((l) => l.name)
              : ASSEMBLY_LINES;

          return (
            <section className="space-y-6">
              {/* Batch Report Generator Box */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                  <div>
                    <h3 className="font-bold text-base text-slate-900 flex items-center space-x-2">
                      <FileText className="w-5 h-5 text-blue-600" />
                      <span>Production Reports & Batch Records Printer</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Print official individual panel dossiers, shift handover summary dockets, or batch QR stickers
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => {
                        setImportExportTab('export');
                        setIsImportExportModalOpen(true);
                      }}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-3.5 py-2 rounded-xl text-xs shadow-md transition flex items-center space-x-1.5"
                      title="Export or Import full application database as JSON"
                    >
                      <FileJson className="w-4 h-4" />
                      <span>Backup / JSON Transfer</span>
                    </button>

                    <button
                      onClick={() =>
                        handleOpenBatchReport(
                          reportsSelectedIds.size > 0
                            ? jobCards.filter((j) => reportsSelectedIds.has(j.id))
                            : reportFilteredPanels
                        )
                      }
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-3.5 py-2 rounded-xl text-xs shadow-md transition flex items-center space-x-1.5"
                    >
                      <Printer className="w-4 h-4" />
                      <span>
                        Print {reportsSelectedIds.size > 0 ? `${reportsSelectedIds.size} Selected` : `All (${reportFilteredPanels.length})`}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Filter Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Filter by Assembly Line</label>
                    <select
                      value={reportsFilterLine}
                      onChange={(e) => setReportsFilterLine(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800"
                    >
                      <option value="all">All Assembly Lines ({jobCards.length})</option>
                      {activeLinesList.map((line) => (
                        <option key={line} value={line}>
                          {line}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Filter by Production Status</label>
                    <select
                      value={reportsFilterStatus}
                      onChange={(e) => setReportsFilterStatus(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800"
                    >
                      <option value="all">All Statuses</option>
                      <option value="in_progress">In Production</option>
                      <option value="delayed">Delayed / Bottlenecks</option>
                      <option value="completed">Completed</option>
                      <option value="dispatched">Dispatched</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Search Panels</label>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                      <input
                        type="text"
                        placeholder="Search Serial, Model, Customer..."
                        value={reportsSearch}
                        onChange={(e) => setReportsSearch(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-slate-800"
                      />
                    </div>
                  </div>
                </div>

                {/* Filtered Panel Table */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-700">
                      Showing {reportFilteredPanels.length} Panel Record{reportFilteredPanels.length !== 1 ? 's' : ''}
                      {reportsSelectedIds.size > 0 && ` (${reportsSelectedIds.size} selected for printing)`}
                    </span>
                    <button
                      onClick={() => handleToggleReportSelectAll(reportFilteredPanels)}
                      className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center space-x-1"
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      <span>
                        {reportsSelectedIds.size === reportFilteredPanels.length && reportFilteredPanels.length > 0
                          ? 'Deselect All'
                          : 'Select All'}
                      </span>
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200">
                          <th className="py-2.5 px-3 w-8 text-center">
                            <button
                              onClick={() => handleToggleReportSelectAll(reportFilteredPanels)}
                              className="p-0.5"
                            >
                              {reportsSelectedIds.size === reportFilteredPanels.length && reportFilteredPanels.length > 0 ? (
                                <CheckSquare className="w-4 h-4 text-blue-600" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-400" />
                              )}
                            </button>
                          </th>
                          <th className="py-2.5 px-3">Job Card No</th>
                          <th className="py-2.5 px-3">Product Name</th>
                          <th className="py-2.5 px-3">Line</th>
                          <th className="py-2.5 px-3">Current Stage</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3 text-right">Print Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {reportFilteredPanels.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="text-center py-8 text-slate-400">
                              No panel records match filter criteria.
                            </td>
                          </tr>
                        ) : (
                          reportFilteredPanels.map((jc) => {
                            const isSelected = reportsSelectedIds.has(jc.id);
                            return (
                              <tr
                                key={jc.id}
                                className={`transition ${isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'}`}
                              >
                                <td className="py-2.5 px-3 text-center">
                                  <button onClick={() => handleToggleReportSelectPanel(jc.id)}>
                                    {isSelected ? (
                                      <CheckSquare className="w-4 h-4 text-blue-600" />
                                    ) : (
                                      <Square className="w-4 h-4 text-slate-400" />
                                    )}
                                  </button>
                                </td>
                                <td className="py-2.5 px-3 font-mono font-bold text-blue-600">
                                  {jc.job_card_no}
                                </td>
                                <td className="py-2.5 px-3 font-medium text-slate-900">
                                  {jc.product_name}
                                  <span className="block text-[10px] text-slate-500">
                                    {jc.panel_type} | Cust: {jc.customer_code || 'Internal'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3">{jc.assemblyLine || jc.assembly_line}</td>
                                <td className="py-2.5 px-3">
                                  <span className="bg-slate-100 text-slate-800 font-semibold px-2 py-0.5 rounded text-[10px]">
                                    {jc.current_stage}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                      jc.status === 'completed' || jc.status === 'dispatched'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : jc.status === 'delayed'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-blue-100 text-blue-800'
                                    }`}
                                  >
                                    {jc.status.replace('_', ' ')}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right space-x-1.5">
                                  <button
                                    onClick={() => handleOpenPanelReport(jc)}
                                    className="bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold px-2.5 py-1 rounded-lg text-xs transition inline-flex items-center space-x-1"
                                    title="Print Individual Panel Dossier"
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                    <span>Print Dossier</span>
                                  </button>
                                  <button
                                    onClick={() => handleOpenSticker(jc)}
                                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded-lg text-xs transition"
                                    title="Print QR Sticker"
                                  >
                                    <QrCode className="w-3.5 h-3.5 inline" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Workstation Efficiency Breakdown */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm space-y-3">
                <h4 className="font-bold text-sm text-slate-800">Workstation Efficiency Breakdown</h4>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200">
                        <th className="py-2.5 px-3">Assembly Line</th>
                        <th className="py-2.5 px-3">Total Panels</th>
                        <th className="py-2.5 px-3">Active</th>
                        <th className="py-2.5 px-3">Completed</th>
                        <th className="py-2.5 px-3">Delays Logged</th>
                        <th className="py-2.5 px-3 text-right">Efficiency Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {analyticsData?.lineBreakdown.map((line) => (
                        <tr key={line.lineName} className="hover:bg-slate-50 transition">
                          <td className="py-2.5 px-3 font-bold text-slate-900">{line.lineName}</td>
                          <td className="py-2.5 px-3 font-mono">{line.total}</td>
                          <td className="py-2.5 px-3 font-mono">{line.active}</td>
                          <td className="py-2.5 px-3 font-mono text-emerald-600 font-bold">{line.completed}</td>
                          <td className="py-2.5 px-3 font-mono text-amber-600">{line.delays}</td>
                          <td className="py-2.5 px-3 text-right">
                            <span className="bg-blue-50 text-blue-800 px-2.5 py-0.5 rounded font-bold">
                              {line.efficiency}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          );
        })()}

        {/* ================= TAB 7: TEAM PERFORMANCE (Evaluated only when requested) ================= */}
        {activeTab === 'team-performance' && <TeamPerformanceView />}

        {/* ================= TAB 8: ADMIN PORTAL ================= */}
        {activeTab === 'admin-portal' && <AdminPortalView />}
          </>
        )}
      </main>

      {/* Enterprise Copyright Footer */}
      <footer className="mt-auto bg-white border-t border-slate-200 text-slate-500 py-4 px-4 text-center text-xs shadow-xs">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center space-x-2 text-[11px] sm:text-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="font-semibold text-slate-800">Synchro Electricals Pvt. Ltd.</span>
            <span className="text-slate-300 hidden sm:inline">•</span>
            <span className="text-slate-500">Integrated Shop-Floor Production &amp; QC Intelligence Portal</span>
          </div>
          <div className="text-[11px] sm:text-xs font-medium text-slate-600">
            Copyright © <strong className="text-blue-600 font-bold">Industrial Dr.</strong> Prepared this app for Synchro Electricals Pvt. Ltd.
          </div>
        </div>
      </footer>
      </div>

      {/* MODALS */}

      {/* 1. Fast Stage Wizard Modal */}
      <FastStageWizardModal
        isOpen={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
        jobCard={selectedWizardJobCard}
        stages={selectedWizardStages}
        onRefresh={handleRefreshWizardAndData}
      />

      {/* 2. QR Code Printable Sticker Modal */}
      <PrintableJobCardModal
        isOpen={isStickerModalOpen}
        onClose={() => setIsStickerModalOpen(false)}
        jobCard={selectedStickerJobCard}
      />

      {/* 3. In-App Camera Scanner Modal */}
      <LiveCameraModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanResult={handleScanResult}
        jobCards={jobCards}
      />

      {/* 4. Staff Login Gateway & Modal */}
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        onSuccess={() => {
          setIsLoginModalOpen(false);
          loadAllData();
        }}
        closable={true}
      />

      {/* 5. Add Rework Modal */}
      {isAddReworkModalOpen && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-base text-slate-900">Log Rework or Rejection</h3>
              <button
                onClick={() => setIsAddReworkModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRework} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Select Job Card *</label>
                <select
                  required
                  value={reworkFormJc}
                  onChange={(e) => setReworkFormJc(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                >
                  <option value="">Select Panel...</option>
                  {jobCards.map((jc) => (
                    <option key={jc.id} value={jc.job_card_no}>
                      {jc.job_card_no} — {jc.product_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Process Stage *</label>
                <select
                  value={reworkFormProcess}
                  onChange={(e) => setReworkFormProcess(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                >
                  {PRODUCTION_STAGES.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Rejection / Rework Reason *</label>
                <textarea
                  required
                  rows={2}
                  value={reworkFormReason}
                  onChange={(e) => setReworkFormReason(e.target.value)}
                  placeholder="Describe failure cause..."
                  className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Supervisor Name *</label>
                <input
                  type="text"
                  required
                  value={reworkFormSupervisor}
                  onChange={(e) => setReworkFormSupervisor(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAddReworkModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow"
                >
                  Save Rework Log
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5.5 Production Chart Drilldown Modal */}
      {prodDrilldown && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-bold text-sm sm:text-base text-slate-900">{prodDrilldown.title}</h3>
                <p className="text-xs text-slate-500">{prodDrilldown.subtitle} • Click any row to open Stage Wizard</p>
              </div>
              <button
                onClick={() => setProdDrilldown(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1">
              {prodDrilldown.items.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">No matching stage records found.</p>
              ) : (
                <div className="space-y-2">
                  {prodDrilldown.items.map((it, idx) => (
                    <div
                      key={it.jobCardNo + idx}
                      onClick={() => {
                        setProdDrilldown(null);
                        handleOpenWizard(it.jobCardNo);
                      }}
                      className="p-3 rounded-xl border border-slate-200 hover:border-blue-400 bg-slate-50/70 hover:bg-blue-50/40 cursor-pointer transition flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-blue-600">{it.jobCardNo}</span>
                          <span className="font-bold text-slate-900 truncate">{it.productName}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {it.line} • {it.stageName} • Operator: {it.operator}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="block font-semibold text-slate-700">{it.date}</span>
                        <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                          {it.extra}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6. Individual Panel Report Modal */}
      <PrintablePanelReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        jobCard={selectedReportJobCard}
        onUpdated={() => loadAllData(true)}
      />

      {/* 7. Batch Production Records Modal */}
      <PrintableBatchReportModal
        isOpen={isBatchReportModalOpen}
        onClose={() => setIsBatchReportModalOpen(false)}
        jobCards={batchReportCards}
      />

      {/* 8. Add Assembly Line Modal */}
      <AddAssemblyLineModal
        isOpen={isAddLineModalOpen}
        onClose={() => setIsAddLineModalOpen(false)}
        onSuccess={loadAllData}
        existingCount={assemblyLines.length}
      />

      {/* 9. Database Backup & JSON Import/Export Modal */}
      <ImportExportModal
        isOpen={isImportExportModalOpen}
        onClose={() => setIsImportExportModalOpen(false)}
        onSuccess={loadAllData}
        initialTab={importExportTab}
      />

      {/* 10. Production Fix & Send Back to QC Modal */}
      {resolvingQCAlert && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="font-bold text-base text-slate-900">Fix Defect &amp; Send Back to QC</h3>
                <p className="text-[11px] text-slate-500">
                  {resolvingQCAlert.job_card_no || resolvingQCAlert.item_name} • {resolvingQCAlert.stage}
                </p>
              </div>
              <button
                onClick={() => setResolvingQCAlert(null)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs space-y-1">
              <span className="font-bold text-rose-800 uppercase text-[10px]">QC Defect Reason:</span>
              <p className="font-semibold text-rose-900">{resolvingQCAlert.reason}</p>
            </div>

            <form onSubmit={handleSubmitQCFix} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Corrective Action Taken on Floor *
                </label>
                <textarea
                  required
                  rows={3}
                  value={qcFixActionText}
                  onChange={(e) => setQcFixActionText(e.target.value)}
                  placeholder="Describe what was tightened, replaced, rewired or corrected..."
                  className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Notes for QC Inspector (Optional)
                </label>
                <input
                  type="text"
                  value={qcFixNotesText}
                  onChange={(e) => setQcFixNotesText(e.target.value)}
                  placeholder="Ready on bay / re-test requested..."
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setResolvingQCAlert(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingQCFix}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow flex items-center space-x-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmittingQCFix ? 'Sending...' : 'Send Back to QC'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
