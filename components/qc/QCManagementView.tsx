'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '@/components/AuthContext';
import { qcService } from '@/services/qcService';
import { jobCardService } from '@/services/jobCardService';
import { QCLog, QCRecord, ReworkRecord, QCDashboardMetrics, VerificationStatus, QCStatus, QCChecklistData } from '@/types/qc';
import { JobCard } from '@/types';
import { MetricsCards } from '@/components/qc/MetricsCards';
import { ProcessDoughnutChart } from '@/components/qc/ProcessDoughnutChart';
import { StageBarChart } from '@/components/qc/StageBarChart';
import { DrilldownModal } from '@/components/qc/DrilldownModal';
import { QCItemWizardModal, QCItemForm } from '@/components/qc/QCItemWizardModal';
import { PrintableQCChecklistModal } from '@/components/qc/PrintableQCChecklistModal';
import { createDefaultChecklistData } from '@/data/qcChecklistTemplate';
import { formatDisplayDate, formatDisplayDateTime, formatDurationBetween } from '@/lib/timeUtils';
import {
  Microscope,
  Calendar,
  Filter,
  Plus,
  Trash2,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Printer,
  Download,
  Search,
  RefreshCw,
  Layers,
  ArrowRight,
  ShieldCheck,
  Check,
  ClipboardList,
  Sparkles,
  Link as LinkIcon,
  Bell,
  Zap
} from 'lucide-react';

