'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  QCRecord,
  ReworkRecord,
  QCStatus,
  QCStage,
  InOutType,
  VerificationStatus,
  QCChecklistData,
  ChecklistItemVerdict,
} from '@/types/qc';
import { JobCard } from '@/types';
import { F_QC_04_SECTIONS, createDefaultChecklistData } from '@/data/qcChecklistTemplate';
import { PrintableQCChecklistModal } from '@/components/qc/PrintableQCChecklistModal';
import {
  X,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Microscope,
  Link as LinkIcon,
  Check,
  Search,
  Printer,
  ClipboardCheck,
  Sparkles,
} from 'lucide-react';

export interface QCItemForm extends QCRecord {
  reworkDraft?: Partial<ReworkRecord>;
}

interface QCItemWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (item: QCItemForm) => Promise<void> | void;
  initialItem?: QCItemForm | null;
  preselectedJobCard?: JobCard | null;
  productionJobCards?: JobCard[];
  defaultInspectorName?: string;
}

const getLiveTimeString = (): string => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

export function QCItemWizardModal({
  isOpen,
  onClose,
  onSave,
  initialItem,
  preselectedJobCard,
  productionJobCards = [],
  defaultInspectorName = '',
}: QCItemWizardModalProps) {
  // 3-Step Flow: Step 1 (Formalities & Panel Search) -> Step 2 (F-QC-04 Checksheet) -> Step 3 (Auto Verdict & Rework/Print)
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [activeSectionCode, setActiveSectionCode] = useState<'A' | 'B' | 'C' | 'D' | 'E'>('A');
  const [panelSearchQuery, setPanelSearchQuery] = useState<string>('');
  const [isPrintChecklistOpen, setIsPrintChecklistOpen] = useState<boolean>(false);

  // Formalities / Form Fields
  const [selectedJobCardNo, setSelectedJobCardNo] = useState<string>('');
  const [stage, setStage] = useState<QCStage>('Final QC');
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('');
  const [inOut, setInOut] = useState<InOutType>('Indoor');
  const [serialNo, setSerialNo] = useState('');
  const [teamVendor, setTeamVendor] = useState('');
  const [client, setClient] = useState('');
  const [qty, setQty] = useState<number>(1);
  const [docs, setDocs] = useState('Yes');
  const [inspectionTime, setInspectionTime] = useState(getLiveTimeString());
  const [status, setStatus] = useState<QCStatus>('Accepted');
  const [remarks, setRemarks] = useState('');

  // F-QC-04 Checklist State
  const [checklist, setChecklist] = useState<QCChecklistData>(() => createDefaultChecklistData());

  // Defect / Rework Fields
  const [defectStage, setDefectStage] = useState('Wiring');
  const [defectQty, setDefectQty] = useState<number>(1);
  const [defectReason, setDefectReason] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [actionTaken, setActionTaken] = useState('');
  const [correctiveAction, setCorrectiveAction] = useState('');
  const [verifStatus, setVerifStatus] = useState<VerificationStatus>('Pending');

  const [validationError, setValidationError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const wasOpenRef = React.useRef(false);

  // Filter production job cards by panel name, job card number, client, or assembly line
  const filteredJobCards = useMemo(() => {
    const q = panelSearchQuery.trim().toLowerCase();
    if (!q) return productionJobCards;
    return productionJobCards.filter(
      (jc) =>
        jc.job_card_no?.toLowerCase().includes(q) ||
        jc.product_name?.toLowerCase().includes(q) ||
        jc.customer_code?.toLowerCase().includes(q) ||
        jc.assemblyLine?.toLowerCase().includes(q)
    );
  }, [productionJobCards, panelSearchQuery]);

  // Handle Production Panel Selection Auto-Fill
  const handleSelectProductionPanel = (jcNo: string) => {
    setSelectedJobCardNo(jcNo);
    if (!jcNo) return;

    const jc = productionJobCards.find((c) => c.job_card_no === jcNo);
    if (jc) {
      setItemName(`${jc.product_name} (${jc.panel_type || 'Industrial Panel'})`);
      setSerialNo(jc.job_card_no);
      setClient(jc.customer_code || 'Internal Production');
      setCategory(jc.panel_type || 'Power Distribution Panel');
      setTeamVendor(jc.assemblyLine || 'Assembly Line 1');
      setQty(jc.lot_qty || 1);
      setInOut(jc.panel_type?.toLowerCase().includes('outdoor') ? 'Outdoor' : 'Indoor');

      if (jc.current_stage_idx >= 7) {
        setStage('Final QC');
      } else if (jc.current_stage_idx >= 5) {
        setStage('In-Process QC');
      }
    }
  };

  // Initialize form ONLY when modal transitions from closed -> open (prevents background polling resets)
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      setIsSubmitting(false);
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    if (isOpen) {
      setPanelSearchQuery('');
      setActiveSectionCode('A');
      if (initialItem) {
        setStage((initialItem.stage as QCStage) || 'Final QC');
        setItemName(initialItem.item_name || '');
        setCategory(initialItem.category || '');
        setInOut((initialItem.in_out as InOutType) || 'Indoor');
        setSerialNo(initialItem.serial_no || '');
        setSelectedJobCardNo(initialItem.job_card_no || initialItem.serial_no || '');
        setTeamVendor(initialItem.team_vendor || '');
        setClient(initialItem.client || '');
        setQty(initialItem.qty || 1);
        setDocs(initialItem.docs || 'Yes');
        setInspectionTime(initialItem.inspection_time || getLiveTimeString());
        setStatus(initialItem.status || 'Accepted');
        setRemarks(initialItem.remarks || '');
        setDefectStage(initialItem.reworkDraft?.stage || 'Wiring');
        setDefectQty(initialItem.reworkDraft?.qty || initialItem.qty || 1);
        setDefectReason(initialItem.reworkDraft?.reason || '');
        setRootCause(initialItem.reworkDraft?.root_cause || '');
        setActionTaken(initialItem.reworkDraft?.action_taken || '');
        setCorrectiveAction(initialItem.reworkDraft?.corrective_action || '');
        setVerifStatus(initialItem.reworkDraft?.verification_status || 'Pending');
        setChecklist(
          initialItem.checklist_data
            ? initialItem.checklist_data
            : createDefaultChecklistData({
                clientNameCode: initialItem.client || '',
                panelType: initialItem.in_out || 'Indoor',
                qty: initialItem.qty || 1,
                panelName: initialItem.item_name || '',
                panelSrNo: initialItem.serial_no || '',
                vendorName: initialItem.team_vendor || '',
                inspectorName: defaultInspectorName,
              })
        );
        // If editing a Rework/Rejected item, jump straight to checksheet so inspector can mark corrections
        setCurrentStep(initialItem.status !== 'Accepted' ? 2 : 1);
      } else if (preselectedJobCard) {
        setStage('Final QC');
        setItemName(`${preselectedJobCard.product_name} (${preselectedJobCard.panel_type || 'Industrial Panel'})`);
        setCategory(preselectedJobCard.panel_type || 'Power Distribution Panel');
        setInOut(preselectedJobCard.panel_type?.toLowerCase().includes('outdoor') ? 'Outdoor' : 'Indoor');
        setSerialNo(preselectedJobCard.job_card_no);
        setSelectedJobCardNo(preselectedJobCard.job_card_no);
        setTeamVendor(preselectedJobCard.assemblyLine || 'Assembly Line 1');
        setClient(preselectedJobCard.customer_code || 'Internal Production');
        setQty(preselectedJobCard.lot_qty || 1);
        setDocs('Yes');
        setInspectionTime(getLiveTimeString());
        setStatus('Accepted');
        setRemarks('');
        setCurrentStep(2);
        setDefectStage('Wiring');
        setDefectQty(1);
        setDefectReason('');
        setRootCause('');
        setActionTaken('');
        setCorrectiveAction('');
        setVerifStatus('Pending');
        setChecklist(
          createDefaultChecklistData({
            clientNameCode: preselectedJobCard.customer_code || '',
            panelType: preselectedJobCard.panel_type?.toLowerCase().includes('outdoor') ? 'Outdoor' : 'Indoor',
            qty: preselectedJobCard.lot_qty || 1,
            panelName: `${preselectedJobCard.product_name} (${preselectedJobCard.panel_type || 'Industrial Panel'})`,
            panelSrNo: preselectedJobCard.job_card_no,
            vendorName: preselectedJobCard.assemblyLine || '',
            inspectorName: defaultInspectorName,
          })
        );
      } else {
        setStage('Final QC');
        setItemName('');
        setCategory('');
        setInOut('Indoor');
        setSerialNo('');
        setSelectedJobCardNo('');
        setTeamVendor('');
        setClient('');
        setQty(1);
        setDocs('Yes');
        setInspectionTime(getLiveTimeString());
        setStatus('Accepted');
        setRemarks('');
        setCurrentStep(1);
        setDefectStage('Wiring');
        setDefectQty(1);
        setDefectReason('');
        setRootCause('');
        setActionTaken('');
        setCorrectiveAction('');
        setVerifStatus('Pending');
        setChecklist(
          createDefaultChecklistData({
            inspectorName: defaultInspectorName,
          })
        );
      }
      setValidationError('');
    }
  }, [isOpen, initialItem, preselectedJobCard, defaultInspectorName]);

  // Sync formalities metadata into checklist header
  const syncedChecklist: QCChecklistData = useMemo(
    () => ({
      ...checklist,
      clientNameCode: client || checklist.clientNameCode,
      panelType: inOut || checklist.panelType,
      qty: qty || 1,
      panelName: itemName || checklist.panelName,
      panelSrNo: serialNo || checklist.panelSrNo,
      vendorName: checklist.vendorName || teamVendor,
      inspectorName: checklist.inspectorName || defaultInspectorName,
      remarks: remarks.trim() || checklist.remarks || '',
    }),
    [checklist, client, inOut, qty, itemName, serialNo, teamVendor, defaultInspectorName, remarks]
  );

  // Summary counts from checklist
  const checklistStats = useMemo(() => {
    const total = checklist.items.length;
    const okCount = checklist.items.filter((i) => i.status === 'OK').length;
    const notOkItems = checklist.items.filter((i) => i.status === 'Not OK');
    const naCount = checklist.items.filter((i) => i.status === 'N/A').length;
    const completed = okCount + notOkItems.length + naCount;
    return { total, okCount, notOkItems, naCount, completed };
  }, [checklist.items]);

  if (!isOpen) return null;

  const updateChecklistItem = (
    itemId: string,
    patch: Partial<{ status: ChecklistItemVerdict; observation: string; reworkSign: string }>
  ) => {
    setChecklist((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
    }));
  };

  const handleMarkSectionAllOK = (secCode: 'A' | 'B' | 'C' | 'D' | 'E') => {
    setChecklist((prev) => ({
      ...prev,
      items: prev.items.map((it) =>
        it.section === secCode && !it.status
          ? { ...it, status: 'OK', observation: it.observation || 'OK' }
          : it
      ),
    }));
  };

  const validateStep1 = () => {
    if (!itemName.trim()) {
      setValidationError('Panel / Item name is required.');
      return false;
    }
    if (!serialNo.trim()) {
      setValidationError('Serial number or Job Card number is required.');
      return false;
    }
    setValidationError('');
    return true;
  };

  const applyAutoVerdictFromChecklist = () => {
    const notOk = checklist.items.filter((i) => i.status === 'Not OK');
    if (notOk.length > 0) {
      // Automatically route to Rework (or keep Rejected if user already picked Rejected)
      if (status === 'Accepted') {
        setStatus('Rework');
      }
      setVerifStatus('Pending');
      // Auto-determine defect stage from first Not OK item's section
      const firstSec = F_QC_04_SECTIONS.find((s) => s.code === notOk[0].section);
      if (firstSec) {
        setDefectStage(firstSec.defectStageName);
      }
      // Build descriptive defect reason from all Not OK points
      const summaryLines = notOk
        .map(
          (n) =>
            `[${n.section}-${n.srNo} ${n.criticality}] ${n.particulars}${
              n.observation && n.observation !== 'Not OK' ? `: ${n.observation}` : ''
            }`
        )
        .join('; ');
      setDefectReason(summaryLines);
      if (!remarks.trim()) {
        setRemarks(`${notOk.length} checkpoint(s) marked Not OK in F-QC-04 checksheet.`);
      }
    } else {
      // All checkpoints OK / N/A -> Auto-Accept!
      setStatus('Accepted');
      setVerifStatus('OK');
      if (!remarks.trim() || remarks.includes('marked Not OK')) {
        setRemarks('All F-QC-04 checkpoints verified OK. Accepted.');
      }
    }
  };

  const isFinalQC = stage === 'Final QC';

  const handleNext = () => {
    if (currentStep === 1) {
      if (!validateStep1()) return;
      setCurrentStep(2);
      return;
    }
    if (currentStep === 2) {
      if (isFinalQC) {
        if (checklistStats.completed === 0) {
          setValidationError('Please mark the F-QC-04 checksheet items (or click "Mark Section All OK") before completing.');
          return;
        }
        setValidationError('');
        applyAutoVerdictFromChecklist();
        setCurrentStep(3);
      } else {
        // Incoming QC / In-Process QC: Like old system
        if (status === 'Rework' || status === 'Rejected') {
          setCurrentStep(3);
        } else {
          handleFinalSave();
        }
      }
      return;
    }
  };

  const handleBack = () => {
    setValidationError('');
    setCurrentStep((prev) => Math.max(1, prev - 1));
  };

  const handleFinalSave = async () => {
    if (isSubmitting) return;
    if (status !== 'Accepted' && !defectReason.trim()) {
      setValidationError('Defect reason is mandatory for Rework or Rejection.');
      return;
    }

    const payload: QCItemForm = {
      id: initialItem?.id || `rec-${Date.now()}`,
      log_id: initialItem?.log_id || '',
      stage,
      item_name: itemName.trim(),
      category: category.trim(),
      in_out: inOut,
      serial_no: serialNo.trim(),
      job_card_no: (selectedJobCardNo || serialNo).trim(),
      team_vendor: teamVendor.trim(),
      client: client.trim(),
      qty: Math.max(1, Number(qty) || 1),
      docs,
      inspection_time: inspectionTime,
      status,
      remarks: remarks.trim(),
      checklist_data: isFinalQC ? syncedChecklist : null,
    };

    if (status === 'Rework' || status === 'Rejected') {
      payload.reworkDraft = {
        item_name: itemName.trim(),
        team_vendor: teamVendor.trim(),
        stage: defectStage,
        defect_type: status === 'Rejected' ? 'Rejected' : 'Rework',
        qty: defectQty,
        reason: defectReason.trim(),
        root_cause: rootCause.trim(),
        action_taken: actionTaken.trim(),
        corrective_action: correctiveAction.trim(),
        verification_status: verifStatus,
        job_card_no: (selectedJobCardNo || serialNo).trim(),
      };
    }

    setIsSubmitting(true);
    setValidationError('');
    try {
      await onSave(payload);
      onClose();
    } catch (err: any) {
      setValidationError(err?.message || 'Failed to sync QC inspection with server. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeSectionDef = F_QC_04_SECTIONS.find((s) => s.code === activeSectionCode)!;
  const activeSectionItems = checklist.items.filter((i) => i.section === activeSectionCode);

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
      <div
        className={`bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl w-full ${
          isFinalQC && currentStep === 2 ? 'max-w-4xl' : 'max-w-xl'
        } max-h-[94vh] flex flex-col shadow-2xl my-auto animate-in fade-in zoom-in-95 transition-all`}
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl border border-indigo-100 shrink-0">
              <Microscope className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-tight truncate">
                {initialItem
                  ? 'Update QC Inspection & Verdict'
                  : isFinalQC
                  ? 'Final QC Checksheet (F-QC-04)'
                  : `Log ${stage} Inspection`}
              </h3>
              <p className="text-[11px] text-slate-500">
                Step {currentStep} of {!isFinalQC && status === 'Accepted' ? 2 : 3} —{' '}
                {currentStep === 1
                  ? 'Select Panel & Formalities'
                  : currentStep === 2
                  ? isFinalQC
                    ? 'Panel Inspection Checklist (F-QC-04)'
                    : 'Inspection Verdict (OK / Not OK)'
                  : isFinalQC
                  ? 'Auto-Verdict & Completion'
                  : 'Log Defect & Rework Details'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-1.5 shrink-0">
            {isFinalQC && currentStep >= 2 && (
              <button
                type="button"
                onClick={() => setIsPrintChecklistOpen(true)}
                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center space-x-1 transition"
                title="Print F-QC-04 Checksheet"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Print F-QC-04</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-100 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Step Progress Bar */}
        <div className="px-4 sm:px-5 pt-3 shrink-0">
          <div className="grid grid-cols-3 gap-1.5">
            {[1, 2, 3].map((s) => (
              <div
                key={s}
                className={`h-1.5 rounded-full transition-all ${
                  s === currentStep
                    ? 'bg-blue-600'
                    : s < currentStep
                    ? 'bg-emerald-500'
                    : 'bg-slate-200'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {validationError && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs p-2.5 rounded-xl flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{validationError}</span>
            </div>
          )}

          {/* ================= STEP 1: FORMALITIES & PANEL SEARCH ================= */}
          {currentStep === 1 && (
            <div className="space-y-3.5 text-xs">
              {productionJobCards.length > 0 && (
                <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-blue-900 flex items-center space-x-1">
                      <LinkIcon className="w-3.5 h-3.5 text-blue-600" />
                      <span>Search &amp; Link Job Card (Panel Name or Number)</span>
                    </label>
                    <span className="text-[10px] text-blue-700 font-semibold font-mono">
                      {filteredJobCards.length} / {productionJobCards.length}
                    </span>
                  </div>

                  {/* Search Input */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-blue-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={panelSearchQuery}
                      onChange={(e) => setPanelSearchQuery(e.target.value)}
                      placeholder="Type Job Card No (e.g. SE26110589) or Panel Name..."
                      className="w-full bg-white border border-blue-300 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  {/* Selectable Dropdown of Filtered Panels */}
                  <select
                    value={selectedJobCardNo}
                    onChange={(e) => handleSelectProductionPanel(e.target.value)}
                    className="w-full bg-white border border-blue-300 rounded-xl px-2.5 py-2 text-xs text-slate-800 focus:outline-none focus:border-blue-500 font-medium"
                  >
                    <option value="">
                      {panelSearchQuery.trim()
                        ? `-- ${filteredJobCards.length} matching job card(s) — Select one --`
                        : '-- Manual Entry / Select Production Panel --'}
                    </option>
                    {filteredJobCards.map((jc) => (
                      <option key={jc.id} value={jc.job_card_no}>
                        {jc.job_card_no} — {jc.product_name} ({jc.current_stage})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Inspection Stage *</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Incoming QC', 'In-Process QC', 'Final QC'] as QCStage[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStage(st)}
                      className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition ${
                        stage === st
                          ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Panel Sr. No. / Job Card No. *</label>
                  <input
                    type="text"
                    required
                    value={serialNo}
                    onChange={(e) => setSerialNo(e.target.value)}
                    placeholder="e.g. SE26110589"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Panel Name *</label>
                  <input
                    type="text"
                    required
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="e.g. 415V MCC Panel, ACDB"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Client Name / Code</label>
                  <input
                    type="text"
                    value={client}
                    onChange={(e) => setClient(e.target.value)}
                    placeholder="e.g. Rayzon Green"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Enclosure Type</label>
                  <select
                    value={inOut}
                    onChange={(e) => setInOut(e.target.value as InOutType)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-500"
                  >
                    <option value="Indoor">Indoor</option>
                    <option value="Outdoor">Outdoor</option>
                    <option value="N/A">N/A</option>
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block font-semibold text-slate-700 mb-1">Quantity</label>
                  <input
                    type="number"
                    min="1"
                    value={qty}
                    onChange={(e) => setQty(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Assembly Line / Vendor</label>
                  <input
                    type="text"
                    value={teamVendor}
                    onChange={(e) => setTeamVendor(e.target.value)}
                    placeholder="e.g. Assembly Line 1"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Docs Verified?</label>
                  <select
                    value={docs}
                    onChange={(e) => setDocs(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-500"
                  >
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                    <option value="N/A">N/A</option>
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block font-semibold text-slate-700 mb-1">Inspection Time</label>
                  <input
                    type="time"
                    value={inspectionTime}
                    onChange={(e) => setInspectionTime(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ================= STEP 2A: SIMPLE OK / NOT OK (INCOMING & IN-PROCESS QC) ================= */}
          {!isFinalQC && currentStep === 2 && (
            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Inspection Verdict (OK / Not OK) *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setStatus('Accepted')}
                    className={`py-3 px-2 rounded-2xl border-2 font-bold flex flex-col items-center space-y-1 transition ${
                      status === 'Accepted'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-700 shadow-sm'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span>Accepted (OK)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatus('Rework')}
                    className={`py-3 px-2 rounded-2xl border-2 font-bold flex flex-col items-center space-y-1 transition ${
                      status === 'Rework'
                        ? 'bg-amber-50 border-amber-500 text-amber-700 shadow-sm'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <AlertTriangle className="w-5 h-5 text-amber-600" />
                    <span>Rework (Not OK)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatus('Rejected')}
                    className={`py-3 px-2 rounded-2xl border-2 font-bold flex flex-col items-center space-y-1 transition ${
                      status === 'Rejected'
                        ? 'bg-rose-50 border-rose-500 text-rose-700 shadow-sm'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <X className="w-5 h-5 text-rose-600" />
                    <span>Rejected</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Inspected Quantity</label>
                <input
                  type="number"
                  min="1"
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Inspector Remarks</label>
                <textarea
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Enter observation notes, incoming/in-process test parameters, or remarks..."
                  className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          )}

          {/* ================= STEP 2B: F-QC-04 INTERACTIVE CHECKSHEET (FINAL QC ONLY) ================= */}
          {isFinalQC && currentStep === 2 && (
            <div className="space-y-3 text-xs">
              {/* Live Summary Banner */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <ClipboardCheck className="w-4 h-4 text-blue-600" />
                  <span className="font-bold text-slate-900">
                    F-QC-04 Progress: {checklistStats.completed}/{checklistStats.total}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                    {checklistStats.okCount} OK
                  </span>
                  {checklistStats.notOkItems.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                      {checklistStats.notOkItems.length} Not OK
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleMarkSectionAllOK(activeSectionCode)}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-bold shadow-2xs transition flex items-center space-x-1"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Mark Section {activeSectionCode} All OK</span>
                </button>
              </div>

              {/* Section Tabs (Scrollable on Phone) */}
              <div className="flex overflow-x-auto space-x-1.5 pb-1 scrollbar-none">
                {F_QC_04_SECTIONS.map((sec) => {
                  const secItems = checklist.items.filter((i) => i.section === sec.code);
                  const secNotOk = secItems.filter((i) => i.status === 'Not OK').length;
                  const secDone = secItems.filter((i) => i.status !== '').length;
                  return (
                    <button
                      key={sec.code}
                      type="button"
                      onClick={() => setActiveSectionCode(sec.code)}
                      className={`px-3 py-2 rounded-xl text-[11px] font-bold whitespace-nowrap border transition flex items-center space-x-1.5 ${
                        activeSectionCode === sec.code
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>
                        {sec.code}. {sec.title.split(' ')[0]}
                      </span>
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[9px] ${
                          secNotOk > 0
                            ? 'bg-rose-500 text-white'
                            : activeSectionCode === sec.code
                            ? 'bg-blue-500 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {secDone}/{secItems.length}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Section A Vendor Name */}
              {activeSectionCode === 'A' && (
                <div className="bg-blue-50/50 border border-blue-200 rounded-xl p-2.5 flex flex-col sm:flex-row sm:items-center gap-2">
                  <label className="font-bold text-slate-800 whitespace-nowrap">
                    Fabrication Vendor Name:
                  </label>
                  <input
                    type="text"
                    value={checklist.vendorName}
                    onChange={(e) => setChecklist({ ...checklist, vendorName: e.target.value })}
                    placeholder="Enter fabrication vendor or in-house team..."
                    className="flex-1 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}

              {/* Checklist Items (Mobile Card Friendly + Desktop Clean Grid) */}
              <div className="space-y-2">
                {activeSectionItems.map((item) => {
                  const def = activeSectionDef.items.find((d) => d.srNo === item.srNo);
                  return (
                    <div
                      key={item.id}
                      className={`border rounded-2xl p-3 transition space-y-2 ${
                        item.status === 'Not OK'
                          ? 'bg-rose-50/60 border-rose-300'
                          : item.status === 'OK'
                          ? 'bg-emerald-50/30 border-emerald-200'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="flex items-start space-x-2 flex-1">
                          <span className="font-mono font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded text-[10px] shrink-0">
                            {item.section}-{item.srNo}
                          </span>
                          <div className="flex-1">
                            <p className="font-semibold text-slate-900 text-xs leading-snug">
                              {item.particulars}
                            </p>
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${
                              item.criticality === 'C1'
                                ? 'bg-rose-100 text-rose-800'
                                : item.criticality === 'C2'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {item.criticality}
                          </span>
                        </div>

                        {/* Touch-friendly Verdict Buttons */}
                        <div className="grid grid-cols-3 gap-1.5 sm:w-52 shrink-0">
                          {(['OK', 'Not OK', 'N/A'] as ChecklistItemVerdict[]).map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() =>
                                updateChecklistItem(item.id, {
                                  status: v,
                                  observation:
                                    item.observation && !['OK', 'Not OK', 'N/A'].includes(item.observation)
                                      ? item.observation
                                      : v,
                                })
                              }
                              className={`py-1.5 px-2 rounded-xl text-[11px] font-bold border transition ${
                                item.status === v
                                  ? v === 'OK'
                                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                                    : v === 'Not OK'
                                    ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                                    : 'bg-slate-700 text-white border-slate-700 shadow-2xs'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {v}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Observation / Measurement + Rework Sign */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={item.observation}
                          onChange={(e) => updateChecklistItem(item.id, { observation: e.target.value })}
                          placeholder={def?.placeholder || 'Observation / measurement / defect note...'}
                          className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-[11px] text-slate-800 focus:outline-none focus:border-blue-500"
                        />
                        {(item.status === 'Not OK' || item.reworkSign || initialItem) && (
                          <input
                            type="text"
                            value={item.reworkSign}
                            onChange={(e) => updateChecklistItem(item.id, { reworkSign: e.target.value })}
                            placeholder="Sign after rework completion..."
                            className="w-full bg-amber-50/50 border border-amber-200 rounded-xl px-2.5 py-1.5 text-[11px] text-slate-800 focus:outline-none focus:border-amber-500"
                          />
                        )}
                      </div>

                      {/* Section C Item 6.0 CT Details */}
                      {item.section === 'C' && item.srNo === '6.0' && (
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 pt-1 border-t border-slate-200">
                          <input
                            type="text"
                            placeholder="Type of CT"
                            value={checklist.ctType || ''}
                            onChange={(e) => setChecklist({ ...checklist, ctType: e.target.value })}
                            className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-[11px]"
                          />
                          <input
                            type="text"
                            placeholder="VA (e.g. 15)"
                            value={checklist.ctVA || ''}
                            onChange={(e) => setChecklist({ ...checklist, ctVA: e.target.value })}
                            className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-[11px]"
                          />
                          <input
                            type="text"
                            placeholder="Rating (e.g. 1000/5)"
                            value={checklist.ctRating || ''}
                            onChange={(e) => setChecklist({ ...checklist, ctRating: e.target.value })}
                            className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-[11px]"
                          />
                          <input
                            type="text"
                            placeholder="Class (e.g. 0.5)"
                            value={checklist.ctClass || ''}
                            onChange={(e) => setChecklist({ ...checklist, ctClass: e.target.value })}
                            className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-[11px]"
                          />
                          <input
                            type="text"
                            placeholder="CT Serial No."
                            value={checklist.ctSerialNo || ''}
                            onChange={(e) => setChecklist({ ...checklist, ctSerialNo: e.target.value })}
                            className="col-span-2 sm:col-span-1 bg-white border border-slate-200 rounded-lg px-2 py-1 text-[11px]"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================= STEP 3: AUTO VERDICT & COMPLETION (OR DEFECT LOGGING) ================= */}
          {currentStep === 3 && (
            <div className="space-y-4 text-xs">
              {/* Auto-Evaluated Banner (Final QC Only) */}
              {isFinalQC && (
                <div
                  className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                    checklistStats.notOkItems.length === 0
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <div className="flex items-center space-x-2">
                    {checklistStats.notOkItems.length === 0 ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                    )}
                    <div>
                      <p className="font-bold text-xs">
                        {checklistStats.notOkItems.length === 0
                          ? 'Checksheet Auto-Completed: All OK → Accepted'
                          : `Checksheet Found ${checklistStats.notOkItems.length} Issue(s) → Routed to ${status}`}
                      </p>
                      <p className="text-[11px] opacity-80">
                        {checklistStats.okCount} OK, {checklistStats.notOkItems.length} Not OK, {checklistStats.naCount} N/A
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {isFinalQC && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">Inspection Verdict *</label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setStatus('Accepted')}
                      className={`py-3 px-2 rounded-2xl border-2 font-bold flex flex-col items-center space-y-1 transition ${
                        status === 'Accepted'
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-700 shadow-sm'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      <span>Accepted</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setStatus('Rework')}
                      className={`py-3 px-2 rounded-2xl border-2 font-bold flex flex-col items-center space-y-1 transition ${
                        status === 'Rework'
                          ? 'bg-amber-50 border-amber-500 text-amber-700 shadow-sm'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <AlertTriangle className="w-5 h-5 text-amber-600" />
                      <span>Rework</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setStatus('Rejected')}
                      className={`py-3 px-2 rounded-2xl border-2 font-bold flex flex-col items-center space-y-1 transition ${
                        status === 'Rejected'
                          ? 'bg-rose-50 border-rose-500 text-rose-700 shadow-sm'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <X className="w-5 h-5 text-rose-600" />
                      <span>Rejected</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Rework / Rejection Details (shown automatically if Not Accepted) */}
              {(status === 'Rework' || status === 'Rejected') && (
                <div className="space-y-3 p-3.5 bg-rose-50/50 border border-rose-200 rounded-2xl">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Process Stage *</label>
                      <select
                        value={defectStage}
                        onChange={(e) => setDefectStage(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-500"
                      >
                        <option value="Fabrication">Fabrication</option>
                        <option value="Busbar">Busbar</option>
                        <option value="Switchgear">Switchgear</option>
                        <option value="Wiring">Wiring</option>
                        <option value="Label / Sticker Fixing">Label / Sticker Fixing</option>
                        <option value="Testing">Testing</option>
                        <option value="Powder Coating">Powder Coating</option>
                        <option value="Packing">Packing</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Defect Qty</label>
                      <input
                        type="number"
                        min="1"
                        value={defectQty}
                        onChange={(e) => setDefectQty(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Defect Reason / Failure Cause *</label>
                    <textarea
                      rows={2}
                      required
                      value={defectReason}
                      onChange={(e) => setDefectReason(e.target.value)}
                      placeholder="Auto-populated from Not OK checkpoints..."
                      className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={rootCause}
                      onChange={(e) => setRootCause(e.target.value)}
                      placeholder="Root cause analysis..."
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                    <input
                      type="text"
                      value={actionTaken}
                      onChange={(e) => setActionTaken(e.target.value)}
                      placeholder="Immediate action / corrective plan..."
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              )}

              {/* Sign-Off Fields for F-QC-04 */}
              {isFinalQC && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Inspector Name</label>
                    <input
                      type="text"
                      value={checklist.inspectorName}
                      onChange={(e) => setChecklist({ ...checklist, inspectorName: e.target.value })}
                      placeholder="Inspector name"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Inspector Sign</label>
                    <input
                      type="text"
                      value={checklist.inspectorSign}
                      onChange={(e) => setChecklist({ ...checklist, inspectorSign: e.target.value })}
                      placeholder="Initials / Sign"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Approved By</label>
                    <input
                      type="text"
                      value={checklist.approvedBy}
                      onChange={(e) => setChecklist({ ...checklist, approvedBy: e.target.value })}
                      placeholder="Approving authority"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Inspector Remarks</label>
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Enter observation notes, test parameters, or checklist remarks..."
                  className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0 bg-slate-50/70 rounded-b-3xl">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={handleBack}
              className="px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          ) : (
            <div />
          )}

          {currentStep === 1 ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow flex items-center space-x-1.5 transition"
            >
              <span>{isFinalQC ? 'Start Checksheet' : 'Next: Verdict'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : currentStep === 2 && isFinalQC ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow flex items-center space-x-1.5 transition"
            >
              <span>Complete Checksheet</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : currentStep === 2 && !isFinalQC && (status === 'Rework' || status === 'Rejected') ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow flex items-center space-x-1.5 transition"
            >
              <span>Log Defect Details</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinalSave}
              disabled={isSubmitting}
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold shadow flex items-center space-x-1.5 transition"
            >
              <Check className="w-4 h-4" />
              <span>
                {isSubmitting
                  ? 'Saving to Server...'
                  : initialItem?.log_id
                  ? 'Update After Correction'
                  : 'Save QC Inspection'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Printable F-QC-04 Checksheet Modal */}
      <PrintableQCChecklistModal
        isOpen={isPrintChecklistOpen}
        onClose={() => setIsPrintChecklistOpen(false)}
        checklistData={syncedChecklist}
      />
    </div>
  );
}
