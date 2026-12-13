'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { QCChecklistData } from '@/types/qc';
import { F_QC_04_SECTIONS } from '@/data/qcChecklistTemplate';
import { X, Printer, ClipboardCheck } from 'lucide-react';

interface PrintableQCChecklistModalProps {
  isOpen: boolean;
  onClose: () => void;
  checklistData: QCChecklistData | null;
}

export function PrintableQCChecklistModal({
  isOpen,
  onClose,
  checklistData,
}: PrintableQCChecklistModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!isOpen || !checklistData || !mounted) return null;

  const cleanSerial = (checklistData.panelSrNo || 'PANEL').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanName = (checklistData.panelName || 'Inspection').replace(/[^a-zA-Z0-9]/g, '_').replace(/_+/g, '_');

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
    checklistData.items.find((i) => i.section === secCode && i.srNo === srNo);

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
                Panel: {checklistData.panelSrNo || 'N/A'} | {checklistData.panelName || 'N/A'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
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
                <div className="p-1.5 font-bold">Doc No.: {checklistData.docNo}</div>
                <div className="p-1.5">
                  <span className="font-bold">REVISION NO.:</span> {checklistData.revisionNo}
                </div>
                <div className="p-1.5">
                  <span className="font-bold">Effective DATE:</span> {checklistData.effectiveDate}
                </div>
              </div>
            </div>

            {/* Metadata & Criticality Legend */}
            <div className="grid grid-cols-12 border-b-2 border-slate-900 text-[10px]">
              <div className="col-span-7 border-r-2 border-slate-900 divide-y divide-slate-400">
                <div className="grid grid-cols-2 divide-x divide-slate-400">
                  <div className="p-1.5">
                    <span className="font-bold">Client Name / Code :- </span>
                    <span>{checklistData.clientNameCode || '—'}</span>
                  </div>
                  <div className="p-1.5">
                    <span className="font-bold">Inspection Date :- </span>
                    <span>{checklistData.inspectionDate || '—'}</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 divide-x divide-slate-400">
                  <div className="p-1.5">
                    <span className="font-bold">Panel Type :- </span>
                    <span>{checklistData.panelType || '—'}</span>
                  </div>
                  <div className="p-1.5">
                    <span className="font-bold">Quantity :- </span>
                    <span>{checklistData.qty || 1}</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 divide-x divide-slate-400">
                  <div className="p-1.5">
                    <span className="font-bold">Panel Name :- </span>
                    <span className="font-semibold">{checklistData.panelName || '—'}</span>
                  </div>
                  <div className="p-1.5">
                    <span className="font-bold">Panel Sr. No. : </span>
                    <span className="font-mono font-bold">{checklistData.panelSrNo || '—'}</span>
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
                        {sec.code === 'A' && checklistData.vendorName
                          ? ` — Vendor Name: ${checklistData.vendorName}`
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
            {checklistData.remarks && (
              <div className="border-t-2 border-slate-900 p-2 text-[10px] bg-amber-50/40">
                <span className="font-bold">INSPECTOR REMARKS : </span>
                <span>{checklistData.remarks}</span>
              </div>
            )}

            {/* Inspector & Approval Sign-off Footer */}
            <div className="border-t-2 border-slate-900 p-2 grid grid-cols-3 gap-2 text-[10px] font-bold">
              <div>INSPECTOR NAME : {checklistData.inspectorName || '____________________'}</div>
              <div>INSPECTOR SIGN : {checklistData.inspectorSign || '____________________'}</div>
              <div>DATE : {checklistData.inspectionDate || '____________'}</div>
            </div>
            <div className="border-t border-slate-400 p-2 flex items-center justify-between text-[10px]">
              <span className="font-bold">
                APPROVED BY : {checklistData.approvedBy || '____________________'}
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
