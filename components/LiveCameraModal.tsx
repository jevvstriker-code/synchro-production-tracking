'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { JobCard } from '@/types';
import { Camera, X, AlertCircle, CheckCircle2, Search, ArrowRight } from 'lucide-react';

interface LiveCameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanResult: (scannedText: string) => void;
  jobCards: JobCard[];
}

export function LiveCameraModal({
  isOpen,
  onClose,
  onScanResult,
  jobCards,
}: LiveCameraModalProps) {
  const [selectedJc, setSelectedJc] = useState<string>('');
  const [manualInput, setManualInput] = useState<string>('');
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [scannedFeedback, setScannedFeedback] = useState<string | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const isStartedRef = useRef<boolean>(false);
  const hasTriggeredRef = useRef<boolean>(false);

  // Stable callback refs so useEffect ONLY depends on [isOpen]
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onScanResultRef = useRef(onScanResult);
  onScanResultRef.current = onScanResult;

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    hasTriggeredRef.current = false;
    setScannedFeedback(null);
    setScannerError(null);
    setSelectedJc('');
    setManualInput('');

    let isMounted = true;

    // Small delay to ensure modal element is in DOM
    const timer = setTimeout(async () => {
      if (!isMounted) return;

      const elementId = 'camera-reader-element';
      const qrElement = document.getElementById(elementId);
      if (!qrElement) return;

      try {
        // Clean up previous instance if any
        if (scannerRef.current) {
          try {
            await scannerRef.current.stop();
          } catch {}
          scannerRef.current = null;
          isStartedRef.current = false;
        }

        const html5QrCode = new Html5Qrcode(elementId);
        scannerRef.current = html5QrCode;

        await html5QrCode.start(
          { facingMode: 'environment' },
          {
            fps: 15,
            qrbox: { width: 260, height: 260 },
          },
          (decodedText) => {
            if (hasTriggeredRef.current) return;
            hasTriggeredRef.current = true;

            const cleanText = decodedText.trim();
            setScannedFeedback(`Scanned: ${cleanText}`);

            // Stop camera and trigger callback
            stopCamera().finally(() => {
              onScanResultRef.current(cleanText);
              onCloseRef.current();
            });
          },
          () => {
            // Frame noise ignored
          }
        );

        if (isMounted) {
          isStartedRef.current = true;
          setScannerError(null);
        } else {
          // If unmounted while starting
          html5QrCode.stop().catch(() => {});
        }
      } catch (err: any) {
        if (!isMounted) return;
        console.warn('Live camera scanner init error:', err);
        setScannerError(
          'Camera access not available or permission denied. You can select or type the Job Card serial number below.'
        );
      }
    }, 200);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      stopCamera();
    };
  }, [isOpen]);

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        if (isStartedRef.current) {
          await scannerRef.current.stop();
        }
      } catch (err) {
        // Ignore normal stop errors
      } finally {
        scannerRef.current = null;
        isStartedRef.current = false;
      }
    }
  };

  if (!isOpen) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = manualInput.trim() || selectedJc.trim();
    if (!target) return;
    hasTriggeredRef.current = true;
    stopCamera().finally(() => {
      onScanResultRef.current(target);
      onCloseRef.current();
    });
  };

  const handleManualSelect = (jcNo: string) => {
    if (!jcNo) return;
    hasTriggeredRef.current = true;
    stopCamera().finally(() => {
      onScanResultRef.current(jcNo);
      onCloseRef.current();
    });
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center space-x-2.5">
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-2xl">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 leading-tight">Live Camera QR Scanner</h3>
              <p className="text-[11px] text-slate-500">Scan panel Job Card QR sticker on the shop floor</p>
            </div>
          </div>
          <button
            onClick={() => {
              stopCamera().finally(() => onCloseRef.current());
            }}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Video Scanner Area */}
        <div className="relative overflow-hidden rounded-2xl border border-slate-300 bg-slate-950 min-h-[260px] flex items-center justify-center shadow-inner">
          <div id="camera-reader-element" className="w-full h-full"></div>

          {/* Scanned Feedback Overlay */}
          {scannedFeedback && (
            <div className="absolute inset-0 bg-emerald-950/90 text-white p-6 flex flex-col items-center justify-center text-center space-y-2 z-10 animate-in fade-in">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 animate-bounce" />
              <p className="text-sm font-bold text-emerald-200">{scannedFeedback}</p>
              <p className="text-xs text-emerald-300/80">Opening Panel Stage Wizard...</p>
            </div>
          )}

          {/* Scanner Error Fallback */}
          {scannerError && !scannedFeedback && (
            <div className="absolute inset-0 bg-slate-900/90 text-slate-300 p-6 flex flex-col items-center justify-center text-center space-y-2">
              <AlertCircle className="w-8 h-8 text-amber-400" />
              <p className="text-xs text-slate-300 max-w-xs">{scannerError}</p>
            </div>
          )}
        </div>

        {/* Manual Type / Search Option */}
        <form onSubmit={handleManualSubmit} className="space-y-1.5 pt-1">
          <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
            Fast Serial Search (No Camera Needed)
          </label>
          <div className="flex items-center space-x-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="e.g. SE26090352"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-sm text-slate-900 font-mono focus:outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={!manualInput.trim()}
              className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold px-4 py-2 rounded-xl text-xs shadow-xs transition flex items-center space-x-1"
            >
              <span>Go</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>

        {/* Dropdown Select Fallback */}
        <div className="space-y-1.5 pt-1">
          <label className="block text-xs font-semibold text-slate-500 text-center">
            — Or Choose From Active Panels —
          </label>
          <select
            value={selectedJc}
            onChange={(e) => {
              setSelectedJc(e.target.value);
              handleManualSelect(e.target.value);
            }}
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
          >
            <option value="">Select Panel Job Card No...</option>
            {jobCards.map((jc) => (
              <option key={jc.id} value={jc.job_card_no}>
                {jc.job_card_no} — {jc.product_name} ({jc.assemblyLine})
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => {
              stopCamera().finally(() => onCloseRef.current());
            }}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition"
          >
            Close Scanner
          </button>
        </div>
      </div>
    </div>
  );
}
