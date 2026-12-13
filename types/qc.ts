export type QCStatus = 'Accepted' | 'Rework' | 'Rejected';
export type QCStage = 'Incoming QC' | 'In-Process QC' | 'Final QC';
export type InOutType = 'Indoor' | 'Outdoor' | 'N/A';
export type DefectType = 'Rework' | 'Rejected';
export type VerificationStatus = 'Pending' | 'OK';
export type CriticalityClass = 'C1' | 'C2' | 'C3';
export type ChecklistItemVerdict = 'OK' | 'Not OK' | 'N/A' | '';

export interface QCChecklistItemEntry {
  id: string;
  section: 'A' | 'B' | 'C' | 'D' | 'E';
  srNo: string;
  particulars: string;
  criticality: CriticalityClass;
  status: ChecklistItemVerdict;
  observation: string;
  reworkSign: string;
}

export interface QCChecklistData {
  docNo: string;
  revisionNo: string;
  effectiveDate: string;
  clientNameCode: string;
  inspectionDate: string;
  panelType: string;
  qty: number;
  panelName: string;
  panelSrNo: string;
  vendorName: string;
  ctType?: string;
  ctVA?: string;
  ctRating?: string;
  ctClass?: string;
  ctSerialNo?: string;
  inspectorName: string;
  inspectorSign: string;
  approvedBy: string;
  remarks?: string;
  items: QCChecklistItemEntry[];
}

export interface QCRecord {
  id: string;
  log_id: string;
  stage: QCStage | string;
  item_name: string;
  category: string;
  in_out: InOutType | string;
  serial_no: string;
  job_card_no?: string | null;
  team_vendor: string;
  client: string;
  qty: number;
  docs: string;
  inspection_time: string;
  status: QCStatus;
  remarks: string;
  checklist_data?: QCChecklistData | null;
  created_at?: string;
}

export interface ReworkRecord {
  id: string;
  log_id: string;
  qc_record_id?: string | null;
  job_card_no?: string | null;
  issue_date: string;
  item_name: string;
  team_vendor: string;
  stage: string;
  defect_type: DefectType;
  qty: number;
  reason: string;
  root_cause: string;
  action_taken: string;
  corrective_action: string;
  verification_status: VerificationStatus;
  floor_status?: 'qc_alert' | 'sent_to_qc' | 'qc_approved';
  floor_fixed_by?: string | null;
  floor_fixed_at?: string | null;
  floor_notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface WeeklyObjective {
  id?: string;
  log_id?: string;
  objective_no: number;
  objective_text: string;
  completed_status: string;
  remarks: string;
  created_at?: string;
}

export interface QCLog {
  id: string;
  entry_date: string;
  employee_name: string;
  department: string;
  is_weekly: boolean;
  week_ending?: string;
  highlights?: string;
  challenges?: string;
  next_plan?: string;
  support?: string;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
  qc_records?: QCRecord[];
  reworks?: ReworkRecord[];
  weekly_objectives?: WeeklyObjective[];
}

export interface DefectDraft {
  stage: string;
  qty: number;
  reason: string;
  rootcause: string;
  action: string;
  corrective: string;
  verification: VerificationStatus;
  job_card_no?: string;
}

export interface QCDashboardMetrics {
  totalQCItems: number;
  totalDefects: number;
  defectRate: number;
  passRate: number;
  verifiedOKCount: number;
  pendingDefectsCount: number;
  processWiseDefects: Record<string, number>;
  stageWiseInspections: Record<string, number>;
  logs: QCLog[];
}
