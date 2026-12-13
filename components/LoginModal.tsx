'use client';

import React from 'react';
import { OperationsPortalGateway } from '@/components/OperationsPortalGateway';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  requiredRole?: string;
  message?: string;
  closable?: boolean;
}

export function LoginModal({ isOpen, onClose, onSuccess, requiredRole, message, closable = true }: LoginModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      {(message || requiredRole) && (
        <div className="sticky top-0 z-30 bg-blue-600 text-white text-xs font-semibold px-4 py-2 text-center shadow">
          {message || `Authentication required (${requiredRole})`}
        </div>
      )}
      <OperationsPortalGateway
        closable={closable}
        onClose={onClose}
        onSuccess={() => {
          onClose();
          if (onSuccess) onSuccess();
        }}
      />
    </div>
  );
}