export function QCManagementView() {
  const { currentUser, isAdmin, isDeveloper, isQCInspector, canView } = useAuth();
  const [activeTab, setActiveTab] = useState<'dashboard' | 'qc-ready' | 'shop-floor' | 'registers' | 'reports'>('dashboard');
  const canDash = isAdmin || canView('qc-dashboard');
  const canShop = isAdmin || canView('qc-shop-floor');
  const canReg = isAdmin || canView('qc-registers');
  const canRep = isAdmin || canView('qc-reports');

  // Filter Period States
  const [period, setPeriod] = useState<string>('30d');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [isCustomDate, setIsCustomDate] = useState<boolean>(false);

  // Data states
  const [metrics, setMetrics] = useState<QCDashboardMetrics | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [productionJobCards, setProductionJobCards] = useState<JobCard[]>([]);

  // Drilldown Modal
  const [isDrilldownOpen, setIsDrilldownOpen] = useState<boolean>(false);
  const [drilldownTitle, setDrilldownTitle] = useState<string>('');
  const [drilldownType, setDrilldownType] = useState<'rework' | 'qc'>('rework');
  const [drilldownItems, setDrilldownItems] = useState<any[]>([]);

  // Shop Floor Form State
  const [logId, setLogId] = useState<string>('');
  const [entryDate, setEntryDate] = useState<string>(new Date().toISOString().substring(0, 10));
  const [employeeName, setEmployeeName] = useState<string>('');
  const [department, setDepartment] = useState<string>('Quality Assurance');
  const [isWeekly, setIsWeekly] = useState<boolean>(false);
  const [weekEnding, setWeekEnding] = useState<string>('');
  const [highlights, setHighlights] = useState<string>('');
  const [challenges, setChallenges] = useState<string>('');
  const [nextPlan, setNextPlan] = useState<string>('');
  const [support, setSupport] = useState<string>('');
  const [stagedItems, setStagedItems] = useState<QCItemForm[]>([]);
  const [isWizardOpen, setIsWizardOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<QCItemForm | null>(null);
  const [editingSavedRecord, setEditingSavedRecord] = useState<boolean>(false);
  const [preselectedJobCard, setPreselectedJobCard] = useState<JobCard | null>(null);
  const [directSaveFromQCReady, setDirectSaveFromQCReady] = useState<boolean>(false);
  const [qcReadySearch, setQcReadySearch] = useState<string>('');
  const [allTimeQCRecords, setAllTimeQCRecords] = useState<any[]>([]);
  const [allTimeReworks, setAllTimeReworks] = useState<any[]>([]);
  const [printChecklistData, setPrintChecklistData] = useState<QCChecklistData | null>(null);
  const [printChecklistMeta, setPrintChecklistMeta] = useState<{ qcRecordId?: string; logId?: string; jobCardNo?: string } | null>(null);
  const [isPrintChecklistOpen, setIsPrintChecklistOpen] = useState<boolean>(false);
  const [isPrintingDossier, setIsPrintingDossier] = useState<boolean>(false);
  const [saveStatusMsg, setSaveStatusMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [isSavingLog, setIsSavingLog] = useState<boolean>(false);

  // Registers State
  const [registerSubTab, setRegisterSubTab] = useState<'qc' | 'defects'>('qc');
  const [registerSearch, setRegisterSearch] = useState<string>('');
  const [registerStageFilter, setRegisterStageFilter] = useState<string>('all');
  const [registerStatusFilter, setRegisterStatusFilter] = useState<string>('all');
  const [allRegisters, setAllRegisters] = useState<{ qcRecords: any[]; reworks: any[] }>({ qcRecords: [], reworks: [] });

  // Load Dashboard Data with optional silent background refresh
  const loadData = useCallback(async (isSilent = false) => {
    if (!isSilent) setIsLoading(true);
    try {
      const activeStart = isCustomDate ? startDate : undefined;
      const activeEnd = isCustomDate ? endDate : undefined;
      const m = await qcService.getDashboardMetrics(isCustomDate ? 'custom' : period, activeStart, activeEnd);
      setMetrics(m);

      const reg = await qcService.getAllRegisters(isCustomDate ? 'custom' : period, activeStart, activeEnd);
      setAllRegisters(reg);

      const allReg = await qcService.getAllRegisters('all');
      setAllTimeQCRecords(allReg.qcRecords);
      setAllTimeReworks(allReg.reworks);

      const jcs = await jobCardService.getAllJobCards();
      setProductionJobCards(jcs);
    } catch (e) {
      console.error('Error loading QC metrics', e);
    } finally {
      if (!isSilent) setIsLoading(false);
    }
  }, [period, isCustomDate, startDate, endDate]);

  useEffect(() => {
    loadData();
    // 3-second live sync for QC Inspection floor
    const interval = setInterval(() => {
      loadData(true);
    }, 3000);
    return () => clearInterval(interval);
  }, [loadData]);

  // Set default inspector name from logged-in user
  useEffect(() => {
    if (currentUser?.full_name && !employeeName) {
      setEmployeeName(currentUser.full_name);
    }
    if (currentUser?.department) {
      setDepartment(currentUser.department);
    }
  }, [currentUser, employeeName]);

  // Enforce granular QC tab permissions from Admin Portal
  useEffect(() => {
    const allowed =
      (activeTab === 'dashboard' && canDash) ||
      ((activeTab === 'qc-ready' || activeTab === 'shop-floor') && canShop) ||
      (activeTab === 'registers' && canReg) ||
      (activeTab === 'reports' && canRep);
    if (!allowed) {
      if (canDash) setActiveTab('dashboard');
      else if (canShop) setActiveTab('qc-ready');
      else if (canReg) setActiveTab('registers');
      else if (canRep) setActiveTab('reports');
    }
  }, [activeTab, canDash, canShop, canReg, canRep]);

  // Drilldown Triggers
  const handleSelectDefectProcess = (processName: string) => {
    const matched = allRegisters.reworks.filter((r) => r.stage?.toLowerCase() === processName.toLowerCase());
    setDrilldownTitle(`Defect Root Cause Investigation: ${processName}`);
    setDrilldownType('rework');
    setDrilldownItems(matched);
    setIsDrilldownOpen(true);
  };

  const handleSelectStageBar = (stageLabel: string) => {
    const rawStage = stageLabel.replace(' (Acc)', '').replace(' (Rej/Rew)', '');
    const matched = allRegisters.qcRecords.filter((q) => q.stage?.toLowerCase() === rawStage.toLowerCase());
    setDrilldownTitle(`Inspection Items in Stage: ${rawStage}`);
    setDrilldownType('qc');
    setDrilldownItems(matched);
    setIsDrilldownOpen(true);
  };

  // Toggle Verification status for defects
  const handleToggleVerification = async (reworkId: string, currentStatus: string) => {
    try {
      await qcService.toggleReworkVerification(reworkId, currentStatus as VerificationStatus);
      await loadData();
    } catch (e) {
      console.error('Failed to update defect verification', e);
    }
  };

  // Approve a fix sent back by Production and close QC Alert while keeping Defect Register history
  const handleApproveFloorCorrection = async (rw: ReworkRecord) => {
    try {
      await qcService.approveProductionCorrectionInQC(
        rw.id,
        rw.qc_record_id,
        currentUser?.full_name || currentUser?.username || 'QC Inspector'
      );
      setSaveStatusMsg({
        type: 'success',
        text: `Verified & Approved correction for ${rw.job_card_no || rw.item_name}. Defect history archived in QC Rework & Defects.`,
      });
      await loadData();
    } catch (e: any) {
      console.error('Failed to approve floor correction', e);
      alert('Error approving floor correction: ' + e.message);
    }
  };

  // Shop Floor: Save Stage Item (or Update Saved Record after Correction, or Direct Save from QC Ready)
  const handleSaveStagedItem = async (item: QCItemForm) => {
    if (editingSavedRecord && item.log_id && item.id) {
      try {
        await qcService.updateQCRecordAfterCorrection(item.id, item, item.reworkDraft);
        setEditingSavedRecord(false);
        setEditingItem(null);
        await loadData();
      } catch (err: any) {
        console.error('Failed to update QC record after correction', err);
        throw err;
      }
      return;
    }

    if (directSaveFromQCReady) {
      setIsSavingLog(true);
      try {
        const inspector = employeeName.trim() || currentUser?.full_name || 'QC Inspector';
        const qcRecordsPayload: QCRecord[] = [
          {
            id: item.id,
            log_id: '',
            stage: item.stage,
            item_name: item.item_name,
            category: item.category,
            in_out: item.in_out,
            serial_no: item.serial_no,
            job_card_no: item.job_card_no || item.serial_no,
            team_vendor: item.team_vendor,
            client: item.client,
            qty: item.qty,
            docs: item.docs,
            inspection_time: item.inspection_time,
            status: item.status,
            remarks: item.remarks,
            checklist_data: item.checklist_data || null,
          },
        ];

        const reworksPayload: ReworkRecord[] = item.reworkDraft
          ? [
              {
                id: `rw-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                log_id: '',
                qc_record_id: item.id,
                job_card_no: item.job_card_no || item.serial_no,
                issue_date: new Date().toISOString().substring(0, 10),
                item_name: item.reworkDraft.item_name || item.item_name,
                team_vendor: item.reworkDraft.team_vendor || item.team_vendor,
                stage: item.reworkDraft.stage || 'Testing',
                defect_type: item.reworkDraft.defect_type || (item.status === 'Rejected' ? 'Rejected' : 'Rework'),
                qty: item.reworkDraft.qty || item.qty,
                reason: item.reworkDraft.reason || 'Defect noted during Final QC',
                root_cause: item.reworkDraft.root_cause || '',
                action_taken: item.reworkDraft.action_taken || '',
                corrective_action: item.reworkDraft.corrective_action || '',
                verification_status: item.reworkDraft.verification_status || 'Pending',
              },
            ]
          : [];

        await qcService.saveLog({
          id: `synchro-qc-ready-${Date.now()}`,
          entry_date: new Date().toISOString().substring(0, 10),
          employee_name: inspector,
          department: department.trim() || 'Quality Assurance',
          is_weekly: false,
          created_by: currentUser?.id,
          qc_records: qcRecordsPayload,
          reworks: reworksPayload,
        });

        if (item.status === 'Accepted' && (item.job_card_no || item.serial_no)) {
          await qcService.resolvePanelQCAlertsAfterAcceptance(
            item.job_card_no || item.serial_no,
            inspector
          );
        }

        setDirectSaveFromQCReady(false);
        setPreselectedJobCard(null);
        setSaveStatusMsg({
          text: `✓ ${item.stage} saved for ${item.serial_no || item.item_name} (${item.status})!`,
          type: 'success',
        });
        await loadData();
        setTimeout(() => setSaveStatusMsg(null), 4000);
      } catch (err: any) {
        console.error('Error saving direct QC Ready inspection:', err);
        throw err;
      } finally {
        setIsSavingLog(false);
      }
      return;
    }

    setStagedItems((prev) => {
      const idx = prev.findIndex((i) => i.id === item.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = item;
        return copy;
      }
      return [...prev, item];
    });
  };

  const handleOpenPrintChecklistForRecord = (q: any) => {
    const baseData: QCChecklistData = q.checklist_data
      ? {
          ...q.checklist_data,
          clientNameCode: q.checklist_data.clientNameCode || q.client || '',
          inspectionDate: q.checklist_data.inspectionDate || q.log_date || new Date().toISOString().substring(0, 10),
          panelType: q.checklist_data.panelType || q.in_out || 'Indoor',
          qty: q.checklist_data.qty || q.qty || 1,
          panelName: q.checklist_data.panelName || q.item_name || '',
          panelSrNo: q.checklist_data.panelSrNo || q.serial_no || q.job_card_no || '',
          vendorName: q.checklist_data.vendorName || q.team_vendor || '',
          inspectorName: q.checklist_data.inspectorName || q.employee_name || '',
          remarks: q.checklist_data.remarks || q.remarks || '',
        }
      : createDefaultChecklistData({
          clientNameCode: q.client || '',
          inspectionDate: q.log_date || new Date().toISOString().substring(0, 10),
          panelType: q.in_out || 'Indoor',
          qty: q.qty || 1,
          panelName: q.item_name || '',
          panelSrNo: q.serial_no || q.job_card_no || '',
          vendorName: q.team_vendor || '',
          inspectorName: q.employee_name || '',
        });
    setPrintChecklistData(baseData);
    setPrintChecklistMeta({
      qcRecordId: q.id,
      logId: q.log_id,
      jobCardNo: q.job_card_no || q.serial_no,
    });
    setIsPrintChecklistOpen(true);
  };

  const handleOpenEditSavedRecord = (q: any) => {
    const linkedRework = allRegisters.reworks.find((r) => r.qc_record_id === q.id);
    setEditingSavedRecord(true);
    setEditingItem({
      ...q,
      reworkDraft: linkedRework || undefined,
    });
    setIsWizardOpen(true);
  };

  const handleDeleteStagedItem = (id: string) => {
    setStagedItems((prev) => prev.filter((i) => i.id !== id));
  };

  // Save Complete Daily/Weekly QC Log
  const handleSaveCompleteLog = async () => {
    if (!employeeName.trim()) {
      setSaveStatusMsg({ text: 'Inspector name is required.', type: 'error' });
      return;
    }
    if (stagedItems.length === 0) {
      setSaveStatusMsg({ text: 'Please add at least 1 inspected panel item.', type: 'error' });
      return;
    }

    setIsSavingLog(true);
    setSaveStatusMsg(null);
    try {
      const qcRecordsPayload: QCRecord[] = stagedItems.map((item) => ({
        id: item.id,
        log_id: logId,
        stage: item.stage,
        item_name: item.item_name,
        category: item.category,
        in_out: item.in_out,
        serial_no: item.serial_no,
        job_card_no: item.job_card_no || item.serial_no,
        team_vendor: item.team_vendor,
        client: item.client,
        qty: item.qty,
        docs: item.docs,
        inspection_time: item.inspection_time,
        status: item.status,
        remarks: item.remarks,
        checklist_data: item.checklist_data || null,
      }));

      const reworksPayload: ReworkRecord[] = stagedItems
        .filter((item) => item.reworkDraft)
        .map((item) => ({
          id: `rw-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          log_id: logId,
          qc_record_id: item.id,
          job_card_no: item.job_card_no || item.serial_no,
          issue_date: entryDate,
          item_name: item.reworkDraft?.item_name || item.item_name,
          team_vendor: item.reworkDraft?.team_vendor || item.team_vendor,
          stage: item.reworkDraft?.stage || 'Wiring',
          defect_type: item.reworkDraft?.defect_type || (item.status === 'Rejected' ? 'Rejected' : 'Rework'),
          qty: item.reworkDraft?.qty || item.qty,
          reason: item.reworkDraft?.reason || 'Defect noted during QC',
          root_cause: item.reworkDraft?.root_cause || '',
          action_taken: item.reworkDraft?.action_taken || '',
          corrective_action: item.reworkDraft?.corrective_action || '',
          verification_status: item.reworkDraft?.verification_status || 'Pending',
        }));

      await qcService.saveLog({
        id: logId || `synchro-entry-${Date.now()}`,
        entry_date: entryDate,
        employee_name: employeeName.trim(),
        department: department.trim(),
        is_weekly: isWeekly,
        week_ending: weekEnding,
        highlights,
        challenges,
        next_plan: nextPlan,
        support,
        created_by: currentUser?.id,
        qc_records: qcRecordsPayload,
        reworks: reworksPayload,
      });

      setSaveStatusMsg({ text: '✓ QC Inspection Log successfully saved & synced with Supabase!', type: 'success' });
      setStagedItems([]);
      setLogId('');
      await loadData();

      setTimeout(() => {
        setActiveTab('dashboard');
        setSaveStatusMsg(null);
      }, 1500);
    } catch (err: any) {
      console.error('Error saving QC log', err);
      setSaveStatusMsg({ text: 'Error saving log: ' + err.message, type: 'error' });
    } finally {
      setIsSavingLog(false);
    }
  };

  // Filtered registers
  const filteredQCRecords = allRegisters.qcRecords.filter((q) => {
    const matchSearch =
      registerSearch === '' ||
      q.item_name?.toLowerCase().includes(registerSearch.toLowerCase()) ||
      q.serial_no?.toLowerCase().includes(registerSearch.toLowerCase()) ||
      q.client?.toLowerCase().includes(registerSearch.toLowerCase());
    const matchStage = registerStageFilter === 'all' || q.stage === registerStageFilter;
    const matchStatus = registerStatusFilter === 'all' || q.status === registerStatusFilter;
    return matchSearch && matchStage && matchStatus;
  });

  const sentToQCAlerts = allTimeReworks.filter((r) => r.floor_status === 'sent_to_qc');
  const sentToQCIds = new Set(sentToQCAlerts.map((r) => r.id));
  const mergedReworks = [
    ...sentToQCAlerts,
    ...allRegisters.reworks.filter((r) => !sentToQCIds.has(r.id)),
  ];

  const filteredReworks = mergedReworks.filter((r) => {
    const matchSearch =
      registerSearch === '' ||
      r.item_name?.toLowerCase().includes(registerSearch.toLowerCase()) ||
      r.job_card_no?.toLowerCase().includes(registerSearch.toLowerCase()) ||
      r.reason?.toLowerCase().includes(registerSearch.toLowerCase()) ||
      r.team_vendor?.toLowerCase().includes(registerSearch.toLowerCase());
    const matchStatus =
      registerStatusFilter === 'all' ||
      (registerStatusFilter === 'OK' && r.verification_status === 'OK') ||
      (registerStatusFilter === 'Pending' && r.verification_status !== 'OK');
    return matchSearch && matchStatus;
  });

  // Panels that finished Stickering & Labeling (stage_idx >= 7) and are awaiting Final QC Accepted
  const qcReadyPanels = productionJobCards.filter((jc) => {
    if (jc.current_stage_idx < 7) return false;
    if (jc.status === 'dispatched') return false;
    const targetNo = (jc.job_card_no || '').trim().toUpperCase();
    const alreadyAcceptedFinal = allTimeQCRecords.some(
      (q) =>
        ((q.job_card_no || '').trim().toUpperCase() === targetNo ||
          (q.serial_no || '').trim().toUpperCase() === targetNo) &&
        q.stage === 'Final QC' &&
        q.status === 'Accepted'
    );
    return !alreadyAcceptedFinal;
  });

  const filteredQCReadyPanels = qcReadyPanels.filter((jc) => {
    const s = qcReadySearch.trim().toLowerCase();
    if (!s) return true;
    return (
      jc.job_card_no?.toLowerCase().includes(s) ||
      jc.product_name?.toLowerCase().includes(s) ||
      jc.customer_code?.toLowerCase().includes(s) ||
      jc.assemblyLine?.toLowerCase().includes(s)
    );
  });

  const openLogDrilldown = (log: NonNullable<typeof metrics>['logs'][number]) => {
    setDrilldownTitle(`Log: ${log.entry_date} by ${log.employee_name}`);
    setDrilldownType('qc');
    setDrilldownItems(
      (log.qc_records || []).map((q) => ({
        ...q,
        log_date: log.entry_date,
        employee_name: log.employee_name,
      }))
    );
    setIsDrilldownOpen(true);
  };

  const handleDeleteLog = async (log: NonNullable<typeof metrics>['logs'][number]) => {
    if (confirm(`Delete QC log from ${log.entry_date}?`)) {
      await qcService.deleteLog(log.id);
      loadData();
    }
  };

  return (
    <div className="w-full max-w-full px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 md:pb-8 space-y-4 sm:space-y-5 animate-in fade-in overflow-x-hidden">
      {/* Top Header Bar */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 shadow-xs border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 print:hidden">
        <div className="flex items-center space-x-3 min-w-0">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100 shadow-xs shrink-0">
            <Microscope className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-xl font-bold text-slate-900 tracking-tight truncate">
                Quality Control &amp; Testing
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                PostgreSQL Synced
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 truncate">
              Shop floor inspection, defect registers &amp; F-QC-04 checksheets
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => loadData()}
            className="p-2.5 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 rounded-xl border border-slate-200 shadow-xs transition"
            title="Refresh QC Metrics"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          {canShop && (
            <button
              onClick={() => {
                setStagedItems([]);
                setActiveTab('shop-floor');
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xs transition flex items-center space-x-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>New Shop Floor QC</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Notification Alert when Production Panels finish Stickering & Labeling */}
      {canShop && qcReadyPanels.length > 0 && activeTab !== 'qc-ready' && (
        <div className="bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border border-amber-300 rounded-2xl p-3.5 sm:p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden animate-in fade-in">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs animate-pulse">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs sm:text-sm font-extrabold text-amber-950">
                {qcReadyPanels.length} Panel{qcReadyPanels.length > 1 ? 's' : ''} Ready for Final QC Inspection!
              </h4>
              <p className="text-[11px] text-amber-800">
                Stickering &amp; Labeling completed in Production — ready for F-QC-04 checksheet &amp; testing clearance.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('qc-ready')}
            className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-4 py-2 rounded-xl text-xs shadow-xs transition flex items-center justify-center space-x-1.5 shrink-0"
          >
            <Zap className="w-4 h-4" />
            <span>Open QC Ready Queue ({qcReadyPanels.length})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* QC Sub-Navigation Tabs (Desktop & Tablet) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2 print:hidden">
        <div className="hidden md:flex flex-wrap gap-1.5 sm:gap-2">
          {canDash && (
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition flex items-center space-x-2 ${
                activeTab === 'dashboard'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200'
              }`}
            >
              <Microscope className="w-4 h-4" />
              <span>QC Dashboard &amp; Analytics</span>
            </button>
          )}

          {canShop && (
            <button
              onClick={() => setActiveTab('qc-ready')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition flex items-center space-x-2 ${
                activeTab === 'qc-ready'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : qcReadyPanels.length > 0
                  ? 'bg-amber-50 text-amber-900 hover:bg-amber-100 border border-amber-300'
                  : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200'
              }`}
            >
              <Bell className="w-4 h-4" />
              <span>QC Ready</span>
              {qcReadyPanels.length > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                    activeTab === 'qc-ready' ? 'bg-white text-amber-700' : 'bg-amber-600 text-white'
                  }`}
                >
                  {qcReadyPanels.length}
                </span>
              )}
            </button>
          )}

          {canShop && (
            <button
              onClick={() => setActiveTab('shop-floor')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition flex items-center space-x-2 ${
                activeTab === 'shop-floor'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>Shop Floor Entry</span>
              {stagedItems.length > 0 && (
                <span className="bg-emerald-500 text-white text-[10px] px-1.5 py-0.2 rounded-full font-bold">
                  {stagedItems.length}
                </span>
              )}
            </button>
          )}

          {canReg && (
            <button
              onClick={() => setActiveTab('registers')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition flex items-center space-x-2 ${
                activeTab === 'registers'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>QC &amp; Defect Registers</span>
              {sentToQCAlerts.length > 0 && (
                <span className="bg-indigo-600 text-white text-[10px] px-1.5 py-0.5 rounded-full font-extrabold animate-pulse">
                  {sentToQCAlerts.length} Fixed
                </span>
              )}
            </button>
          )}

          {canRep && (
            <button
              onClick={() => setActiveTab('reports')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition flex items-center space-x-2 ${
                activeTab === 'reports'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200'
              }`}
            >
              <Printer className="w-4 h-4" />
              <span>A4 Quality Dossier</span>
            </button>
          )}
        </div>

        {/* Global Date Filter Controls */}
        {activeTab === 'dashboard' && (
          <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-2xl border border-slate-200 text-xs shadow-2xs">
            <button
              onClick={() => {
                setIsCustomDate(false);
                setPeriod('all');
              }}
              className={`px-2.5 py-1 rounded-xl font-semibold transition ${
                !isCustomDate && period === 'all' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Time
            </button>
            <button
              onClick={() => {
                setIsCustomDate(false);
                setPeriod('today');
              }}
              className={`px-2.5 py-1 rounded-xl font-semibold transition ${
                !isCustomDate && period === 'today' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Today
            </button>
            <button
              onClick={() => {
                setIsCustomDate(false);
                setPeriod('7d');
              }}
              className={`px-2.5 py-1 rounded-xl font-semibold transition ${
                !isCustomDate && period === '7d' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              7 Days
            </button>
            <button
              onClick={() => {
                setIsCustomDate(false);
                setPeriod('30d');
              }}
              className={`px-2.5 py-1 rounded-xl font-semibold transition ${
                !isCustomDate && period === '30d' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              30 Days
            </button>
            <button
              onClick={() => {
                setIsCustomDate(false);
                setPeriod('90d');
              }}
              className={`px-2.5 py-1 rounded-xl font-semibold transition ${
                !isCustomDate && period === '90d' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              90 Days
            </button>
            <button
              onClick={() => setIsCustomDate(!isCustomDate)}
              className={`px-2.5 py-1 rounded-xl font-semibold transition flex items-center space-x-1 ${
                isCustomDate ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Specific Dates</span>
            </button>
          </div>
        )}
      </div>

      {/* Custom Date Range Bar */}
      {activeTab === 'dashboard' && isCustomDate && (
        <div className="bg-white border border-slate-200 p-3 rounded-2xl flex flex-wrap items-center gap-3 text-xs shadow-xs animate-in fade-in">
          <span className="font-bold text-slate-700 flex items-center space-x-1.5">
            <Filter className="w-4 h-4 text-blue-600" />
            <span>Select Specific Inspection Range:</span>
          </span>
          <div className="flex items-center space-x-2">
            <label className="text-slate-500 font-medium">From:</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1 text-xs text-slate-800"
            />
          </div>
          <div className="flex items-center space-x-2">
            <label className="text-slate-500 font-medium">To:</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1 text-xs text-slate-800"
            />
          </div>
          <button
            onClick={() => loadData()}
            className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 rounded-xl font-semibold shadow-xs transition"
          >
            Apply Filter
          </button>
        </div>
      )}

      {/* ================= VIEW 1: QC DASHBOARD ================= */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          {metrics && (
            <MetricsCards
              totalQC={metrics.totalQCItems}
              totalDefects={metrics.totalDefects}
              passRate={metrics.passRate}
              defectRate={metrics.defectRate}
              verifiedOK={metrics.verifiedOKCount}
              pendingDefects={metrics.pendingDefectsCount}
            />
          )}

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {metrics && (
              <ProcessDoughnutChart
                data={metrics.processWiseDefects}
                onSelectStage={handleSelectDefectProcess}
              />
            )}
            {metrics && (
              <StageBarChart
                data={metrics.stageWiseInspections}
                onSelectStage={handleSelectStageBar}
              />
            )}
          </div>

          {/* Recent QC Inspection Logs */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/50">
              <div className="min-w-0">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">QC Inspection Log History</h3>
                <p className="text-xs text-slate-500">All registered shop floor quality inspection dossiers</p>
              </div>
              <span className="text-xs text-slate-600 font-semibold bg-white border border-slate-200 px-3 py-1 rounded-xl shadow-2xs whitespace-nowrap shrink-0">
                Showing {metrics?.logs.length || 0} Logs
              </span>
            </div>

            {/* Mobile Card View (< md) */}
            <div className="md:hidden p-3 space-y-2.5">
              {!metrics || metrics.logs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 border border-slate-200 rounded-xl">
                  No inspection logs recorded for this period.
                </div>
              ) : (
                metrics.logs.map((log) => {
                  const totalQty = (log.qc_records || []).reduce((acc, q) => acc + (q.qty || 1), 0);
                  const defectQty = (log.reworks || []).reduce((acc, r) => acc + (r.qty || 1), 0);

                  return (
                    <div
                      key={log.id}
                      className="border border-slate-200 rounded-2xl p-3.5 bg-slate-50/50 space-y-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-900 text-sm whitespace-nowrap">
                              {formatDisplayDate(log.entry_date)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                                log.is_weekly
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : 'bg-blue-50 text-blue-700 border-blue-200'
                              }`}
                            >
                              {log.is_weekly ? 'Weekly Summary' : 'Daily Floor Log'}
                            </span>
                          </div>
                          <p className="font-semibold text-slate-800 mt-1 truncate">{log.employee_name}</p>
                          <p className="text-[11px] text-slate-500 truncate">{log.department}</p>
                        </div>

                        <span
                          className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border whitespace-nowrap shrink-0 ${
                            defectQty > 0
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {defectQty} Defects
                        </span>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-200/80 gap-2">
                        <span className="font-semibold text-blue-600 whitespace-nowrap">
                          {totalQty} Panels / Items
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => openLogDrilldown(log)}
                            className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl font-semibold transition whitespace-nowrap"
                          >
                            View Items
                          </button>
                          {(isAdmin || isDeveloper) && (
                            <button
                              onClick={() => handleDeleteLog(log)}
                              className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-xl border border-transparent hover:border-rose-200 transition"
                              title="Delete Log"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table View (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200">
                    <th className="p-3.5">Log Date</th>
                    <th className="p-3.5">Type</th>
                    <th className="p-3.5">Inspector</th>
                    <th className="p-3.5">Inspected Panels</th>
                    <th className="p-3.5">Defects</th>
                    <th className="p-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {!metrics || metrics.logs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-500">
                        No inspection logs recorded for this period.
                      </td>
                    </tr>
                  ) : (
                    metrics.logs.map((log) => {
                      const totalQty = (log.qc_records || []).reduce((acc, q) => acc + (q.qty || 1), 0);
                      const defectQty = (log.reworks || []).reduce((acc, r) => acc + (r.qty || 1), 0);

                      return (
                        <tr key={log.id} className="hover:bg-slate-50/70 transition">
                          <td className="p-3.5 font-semibold text-slate-900 whitespace-nowrap">
                            {formatDisplayDate(log.entry_date)}
                          </td>
                          <td className="p-3.5 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                                log.is_weekly
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : 'bg-blue-50 text-blue-700 border-blue-200'
                              }`}
                            >
                              {log.is_weekly ? 'Weekly Summary' : 'Daily Floor Log'}
                            </span>
                          </td>
                          <td className="p-3.5">
                            <span className="font-semibold text-slate-800">{log.employee_name}</span>
                            <span className="text-[10px] text-slate-400 block">{log.department}</span>
                          </td>
                          <td className="p-3.5 font-semibold text-blue-600 whitespace-nowrap">
                            {totalQty} Panels / Items
                          </td>
                          <td className="p-3.5 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold text-[10px] border whitespace-nowrap ${
                                defectQty > 0
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              {defectQty} Defects
                            </span>
                          </td>
                          <td className="p-3.5 text-right space-x-2 whitespace-nowrap">
                            <button
                              onClick={() => openLogDrilldown(log)}
                              className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg font-semibold transition"
                            >
                              View Items
                            </button>
                            {(isAdmin || isDeveloper) && (
                              <button
                                onClick={() => handleDeleteLog(log)}
                                className="p-1 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded transition"
                                title="Delete Log"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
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
      )}

      {/* ================= VIEW 1.5: QC READY QUEUE ================= */}
      {activeTab === 'qc-ready' && (
        <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200/90 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h3 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                <Bell className="w-5 h-5 text-amber-600" />
                <span>QC Ready Queue (Stickering &amp; Labeling Completed)</span>
              </h3>
              <p className="text-xs text-slate-500">
                Panels that finished Label / Sticker Fixing and are awaiting Final QC F-QC-04 Inspection
              </p>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search Job Card No or Panel Name..."
                value={qcReadySearch}
                onChange={(e) => setQcReadySearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-xl text-xs bg-slate-50 border border-slate-200 text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {saveStatusMsg && (
            <div
              className={`p-3 rounded-2xl text-xs font-semibold flex items-center space-x-2 ${
                saveStatusMsg.type === 'success'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border border-rose-200 text-rose-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{saveStatusMsg.text}</span>
            </div>
          )}

          {filteredQCReadyPanels.length === 0 ? (
            <div className="p-10 text-center space-y-2 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <h4 className="font-bold text-slate-800 text-sm">All Caught Up!</h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                No panels are currently waiting for Final QC. As soon as Production completes Stickering &amp; Labeling on any panel, it will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {filteredQCReadyPanels.map((jc) => {
                const latestRework = allTimeQCRecords.find(
                  (q) =>
                    (q.job_card_no === jc.job_card_no || q.serial_no === jc.job_card_no) &&
                    q.stage === 'Final QC' &&
                    q.status !== 'Accepted'
                );

                return (
                  <div
                    key={jc.id}
                    className="border border-amber-200 bg-amber-50/20 rounded-2xl p-4 shadow-xs hover:shadow-md transition flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-extrabold text-xs text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-200">
                          {jc.job_card_no}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            latestRework
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-100 text-amber-800 border-amber-300'
                          }`}
                        >
                          {latestRework ? `Needs ${latestRework.status} Re-Check` : 'Ready for Final QC'}
                        </span>
                      </div>

                      <h4 className="font-bold text-slate-900 text-sm leading-snug">{jc.product_name}</h4>
                      <div className="text-[11px] text-slate-600 space-y-0.5">
                        <p>
                          <strong>Line:</strong> {jc.assemblyLine} • <strong>Stage:</strong>{' '}
                          <span className="text-blue-700 font-semibold">{jc.current_stage}</span>
                        </p>
                        <p>
                          <strong>Client:</strong> {jc.customer_code || 'Internal'} • <strong>Qty:</strong> {jc.lot_qty || 1}
                        </p>
                        <p>
                          <strong>Supervisor:</strong> {jc.supervisor_name || '—'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingSavedRecord(false);
                        setEditingItem(null);
                        setPreselectedJobCard(jc);
                        setDirectSaveFromQCReady(true);
                        setIsWizardOpen(true);
                      }}
                      className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs shadow-xs transition flex items-center justify-center space-x-1.5"
                    >
                      <ClipboardList className="w-4 h-4" />
                      <span>Perform Final QC (F-QC-04)</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= VIEW 2: SHOP FLOOR ENTRY ================= */}
      {activeTab === 'shop-floor' && (
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200 gap-3">
            <div>
              <h3 className="font-bold text-slate-900 text-base">Shop Floor QC Logging Console</h3>
              <p className="text-xs text-slate-500">Record incoming, in-process, or final panel inspections</p>
            </div>
            <button
              onClick={() => {
                setEditingSavedRecord(false);
                setEditingItem(null);
                setIsWizardOpen(true);
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xs transition flex items-center space-x-1.5 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Add Inspection Item</span>
            </button>
          </div>

          {saveStatusMsg && (
            <div
              className={`p-3 rounded-2xl text-xs font-semibold flex items-center space-x-2 ${
                saveStatusMsg.type === 'success'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border border-rose-200 text-rose-800'
              }`}
            >
              {saveStatusMsg.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{saveStatusMsg.text}</span>
            </div>
          )}

          {/* Header Metadata Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Inspection Date *</label>
              <input
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Inspector Full Name *</label>
              <input
                type="text"
                required
                value={employeeName}
                onChange={(e) => setEmployeeName(e.target.value)}
                placeholder="e.g. Dipen Malli"
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Staged QC Items Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-xs uppercase tracking-wider text-slate-700">
                Inspected Items Queue ({stagedItems.length})
              </h4>
              <span className="text-[11px] text-slate-500">
                Click item to edit before final submission
              </span>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200">
                    <th className="p-3">Stage</th>
                    <th className="p-3">Item / Panel</th>
                    <th className="p-3">Serial / JC #</th>
                    <th className="p-3">Client / Vendor</th>
                    <th className="p-3">Qty</th>
                    <th className="p-3">Verdict</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {stagedItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        No inspection items added yet. Click &quot;Add Inspection Item&quot; to begin.
                      </td>
                    </tr>
                  ) : (
                    stagedItems.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70 transition">
                        <td className="p-3 font-semibold text-slate-800">{item.stage}</td>
                        <td className="p-3 font-semibold text-slate-900">{item.item_name}</td>
                        <td className="p-3 font-mono text-blue-600">{item.serial_no || '-'}</td>
                        <td className="p-3 text-slate-600">{item.client || '-'}</td>
                        <td className="p-3 font-bold text-slate-900">{item.qty}</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[10px] border ${
                              item.status === 'Accepted'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : item.status === 'Rework'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="p-3 text-right space-x-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingItem(item);
                              setIsWizardOpen(true);
                            }}
                            className="p-1 text-slate-400 hover:text-blue-600 rounded"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteStagedItem(item.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Submit Action */}
          <div className="flex justify-end pt-3 border-t border-slate-200">
            <button
              type="button"
              disabled={isSavingLog || stagedItems.length === 0}
              onClick={handleSaveCompleteLog}
              className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-6 py-2.5 rounded-xl text-xs font-semibold shadow-xs transition flex items-center space-x-2"
            >
              <Check className="w-4 h-4" />
              <span>{isSavingLog ? 'Saving Log to Database...' : 'Commit & Save Floor QC Log'}</span>
            </button>
          </div>
        </div>
      )}

      {/* ================= VIEW 3: REGISTERS ================= */}
      {activeTab === 'registers' && (
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-sm space-y-4">
          {saveStatusMsg && (
            <div
              className={`p-3 rounded-2xl text-xs font-semibold flex items-center space-x-2 ${
                saveStatusMsg.type === 'success'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border border-rose-200 text-rose-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{saveStatusMsg.text}</span>
            </div>
          )}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setRegisterSubTab('qc')}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition border ${
                  registerSubTab === 'qc'
                    ? 'bg-blue-600 text-white shadow-xs border-blue-600'
                    : 'bg-white text-slate-600 hover:text-slate-900 border-slate-200'
                }`}
              >
                Master QC Register ({filteredQCRecords.length})
              </button>

              <button
                onClick={() => setRegisterSubTab('defects')}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition border ${
                  registerSubTab === 'defects'
                    ? 'bg-rose-600 text-white shadow-xs border-rose-600'
                    : 'bg-white text-slate-600 hover:text-slate-900 border-slate-200'
                }`}
              >
                Defect Monitoring Register ({filteredReworks.length})
              </button>
            </div>

            {/* Search Box */}
            <div className="relative min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search panel, serial, client..."
                value={registerSearch}
                onChange={(e) => setRegisterSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-xl text-xs bg-slate-50 border border-slate-200 text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Sub-Tab A: Master QC Register */}
          {registerSubTab === 'qc' && (
            <>
              {/* Mobile Card View */}
              <div className="md:hidden space-y-2.5">
                {filteredQCRecords.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 border border-slate-200 rounded-xl">
                    No records match the active criteria.
                  </div>
                ) : (
                  filteredQCRecords.map((q, idx) => (
                    <div key={idx} className="border border-slate-200 rounded-2xl p-3.5 bg-slate-50/50 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[11px] font-bold text-blue-600">
                            {q.serial_no || q.job_card_no || '—'}
                          </span>
                          <h4 className="font-bold text-slate-900 text-sm">{q.item_name}</h4>
                          <p className="text-[11px] text-slate-500">
                            {q.log_date} • {q.stage} • {q.client || 'Internal'}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border shrink-0 ${
                            q.status === 'Accepted'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : q.status === 'Rework'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {q.status}
                        </span>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-200/80 gap-2">
                        <span className="text-[11px] text-slate-500">Inspector: {q.employee_name}</span>
                        <div className="flex items-center space-x-1.5">
                          {q.stage === 'Final QC' ? (
                            <button
                              type="button"
                              onClick={() => handleOpenPrintChecklistForRecord(q)}
                              className="px-2.5 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-xl text-[11px] font-semibold flex items-center space-x-1"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Print F-QC-04</span>
                            </button>
                          ) : (
                            <span className="px-2 py-1 text-[10px] font-semibold rounded-lg bg-slate-100 text-slate-500">
                              {q.stage} Log
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenEditSavedRecord(q)}
                            className="px-2.5 py-1.5 bg-blue-600 text-white rounded-xl text-[11px] font-bold flex items-center space-x-1"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{q.status !== 'Accepted' ? 'Update Correction' : 'Edit'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200">
                      <th className="p-3">Log Date</th>
                      <th className="p-3">Stage</th>
                      <th className="p-3">Item / Panel</th>
                      <th className="p-3">Serial # / JC</th>
                      <th className="p-3">Client</th>
                      <th className="p-3">Vendor</th>
                      <th className="p-3">Qty</th>
                      <th className="p-3">Verdict</th>
                      <th className="p-3">Inspector</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {filteredQCRecords.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="p-8 text-center text-slate-500">
                          No records match the active criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredQCRecords.map((q, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/70 transition">
                          <td className="p-3 whitespace-nowrap">{q.log_date}</td>
                          <td className="p-3 font-semibold text-slate-800">{q.stage}</td>
                          <td className="p-3 font-bold text-slate-900">{q.item_name}</td>
                          <td className="p-3 font-mono text-blue-600">{q.serial_no || '-'}</td>
                          <td className="p-3 text-slate-600">{q.client || '-'}</td>
                          <td className="p-3 text-slate-600">{q.team_vendor || '-'}</td>
                          <td className="p-3 font-bold text-slate-900">{q.qty}</td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold text-[10px] border ${
                                q.status === 'Accepted'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : q.status === 'Rework'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              {q.status}
                            </span>
                          </td>
                          <td className="p-3 text-slate-500">{q.employee_name}</td>
                          <td className="p-3 text-right whitespace-nowrap space-x-1">
                            {q.stage === 'Final QC' && (
                              <button
                                type="button"
                                onClick={() => handleOpenPrintChecklistForRecord(q)}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold inline-flex items-center space-x-1"
                                title="Print F-QC-04 Checksheet"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>Print F-QC-04</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenEditSavedRecord(q)}
                              className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-[11px] font-semibold inline-flex items-center space-x-1"
                              title="Inspect / Update After Correction"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{q.status !== 'Accepted' ? 'Update' : 'Edit'}</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Sub-Tab B: Defect Monitoring Register */}
          {registerSubTab === 'defects' && (
            <>
              {sentToQCAlerts.length > 0 && (
                <div className="mb-3 bg-indigo-50 border border-indigo-200 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center space-x-2.5">
                    <Bell className="w-4 h-4 text-indigo-600 animate-pulse shrink-0" />
                    <span className="text-xs font-bold text-indigo-950">
                      {sentToQCAlerts.length} panel(s) corrected by Production and sent back for QC Verification &amp; Approval.
                    </span>
                  </div>
                </div>
              )}

              {/* Mobile Card View */}
              <div className="md:hidden space-y-2.5">
                {filteredReworks.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 border border-slate-200 rounded-xl">
                    No defects found.
                  </div>
                ) : (
                  filteredReworks.map((r, idx) => {
                    const raisedAt = r.created_at || r.issue_date;
                    const doneAt = r.floor_fixed_at || (r.verification_status === 'OK' ? r.updated_at : null);
                    const reworkDuration = formatDurationBetween(raisedAt, doneAt);
                    return (
                    <div
                      key={idx}
                      className={`border rounded-2xl p-3.5 space-y-2 text-xs ${
                        r.floor_status === 'sent_to_qc'
                          ? 'border-indigo-300 bg-indigo-50/40'
                          : 'border-rose-200/80 bg-rose-50/30'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                            {r.job_card_no && (
                              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                {r.job_card_no}
                              </span>
                            )}
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                r.verification_status === 'OK'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : r.floor_status === 'sent_to_qc'
                                  ? 'bg-indigo-100 text-indigo-800 border-indigo-300 animate-pulse'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              {r.verification_status === 'OK'
                                ? 'QC Approved'
                                : r.floor_status === 'sent_to_qc'
                                ? 'Fixed by Floor • Verify'
                                : 'Waiting Floor Fix'}
                            </span>
                            {reworkDuration && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                ⏱ {reworkDuration}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-semibold text-slate-500 block">
                            Raised: {formatDisplayDateTime(raisedAt)} • {r.stage} • Qty: {r.qty}
                          </span>
                          {doneAt && (
                            <span className="text-[10px] font-semibold text-emerald-700 block">
                              Rework Done: {formatDisplayDateTime(doneAt)}
                            </span>
                          )}
                          <h4 className="font-bold text-slate-900 text-sm">{r.item_name}</h4>
                          <p className="font-semibold text-rose-600 text-xs mt-0.5">{r.reason}</p>
                        </div>
                      </div>
                      {(r.root_cause || r.action_taken || r.corrective_action || r.floor_fixed_by) && (
                        <div className="text-[11px] text-slate-600 space-y-0.5 pt-1 border-t border-rose-100">
                          {r.root_cause && <p><strong>Root Cause:</strong> {r.root_cause}</p>}
                          {r.action_taken && <p><strong>Floor Action:</strong> {r.action_taken}</p>}
                          {r.floor_fixed_by && <p className="text-indigo-700"><strong>Corrected By:</strong> {r.floor_fixed_by}</p>}
                          {r.floor_notes && <p className="text-indigo-700"><strong>Floor Notes:</strong> {r.floor_notes}</p>}
                          {r.corrective_action && <p className="text-emerald-700"><strong>QC Final Note:</strong> {r.corrective_action}</p>}
                        </div>
                      )}
                      <div className="pt-1.5 flex flex-wrap items-center justify-end gap-1.5">
                        {r.verification_status !== 'OK' && (
                          <button
                            type="button"
                            onClick={() => handleApproveFloorCorrection(r)}
                            className="px-3 py-1.5 rounded-xl font-bold text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition"
                          >
                            ✓ Approve Floor Fix &amp; Save
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleVerification(r.id, r.verification_status)}
                          className={`px-3 py-1.5 rounded-xl font-bold text-[11px] transition shadow-xs border ${
                            r.verification_status === 'OK'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {r.verification_status === 'OK' ? '✓ VERIFIED OK' : '⏳ Toggle OK'}
                        </button>
                      </div>
                    </div>
                  );
                  })
                )}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-rose-600 text-[11px] font-bold uppercase tracking-wider border-b border-rose-100">
                    <th className="p-3">Raised / Rework Time</th>
                    <th className="p-3">Item / Panel &amp; JC</th>
                    <th className="p-3">Stage</th>
                    <th className="p-3">Defect Reason &amp; Root Cause</th>
                    <th className="p-3">Production Action &amp; Loop Status</th>
                    <th className="p-3">Qty</th>
                    <th className="p-3 text-center">Verification Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {filteredReworks.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        No defects found.
                      </td>
                    </tr>
                  ) : (
                    filteredReworks.map((r, idx) => {
                      const raisedAt = r.created_at || r.issue_date;
                      const doneAt = r.floor_fixed_at || (r.verification_status === 'OK' ? r.updated_at : null);
                      const reworkDuration = formatDurationBetween(raisedAt, doneAt);
                      return (
                      <tr key={idx} className={`transition ${r.floor_status === 'sent_to_qc' ? 'bg-indigo-50/40 hover:bg-indigo-50/70' : 'hover:bg-slate-50/70'}`}>
                        <td className="p-3 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{formatDisplayDateTime(raisedAt)}</div>
                          {doneAt ? (
                            <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                              Done: {formatDisplayDateTime(doneAt)}
                            </div>
                          ) : (
                            <div className="text-[10px] text-amber-600 font-semibold mt-0.5">Rework Pending</div>
                          )}
                          {reworkDuration && (
                            <span className="inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                              ⏱ Took {reworkDuration}
                            </span>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="font-bold text-slate-900">{r.item_name}</div>
                          {r.job_card_no && (
                            <span className="inline-block mt-0.5 font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                              {r.job_card_no}
                            </span>
                          )}
                        </td>
                        <td className="p-3 font-semibold text-slate-800">{r.stage}</td>
                        <td className="p-3">
                          <p className="font-semibold text-rose-600">{r.reason}</p>
                          {r.root_cause && <p className="text-[10px] text-slate-500">Root Cause: {r.root_cause}</p>}
                        </td>
                        <td className="p-3 space-y-1">
                          <div>
                            <span
                              className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                r.verification_status === 'OK'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : r.floor_status === 'sent_to_qc'
                                  ? 'bg-indigo-100 text-indigo-800 border-indigo-300 animate-pulse'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              {r.verification_status === 'OK'
                                ? 'QC Approved'
                                : r.floor_status === 'sent_to_qc'
                                ? 'Sent Back by Production — Verify'
                                : 'QC Alert Open on Floor'}
                            </span>
                          </div>
                          <p className="text-slate-700">{r.action_taken || '-'}</p>
                          {r.floor_fixed_by && (
                            <p className="text-[10px] text-indigo-700 font-semibold">
                              Fixed by {r.floor_fixed_by}{r.floor_notes ? ` (${r.floor_notes})` : ''}
                            </p>
                          )}
                          {r.corrective_action && (
                            <p className="text-[10px] text-emerald-600">Corrective: {r.corrective_action}</p>
                          )}
                        </td>
                        <td className="p-3 font-bold text-slate-900">{r.qty}</td>
                        <td className="p-3 text-center space-y-1.5">
                          {r.verification_status !== 'OK' && (
                            <div>
                              <button
                                type="button"
                                onClick={() => handleApproveFloorCorrection(r)}
                                className="px-3 py-1 rounded-full font-bold text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition"
                                title="Approve Floor Correction & Mark Accepted"
                              >
                                ✓ Approve Floor Fix
                              </button>
                            </div>
                          )}
                          <div>
                            <button
                              type="button"
                              onClick={() => handleToggleVerification(r.id, r.verification_status)}
                              className={`px-3 py-1 rounded-full font-bold text-[10px] transition shadow-xs border ${
                                r.verification_status === 'OK'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                              }`}
                              title="Click to toggle status"
                            >
                              {r.verification_status === 'OK' ? '✓ VERIFIED OK' : '⏳ PENDING REWORK'}
                            </button>
                          </div>
                        </td>
                      </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>
      )}

      {/* ================= VIEW 4: A4 QUALITY DOSSIER ================= */}
      {activeTab === 'reports' && (() => {
        const dossierPeriodLabel = isCustomDate
          ? `${startDate || 'Start'} to ${endDate || 'Today'}`
          : period === 'today'
          ? 'Today'
          : period === '7d'
          ? 'Last 7 Days'
          : period === '30d'
          ? 'Last 30 Days'
          : period === '90d'
          ? 'Last 90 Days'
          : 'All Time';

        const handlePrintA4Dossier = () => {
          const originalTitle = document.title;
          document.title = `SEPL_QC_Dossier_${dossierPeriodLabel.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
          setIsPrintingDossier(true);
          document.body.classList.add('printing-qc-dossier');
          let cleaned = false;
          const cleanup = () => {
            if (cleaned) return;
            cleaned = true;
            document.body.classList.remove('printing-qc-dossier');
            setIsPrintingDossier(false);
            document.title = originalTitle;
          };
          window.addEventListener('afterprint', cleanup, { once: true });
          setTimeout(cleanup, 60000);
          setTimeout(() => {
            window.print();
          }, 100);
        };

        const dossierBody = (
          <div className="bg-white text-slate-900 border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5 font-sans shadow-xs print:border-none print:shadow-none print:p-0">
            <div className="flex items-center justify-between border-b-2 border-slate-900 pb-4">
              <div className="flex items-center space-x-3">
                <img
                  src="/synchro-logo.png"
                  alt="Synchro Electricals Logo"
                  className="w-14 h-14 object-contain rounded-xl border border-slate-200 p-1 bg-white shrink-0"
                />
                <div>
                  <h1 className="text-lg sm:text-xl font-black text-slate-900 uppercase tracking-tight">
                    Synchro Electricals Pvt. Ltd.
                  </h1>
                  <p className="text-xs text-slate-600">
                    Industrial Panel Manufacturing &amp; Quality Assurance Laboratory
                  </p>
                  <p className="text-[10px] text-slate-500 font-medium">
                    Document: SEPL-QC-DOSSIER-2026 | Period: <strong>{dossierPeriodLabel}</strong> | Generated: {new Date().toLocaleDateString('en-GB')}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="px-3 py-1 bg-blue-600 text-white rounded-lg text-xs font-bold tracking-wider uppercase shadow-2xs">
                  Quality Audit Report
                </span>
              </div>
            </div>

            {/* Quick Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center border-y border-slate-200 py-3 text-xs">
              <div>
                <span className="text-slate-400 text-[10px] uppercase font-bold block">Total Inspected</span>
                <span className="text-base font-black text-slate-900">{metrics?.totalQCItems || 0}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] uppercase font-bold block">Accepted OK</span>
                <span className="text-base font-black text-emerald-600">{metrics?.passRate || 100}%</span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] uppercase font-bold block">Defects Logged</span>
                <span className="text-base font-black text-rose-600">{metrics?.totalDefects || 0}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] uppercase font-bold block">Rectified &amp; Closed</span>
                <span className="text-base font-black text-blue-600">{metrics?.verifiedOKCount || 0}</span>
              </div>
            </div>

            {/* Inspection Entries */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Summary of Inspected Electrical Panels ({allRegisters.qcRecords.length} Records)
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-300">
                      <th className="p-2">Date</th>
                      <th className="p-2">Stage</th>
                      <th className="p-2">Panel Item</th>
                      <th className="p-2">Serial / JC #</th>
                      <th className="p-2">Client</th>
                      <th className="p-2">Qty</th>
                      <th className="p-2">Verdict</th>
                      <th className="p-2">Inspector</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {allRegisters.qcRecords.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-6 text-center text-slate-500">
                          No QC inspection records found for this date range.
                        </td>
                      </tr>
                    ) : (
                      allRegisters.qcRecords.map((r, i) => (
                        <tr key={i}>
                          <td className="p-2 whitespace-nowrap">{r.log_date}</td>
                          <td className="p-2 font-semibold">{r.stage}</td>
                          <td className="p-2">{r.item_name}</td>
                          <td className="p-2 font-mono text-blue-600">{r.serial_no || '-'}</td>
                          <td className="p-2">{r.client || '-'}</td>
                          <td className="p-2 font-bold">{r.qty || 1}</td>
                          <td className="p-2 font-bold">{r.status}</td>
                          <td className="p-2">{r.employee_name}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Signatures */}
            <div className="grid grid-cols-3 gap-6 pt-12 border-t border-slate-300 text-center text-xs">
              <div>
                <div className="border-b border-slate-400 pb-8 font-semibold text-slate-800">
                  {employeeName || 'QC Inspector'}
                </div>
                <span className="text-[10px] text-slate-500 uppercase mt-1 block">QC Inspection Officer</span>
              </div>
              <div>
                <div className="border-b border-slate-400 pb-8 font-semibold text-slate-800">
                  Production In-Charge
                </div>
                <span className="text-[10px] text-slate-500 uppercase mt-1 block">Shop Floor Supervisor</span>
              </div>
              <div>
                <div className="border-b border-slate-400 pb-8 font-semibold text-slate-800">
                  Head of Quality
                </div>
                <span className="text-[10px] text-slate-500 uppercase mt-1 block">Plant Quality Manager</span>
              </div>
            </div>
          </div>
        );

        return (
          <div className="bg-white rounded-2xl p-4 sm:p-8 border border-slate-200/90 shadow-sm space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-200 print:hidden">
              <div>
                <h3 className="font-bold text-slate-900 text-base">A4 Quality Inspection Dossier</h3>
                <p className="text-xs text-slate-500">Select date range below and print official A4 Quality Audit Report</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Date Range & Period Selector */}
                <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs">
                  {[
                    { id: 'today', label: 'Today' },
                    { id: '7d', label: '7D' },
                    { id: '30d', label: '30D' },
                    { id: '90d', label: '90D' },
                    { id: 'all', label: 'All' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setIsCustomDate(false);
                        setPeriod(p.id);
                      }}
                      className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                        !isCustomDate && period === p.id
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setIsCustomDate(true)}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition flex items-center space-x-1 ${
                      isCustomDate ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Calendar className="w-3 h-3" />
                    <span>Custom</span>
                  </button>
                </div>

                {isCustomDate && (
                  <div className="flex items-center gap-1.5 text-xs">
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="border border-slate-300 rounded-xl px-2 py-1 text-xs bg-white text-slate-800"
                    />
                    <span className="text-slate-400">to</span>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="border border-slate-300 rounded-xl px-2 py-1 text-xs bg-white text-slate-800"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={handlePrintA4Dossier}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-xs flex items-center space-x-1.5 transition"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print A4 Dossier</span>
                </button>
              </div>
            </div>

            {dossierBody}

            {/* Portal Copy for Clean Unclipped Multi-Page A4 Printing */}
            {isPrintingDossier && typeof document !== 'undefined' && createPortal(
              <div className="hidden print:block print-qc-dossier-overlay">
                {dossierBody}
              </div>,
              document.body
            )}
          </div>
        );
      })()}

      {/* Drilldown Modal */}
      <DrilldownModal
        isOpen={isDrilldownOpen}
        onClose={() => setIsDrilldownOpen(false)}
        title={drilldownTitle}
        type={drilldownType}
        items={drilldownItems}
        onPrintChecklist={(item) => {
          setIsDrilldownOpen(false);
          handleOpenPrintChecklistForRecord(item);
        }}
        onEditRecord={(item) => {
          setIsDrilldownOpen(false);
          handleOpenEditSavedRecord(item);
        }}
      />

      {/* Shop Floor Item Wizard */}
      <QCItemWizardModal
        isOpen={isWizardOpen}
        onClose={() => {
          setIsWizardOpen(false);
          setEditingSavedRecord(false);
          setPreselectedJobCard(null);
          setDirectSaveFromQCReady(false);
        }}
        onSave={handleSaveStagedItem}
        initialItem={editingItem}
        preselectedJobCard={preselectedJobCard}
        productionJobCards={productionJobCards}
        defaultInspectorName={employeeName || currentUser?.full_name || ''}
      />

      {/* Printable F-QC-04 Checksheet Modal */}
      <PrintableQCChecklistModal
        isOpen={isPrintChecklistOpen}
        onClose={() => setIsPrintChecklistOpen(false)}
        checklistData={printChecklistData}
        qcRecordId={printChecklistMeta?.qcRecordId}
        logId={printChecklistMeta?.logId}
        jobCardNo={printChecklistMeta?.jobCardNo}
        onUpdated={() => loadData(true)}
      />

      {/* Native Mobile App Bottom Navigation Bar for QC Mode (Phone Screens < md) */}
      <nav className="ios-glass-card md:hidden fixed bottom-2 left-2 right-2 rounded-3xl z-40 px-2 py-1.5 flex items-center justify-around print:hidden">
        {canDash && (
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl text-[10px] font-bold transition ${
              activeTab === 'dashboard' ? 'text-blue-600 bg-blue-50' : 'text-slate-500'
            }`}
          >
            <Microscope className="w-4 h-4 mb-0.5" />
            <span>Analytics</span>
          </button>
        )}

        {canShop && (
          <button
            onClick={() => setActiveTab('qc-ready')}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl text-[10px] font-bold transition relative ${
              activeTab === 'qc-ready' ? 'text-amber-600 bg-amber-50' : 'text-slate-500'
            }`}
          >
            <Bell className="w-4 h-4 mb-0.5" />
            <span>QC Ready</span>
            {qcReadyPanels.length > 0 && (
              <span className="absolute -top-0.5 right-0.5 bg-amber-600 text-white text-[9px] px-1 rounded-full font-extrabold">
                {qcReadyPanels.length}
              </span>
            )}
          </button>
        )}

        {canShop && (
          <button
            onClick={() => {
              setEditingSavedRecord(false);
              setEditingItem(null);
              setPreselectedJobCard(null);
              setDirectSaveFromQCReady(true);
              setIsWizardOpen(true);
            }}
            className="flex flex-col items-center justify-center -mt-4 bg-blue-600 hover:bg-blue-700 text-white w-14 h-14 rounded-2xl shadow-lg border-4 border-white active:scale-95 transition"
            title="New QC Inspection (Instant Save)"
          >
            <Plus className="w-5 h-5" />
            <span className="text-[9px] font-extrabold">QC</span>
          </button>
        )}

        {canReg && (
          <button
            onClick={() => setActiveTab('registers')}
            className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl text-[10px] font-bold transition relative ${
              activeTab === 'registers' ? 'text-blue-600 bg-blue-50' : 'text-slate-500'
            }`}
          >
            <Layers className="w-4 h-4 mb-0.5" />
            <span>Registers</span>
            {sentToQCAlerts.length > 0 && (
              <span className="absolute -top-0.5 right-0.5 w-2 h-2 rounded-full bg-indigo-600 animate-ping" />
            )}
          </button>
        )}

        {canRep && (
          <button
            onClick={() => setActiveTab('reports')}
            className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl text-[10px] font-bold transition ${
              activeTab === 'reports' ? 'text-blue-600 bg-blue-50' : 'text-slate-500'
            }`}
          >
            <Printer className="w-4 h-4 mb-0.5" />
            <span>Dossier</span>
          </button>
        )}
      </nav>
    </div>
  );
}
