'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { QCChecklistData } from '@/types/qc';
import { F_QC_04_SECTIONS } from '@/data/qcChecklistTemplate';
import { approvalService } from '@/services/approvalService';
import { auditService } from '@/services/auditService';
import { supabaseQC } from '@/lib/supabase/client';
import { formatDisplayDate } from '@/lib/timeUtils';
import { useAuth } from '@/components/AuthContext';
import { X, Printer, ClipboardCheck, Pencil, Send, ShieldCheck, CheckCircle2 } from 'lucide-react';

interface PrintableQCChecklistModalProps {
  isOpen: boolean;
  onClose: () => void;
  checklistData: QCChecklistData | null;
  qcRecordId?: string;
  logId?: string;
  jobCardNo?: string;
  onUpdated?: () => void;
}

export function PrintableQCChecklistModal({
  isOpen,
  onClose,
  checklistData,
  qcRecordId,
  logId,
  jobCardNo,
  onUpdated,
}: PrintableQCChecklistModalProps) {
  const { currentUser, isAdmin, isDeveloper, isLoggedIn } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [liveChecklist, setLiveChecklist] = useState<QCChecklistData | null>(checklistData);
  const [isEditing, setIsEditing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editMessage, setEditMessage] = useState<string | null>(null);
  const [editReason, setEditReason] = useState('');
  const [editForm, setEditForm] = useState({
    panelName: '',
    panelSrNo: '',
    clientNameCode: '',
    inspectionDate: '',
    panelType: 'Indoor',
    qty: 1,
    vendorName: '',
    inspectorName: '',
    remarks: '',
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setLiveChecklist(checklistData);
    if (checklistData) {
      setEditForm({
        panelName: checklistData.panelName || '',
        panelSrNo: checklistData.panelSrNo || '',
        clientNameCode: checklistData.clientNameCode || '',
        inspectionDate: checklistData.inspectionDate || '',
        panelType: checklistData.panelType || 'Indoor',
        qty: Number(checklistData.qty) || 1,
        vendorName: checklistData.vendorName || '',
        inspectorName: checklistData.inspectorName || '',
        remarks: checklistData.remarks || '',
      });
      setIsEditing(false);
      setEditMessage(null);
      setEditReason('');
    }
  }, [checklistData, isOpen]);

  if (!isOpen || !checklistData || !mounted) return null;
  const activeData = liveChecklist || checklistData;

  const cleanSerial = (activeData.panelSrNo || 'PANEL').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanName = (activeData.panelName || 'Inspection').replace(/[^a-zA-Z0-9]/g, '_').replace(/_+/g, '_');

  const handleSaveQCEdit = async (directAdminSave: boolean) => {
    if (!qcRecordId) {
      alert('This checksheet is not linked to a saved QC record ID yet.');
      return;
    }
    if (!directAdminSave && !editReason.trim()) {
      alert('Please enter a reason for this QC report edit for Admin review.');
      return;
    }

    setIsSubmitting(true);
    setEditMessage(null);
    try {
      const updatedChecklist: QCChecklistData = {
        ...activeData,
        panelName: editForm.panelName.trim() || activeData.panelName,
        panelSrNo: editForm.panelSrNo.trim() || activeData.panelSrNo,
        clientNameCode: editForm.clientNameCode.trim(),
        inspectionDate: editForm.inspectionDate || activeData.inspectionDate,
        panelType: editForm.panelType || 'Indoor',
        qty: Math.max(1, Number(editForm.qty) || 1),
        vendorName: editForm.vendorName.trim(),
        inspectorName: editForm.inspectorName.trim() || activeData.inspectorName,
        remarks: editForm.remarks,
      };

      const recordUpdates = {
        item_name: updatedChecklist.panelName,
        serial_no: updatedChecklist.panelSrNo,
        client: updatedChecklist.clientNameCode,
        in_out: updatedChecklist.panelType,
        qty: updatedChecklist.qty,
        team_vendor: updatedChecklist.vendorName,
        remarks: updatedChecklist.remarks || '',
        checklist_data: updatedChecklist,
      };

      const logUpdates = logId
        ? {
            employee_name: updatedChecklist.inspectorName,
            entry_date: updatedChecklist.inspectionDate,
          }
        : undefined;

      if (directAdminSave && (isAdmin || isDeveloper)) {
        const { error: recErr } = await supabaseQC
          .from('qc_records')
          .update(recordUpdates)
          .eq('id', qcRecordId);
        if (recErr) throw recErr;

        if (logId && logUpdates) {
          const { error: logErr } = await supabaseQC
            .from('qc_logs')
            .update(logUpdates)
            .eq('id', logId);
          if (logErr) throw logErr;
        }

        await auditService.logAudit({
          job_card_no: jobCardNo || updatedChecklist.panelSrNo || 'QC-REPORT',
          action: 'Admin Direct QC Report Edit',
          actor_name: currentUser?.full_name || 'Admin',
          actor_role: currentUser?.role || 'admin',
          details: `Updated F-QC-04 (${updatedChecklist.panelName}, Inspector: ${updatedChecklist.inspectorName}). Reason: ${editReason || 'Admin update'}`,
        });

        setLiveChecklist(updatedChecklist);
        setIsEditing(false);
        setEditMessage('QC Report updated directly by Admin.');
        onUpdated?.();
      } else {
        await approvalService.createRequest({
          request_type: 'qc_report_edit',
          job_card_no: jobCardNo || updatedChecklist.panelSrNo || 'QC-REPORT',
          panel_name: updatedChecklist.panelName,
          stage_name: 'QC F-QC-04 Report Edit',
          requester_name: currentUser?.full_name || currentUser?.username || 'QC Staff',
          requester_role: currentUser?.role || 'qc_inspector',
          requester_id: currentUser?.id,
          action_payload: {
            qcRecordId,
            logId,
            recordUpdates,
            logUpdates,
            reason: editReason.trim() || 'QC report details correction',
          },
        });
        setIsEditing(false);
        setEditMessage('QC Report edit request submitted to Admin Portal for approval.');
      }
    } catch (err) {
      console.error('Failed to save/submit QC report edit:', err);
      alert('Failed to submit QC report edit. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrint = () => {
    const originalTitle = document.title;
    document.title = `F-QC-04_${cleanSerial}_${cleanName}`;
    document.body.classList.add('printing-qc-checklist');
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      document.body.classList.remove('printing-qc-checklist');
      document.title = originalTitle;
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    setTimeout(cleanup, 60000);
    setTimeout(() => {
      window.print();
    }, 80);
  };

  const getItem = (secCode: string, srNo: string) =>
    activeData.items.find((i) => i.section === secCode && i.srNo === srNo);

  return createPortal(
    <div className="fixed inset-0 z-[90] overflow-y-auto bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 print-qc-overlay">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[95vh] flex flex-col border border-slate-200 overflow-hidden print-qc-container">
        {/* Top Bar (Hidden when printing) */}
        <div className="p-3 sm:p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50 print:hidden">
          <div className="flex items-center space-x-2">
            <ClipboardCheck className="w-5 h-5 text-blue-600" />
            <div>
              <h3 className="font-bold text-sm sm:text-base text-slate-900">
                Panel Inspection Check List (F-QC-04 / Rev-R02)
              </h3>
              <p className="text-[11px] text-slate-500 font-mono">
                Panel: {activeData.panelSrNo || 'N/A'} | {activeData.panelName || 'N/A'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {isLoggedIn && qcRecordId && (
              <button
                onClick={() => setIsEditing((v) => !v)}
                className={`font-bold px-3.5 py-2 rounded-xl text-xs shadow-xs transition flex items-center space-x-1.5 border ${
                  isEditing
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-white hover:bg-amber-50 text-amber-700 border-amber-300'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{isEditing ? 'Close Editor' : 'Edit QC Report'}</span>
              </button>
            )}
            <button
              onClick={handlePrint}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-4 py-2 rounded-xl text-xs shadow-sm transition flex items-center space-x-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>Print Checksheet</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {editMessage && (
          <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2 print:hidden">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{editMessage}</span>
          </div>
        )}

        {isEditing && (
          <div className="p-4 bg-amber-50/70 border-b border-amber-200 space-y-3 print:hidden">
            <div className="flex items-center justify-between">
              <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                Edit QC F-QC-04 Report ({activeData.panelSrNo || 'Panel'})
              </h4>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                {isAdmin || isDeveloper ? 'Admin Direct / Approval' : 'Requires Admin Approval'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Panel Name</label>
                <input
                  type="text"
                  value={editForm.panelName}
                  onChange={(e) => setEditForm((f) => ({ ...f, panelName: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Panel Sr No</label>
                <input
                  type="text"
                  value={editForm.panelSrNo}
                  onChange={(e) => setEditForm((f) => ({ ...f, panelSrNo: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Client Name / Code</label>
                <input
                  type="text"
                  value={editForm.clientNameCode}
                  onChange={(e) => setEditForm((f) => ({ ...f, clientNameCode: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Inspector Name</label>
                <input
                  type="text"
                  value={editForm.inspectorName}
                  onChange={(e) => setEditForm((f) => ({ ...f, inspectorName: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Vendor / Team</label>
                <input
                  type="text"
                  value={editForm.vendorName}
                  onChange={(e) => setEditForm((f) => ({ ...f, vendorName: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Inspection Date</label>
                <input
                  type="date"
                  value={editForm.inspectionDate}
                  onChange={(e) => setEditForm((f) => ({ ...f, inspectionDate: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Inspector Remarks</label>
                <input
                  type="text"
                  value={editForm.remarks}
                  onChange={(e) => setEditForm((f) => ({ ...f, remarks: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Reason for Change</label>
                <input
                  type="text"
                  placeholder="e.g. Correct client / panel name"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                onClick={() => setIsEditing(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={() => handleSaveQCEdit(false)}
                disabled={isSubmitting}
                className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Submitting...' : 'Submit for Admin Approval'}</span>
              </button>
              {(isAdmin || isDeveloper) && (
                <button
                  onClick={() => handleSaveQCEdit(true)}
                  disabled={isSubmitting}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Saving...' : 'Save Directly (Admin)'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Printable Document Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-white text-slate-900 text-[11px] leading-snug print-qc-body">
          <div className="border-2 border-slate-900">
            {/* Official Header */}
            <div className="grid grid-cols-12 border-b-2 border-slate-900">
              <div className="col-span-2 border-r-2 border-slate-900 p-2 flex flex-col items-center justify-center bg-white">
                <img
                  src="/synchro-logo.png"
                  alt="Synchro Electricals Logo"
                  className="w-14 h-14 object-contain"
                />
              </div>
              <div className="col-span-7 border-r-2 border-slate-900 flex flex-col">
                <div className="p-2 text-center font-black text-sm sm:text-base tracking-wide border-b border-slate-900 uppercase">
                  SYNCHRO ELECTRICALS PRIVATE LIMITED
                </div>
                <div className="p-1.5 text-center font-bold text-xs tracking-wider uppercase flex-1 flex items-center justify-center bg-slate-50">
                  PANEL INSPECTION CHECK LIST
                </div>
              </div>
              <div className="col-span-3 text-[10px] divide-y divide-slate-900">
                <div className="p-1.5 font-bold">Doc No.: {activeData.docNo}</div>
                <div className="p-1.5">
                  <span className="font-bold">REVISION NO.:</span> {activeData.revisionNo}
                </div>
                <div className="p-1.5">
                  <span className="font-bold">Effective DATE:</span> {activeData.effectiveDate}
                </div>
              </div>
            </div>

            {/* Metadata & Criticality Legend */}
            <div className="grid grid-cols-12 border-b-2 border-slate-900 text-[10px]">
              <div className="col-span-7 border-r-2 border-slate-900 divide-y divide-slate-400">
                <div className="grid grid-cols-2 divide-x divide-slate-400">
                  <div className="p-1.5">
                    <span className="font-bold">Client Name / Code :- </span>
                    <span>{activeData.clientNameCode || '—'}</span>
                  </div>
                  <div className="p-1.5">
                    <span className="font-bold">Inspection Date :- </span>
                    <span>{formatDisplayDate(activeData.inspectionDate)}</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 divide-x divide-slate-400">
                  <div className="p-1.5">
                    <span className="font-bold">Panel Type :- </span>
                    <span>{activeData.panelType || '—'}</span>
                  </div>
                  <div className="p-1.5">
                    <span className="font-bold">Quantity :- </span>
                    <span>{activeData.qty || 1}</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 divide-x divide-slate-400">
                  <div className="p-1.5">
                    <span className="font-bold">Panel Name :- </span>
                    <span className="font-semibold">{activeData.panelName || '—'}</span>
                  </div>
                  <div className="p-1.5">
                    <span className="font-bold">Panel Sr. No. : </span>
                    <span className="font-mono font-bold">{activeData.panelSrNo || '—'}</span>
                  </div>
                </div>
              </div>

              <div className="col-span-5 divide-y divide-slate-400 text-[9.5px] bg-slate-50/70">
                <div className="grid grid-cols-12 divide-x divide-slate-400">
                  <div className="col-span-4 p-1 font-bold">C1 - Critical Functional</div>
                  <div className="col-span-8 p-1">Any failure can cause electrical hazard, fire or equipment failure</div>
                </div>
                <div className="grid grid-cols-12 divide-x divide-slate-400">
                  <div className="col-span-4 p-1 font-bold">C2 - Major Quality</div>
                  <div className="col-span-8 p-1">Customer may reject panel, panel may not operate correctly</div>
                </div>
                <div className="grid grid-cols-12 divide-x divide-slate-400">
                  <div className="col-span-4 p-1 font-bold">C3 - Minor</div>
                  <div className="col-span-8 p-1">With deviation we can allow</div>
                </div>
              </div>
            </div>

            {/* Checklist Table */}
            <table className="w-full border-collapse text-[10px]">
              <thead>
                <tr className="bg-slate-200 border-b-2 border-slate-900 font-bold text-center">
                  <th className="border-r border-slate-900 p-1.5 w-12">Sr. No.</th>
                  <th className="border-r border-slate-900 p-1.5 text-left">Particulars</th>
                  <th className="border-r border-slate-900 p-1.5 w-44">Observations Status</th>
                  <th className="border-r border-slate-900 p-1.5 w-32">Sign after rework completion</th>
                  <th className="p-1.5 w-20">Class of Criticality</th>
                </tr>
              </thead>
              <tbody>
                {F_QC_04_SECTIONS.map((sec) => (
                  <React.Fragment key={sec.code}>
                    <tr className="bg-slate-300/80 border-b border-t border-slate-900 font-black">
                      <td className="border-r border-slate-900 p-1.5 text-center">{sec.code}</td>
                      <td className="border-r border-slate-900 p-1.5" colSpan={4}>
                        {sec.title}
                        {sec.code === 'A' && activeData.vendorName
                          ? ` — Vendor Name: ${activeData.vendorName}`
                          : ''}
                      </td>
                    </tr>
                    {sec.items.map((def) => {
                      const entry = getItem(sec.code, def.srNo);
                      const displayObs = entry?.observation?.trim()
                        ? entry.status && entry.status !== entry.observation
                          ? `${entry.status} (${entry.observation})`
                          : entry.observation
                        : entry?.status || '';

                      return (
                        <tr key={`${sec.code}-${def.srNo}`} className="border-b border-slate-400">
                          <td className="border-r border-slate-900 p-1 text-center font-semibold">
                            {def.srNo}
                          </td>
                          <td className="border-r border-slate-900 p-1">{def.particulars}</td>
                          <td className="border-r border-slate-900 p-1 text-center font-semibold">
                            {sec.code === 'C' && def.srNo === '6.0' ? (
                              <div className="text-left text-[9px] space-y-0.5">
                                <div>
                                  <span className="font-bold">Type of CT:</span> {checklistData.ctType || '—'}{' '}
                                  <span className="font-bold ml-2">VA:</span> {checklistData.ctVA || '—'}
                                </div>
                                <div>
                                  <span className="font-bold">Rating:</span> {checklistData.ctRating || '—'}{' '}
                                  <span className="font-bold ml-2">Class:</span> {checklistData.ctClass || '—'}
                                </div>
                                <div>
                                  <span className="font-bold">Serial no:</span> {checklistData.ctSerialNo || '—'}{' '}
                                  {displayObs ? `(${displayObs})` : ''}
                                </div>
                              </div>
                            ) : (
                              <span
                                className={
                                  entry?.status === 'Not OK'
                                    ? 'text-rose-700 font-bold'
                                    : entry?.status === 'OK'
                                    ? 'text-emerald-800'
                                    : ''
                                }
                              >
                                {displayObs}
                              </span>
                            )}
                          </td>
                          <td className="border-r border-slate-900 p-1 text-center font-semibold">
                            {entry?.reworkSign || ''}
                          </td>
                          <td className="p-1 text-center font-bold">{def.criticality}</td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))}
              </tbody>
            </table>

            {/* Inspector Remarks (if any) */}
            {activeData.remarks && (
              <div className="border-t-2 border-slate-900 p-2 text-[10px] bg-amber-50/40">
                <span className="font-bold">INSPECTOR REMARKS : </span>
                <span>{activeData.remarks}</span>
              </div>
            )}

            {/* Inspector & Approval Sign-off Footer */}
            <div className="border-t-2 border-slate-900 p-2 grid grid-cols-3 gap-2 text-[10px] font-bold">
              <div>INSPECTOR NAME : {activeData.inspectorName || '____________________'}</div>
              <div>INSPECTOR SIGN : {activeData.inspectorSign || '____________________'}</div>
              <div>DATE : {activeData.inspectionDate ? formatDisplayDate(activeData.inspectionDate) : '____________'}</div>
            </div>
            <div className="border-t border-slate-400 p-2 flex items-center justify-between text-[10px]">
              <span className="font-bold">
                APPROVED BY : {activeData.approvedBy || '____________________'}
              </span>
              <span className="italic text-[9px]">*before dispatch it must required</span>
            </div>

            {/* Revision Details */}
            <div className="border-t-2 border-slate-900 p-2 text-[9px] bg-slate-50">
              <div className="font-bold mb-1">Revision details :</div>
              <table className="w-full border-collapse border border-slate-400 text-[8.5px]">
                <thead>
                  <tr className="bg-slate-200">
                    <th className="border border-slate-400 p-1">Rev. No.</th>
                    <th className="border border-slate-400 p-1">Change / Amendment</th>
                    <th className="border border-slate-400 p-1">Reason for change</th>
                    <th className="border border-slate-400 p-1">Category of change</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-slate-400 p-1">Rev no. 00</td>
                    <td className="border border-slate-400 p-1">Procedure formed for LT panels</td>
                    <td className="border border-slate-400 p-1">—</td>
                    <td className="border border-slate-400 p-1">—</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-400 p-1">Rev no. 01</td>
                    <td className="border border-slate-400 p-1">Add class of critical parameters with category of criticality</td>
                    <td className="border border-slate-400 p-1">Demand by many auditee during audit</td>
                    <td className="border border-slate-400 p-1">Modification</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-400 p-1">Rev no. 02</td>
                    <td className="border border-slate-400 p-1">B8 added for check proper connection; C6 added for easiness for service person; D8-D9 added for breaker operations</td>
                    <td className="border border-slate-400 p-1">Additional checkpoint</td>
                    <td className="border border-slate-400 p-1">Additional / Routine</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
