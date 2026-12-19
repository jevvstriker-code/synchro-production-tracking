import { supabaseQC } from '@/lib/supabase/client';
import { formatLocalDate, formatLocalDateDaysAgo } from '@/lib/timeUtils';
import { QCLog, QCRecord, ReworkRecord, WeeklyObjective, QCDashboardMetrics, QCStatus, DefectType, VerificationStatus } from '@/types/qc';

function generateId(prefix: string = 'id'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

export const qcService = {
  async getAllLogs(period?: string, startDate?: string, endDate?: string): Promise<QCLog[]> {
    let query = supabaseQC
      .from('qc_logs')
      .select(`
        *,
        qc_records (*),
        reworks (*),
        weekly_objectives (*)
      `)
      .order('entry_date', { ascending: false });

    if (startDate && endDate) {
      query = query.gte('entry_date', startDate).lte('entry_date', endDate);
    } else if (startDate) {
      query = query.gte('entry_date', startDate);
    } else if (endDate) {
      query = query.lte('entry_date', endDate);
    } else if (period && period !== 'all') {
      const now = new Date();
      const todayStr = formatLocalDate(now);

      if (period === 'daily' || period === 'today') {
        query = query.eq('entry_date', todayStr);
      } else {
        const days = period === 'weekly' || period === '7d' ? 7 : period === 'monthly' || period === '30d' ? 30 : period === 'quarterly' || period === '90d' ? 90 : 30;
        const pastDate = formatLocalDateDaysAgo(days);
        query = query.gte('entry_date', pastDate);
      }
    }

    const { data, error } = await query;
    if (error) {
      console.error('Error fetching QC logs:', error);
      throw error;
    }

    return (data || []).map((row: any) => ({
      ...row,
      qc_records: row.qc_records || [],
      reworks: row.reworks || [],
      weekly_objectives: row.weekly_objectives || [],
    })) as QCLog[];
  },

  async getDashboardMetrics(
    period: string = 'monthly',
    startDate?: string,
    endDate?: string
  ): Promise<QCDashboardMetrics> {
    const logs = await this.getAllLogs(period, startDate, endDate);

    let totalQCItems = 0;
    let totalDefects = 0;
    let verifiedOKCount = 0;
    let pendingDefectsCount = 0;

    const processWiseDefects: Record<string, number> = {};
    const stageWiseInspections: Record<string, number> = {};

    logs.forEach((log) => {
      (log.qc_records || []).forEach((q: QCRecord) => {
        const qty = Number(q.qty) || 1;
        totalQCItems += qty;
        const key = `${q.stage}`;
        stageWiseInspections[key] = (stageWiseInspections[key] || 0) + qty;
      });

      (log.reworks || []).forEach((rw: ReworkRecord) => {
        const qty = Number(rw.qty) || 1;
        totalDefects += qty;
        const stage = rw.stage || 'General';
        processWiseDefects[stage] = (processWiseDefects[stage] || 0) + qty;

        if (rw.verification_status === 'OK') {
          verifiedOKCount += qty;
        } else {
          pendingDefectsCount += qty;
        }
      });
    });

    const defectRate = totalQCItems > 0 ? Number(((totalDefects / totalQCItems) * 100).toFixed(1)) : 0;
    const passRate = totalQCItems > 0 ? Number((100 - defectRate).toFixed(1)) : 100;

    return {
      totalQCItems,
      totalDefects,
      defectRate,
      passRate,
      verifiedOKCount,
      pendingDefectsCount,
      processWiseDefects,
      stageWiseInspections,
      logs,
    };
  },

  async getLogById(id: string): Promise<QCLog | null> {
    const { data, error } = await supabaseQC
      .from('qc_logs')
      .select(`
        *,
        qc_records (*),
        reworks (*),
        weekly_objectives (*)
      `)
      .eq('id', id)
      .maybeSingle();

    if (error || !data) return null;

    return {
      ...data,
      qc_records: data.qc_records || [],
      reworks: data.reworks || [],
      weekly_objectives: data.weekly_objectives || [],
    } as QCLog;
  },

  async saveLog(log: QCLog): Promise<QCLog> {
    const logId = log.id?.trim() || `synchro-entry-${Date.now()}`;

    // 1. Upsert header
    const { error: headerErr } = await supabaseQC
      .from('qc_logs')
      .upsert({
        id: logId,
        entry_date: log.entry_date,
        employee_name: log.employee_name,
        department: log.department || 'QC',
        is_weekly: Boolean(log.is_weekly),
        week_ending: log.week_ending || '',
        highlights: log.highlights || '',
        challenges: log.challenges || '',
        next_plan: log.next_plan || '',
        support: log.support || '',
        created_by: log.created_by || '',
        updated_at: new Date().toISOString(),
      });

    if (headerErr) throw new Error(`Error saving QC log header: ${headerErr.message}`);

    // 2. Clean replace children
    await supabaseQC.from('qc_records').delete().eq('log_id', logId);
    await supabaseQC.from('reworks').delete().eq('log_id', logId);
    await supabaseQC.from('weekly_objectives').delete().eq('log_id', logId);

    const idMap = new Map<string, string>();

    // 3. Insert QC Records
    if (log.qc_records && log.qc_records.length > 0) {
      const recordsToInsert = log.qc_records.map((r) => {
        const uniqueId = `rec-${generateId()}`;
        if (r.id) {
          idMap.set(r.id, uniqueId);
        }

        const validStatus: QCStatus =
          r.status === 'Rejected' ? 'Rejected' : r.status === 'Rework' ? 'Rework' : 'Accepted';

        return {
          id: uniqueId,
          log_id: logId,
          stage: r.stage || 'Final QC',
          item_name: r.item_name || 'Unnamed Panel',
          category: r.category || '',
          in_out: r.in_out || 'Indoor',
          serial_no: r.serial_no || '',
          job_card_no: r.job_card_no || r.serial_no || '',
          team_vendor: r.team_vendor || '',
          client: r.client || '',
          qty: Math.max(1, Number(r.qty) || 1),
          docs: r.docs || 'Yes',
          inspection_time: r.inspection_time || '10:00',
          status: validStatus,
          remarks: r.remarks || '',
          checklist_data: r.checklist_data || null,
        };
      });

      const { error: recErr } = await supabaseQC.from('qc_records').insert(recordsToInsert);
      if (recErr) throw new Error(`Error saving QC records: ${recErr.message}`);
    }

    // 4. Insert Reworks
    if (log.reworks && log.reworks.length > 0) {
      const reworksToInsert = log.reworks.map((rw) => {
        const mappedQcId = rw.qc_record_id ? idMap.get(rw.qc_record_id) || rw.qc_record_id : null;
        const validDefectType: DefectType = rw.defect_type === 'Rejected' ? 'Rejected' : 'Rework';
        const validVerif: VerificationStatus =
          rw.verification_status === 'OK' || (rw.verification_status as any) === 'Verified OK'
            ? 'OK'
            : 'Pending';

        return {
          id: `rw-${generateId()}`,
          log_id: logId,
          qc_record_id: mappedQcId,
          job_card_no: rw.job_card_no || '',
          issue_date: rw.issue_date || log.entry_date,
          item_name: rw.item_name || 'Panel Defect',
          team_vendor: rw.team_vendor || '',
          stage: rw.stage || 'Wiring',
          defect_type: validDefectType,
          qty: Math.max(1, Number(rw.qty) || 1),
          reason: rw.reason || 'Defect noted during inspection',
          root_cause: rw.root_cause || '',
          action_taken: rw.action_taken || '',
          corrective_action: rw.corrective_action || '',
          verification_status: validVerif,
          floor_status: rw.floor_status || (validVerif === 'OK' ? 'qc_approved' : 'qc_alert'),
          floor_fixed_by: rw.floor_fixed_by || null,
          floor_fixed_at: rw.floor_fixed_at || null,
          floor_notes: rw.floor_notes || null,
        };
      });

      const { error: rwErr } = await supabaseQC.from('reworks').insert(reworksToInsert);
      if (rwErr) throw new Error(`Error saving Rework records: ${rwErr.message}`);
    }

    // 5. Insert Objectives
    if (log.is_weekly && log.weekly_objectives && log.weekly_objectives.length > 0) {
      const objectivesToInsert = log.weekly_objectives.map((o, idx) => ({
        id: generateId('obj'),
        log_id: logId,
        objective_no: o.objective_no || idx + 1,
        objective_text: o.objective_text || '',
        completed_status: o.completed_status || 'In progress',
        remarks: o.remarks || '',
      }));

      const { error: objErr } = await supabaseQC.from('weekly_objectives').insert(objectivesToInsert);
      if (objErr) throw new Error(`Error saving Weekly Objectives: ${objErr.message}`);
    }

    return this.getLogById(logId) as Promise<QCLog>;
  },

  async deleteLog(id: string): Promise<boolean> {
    await supabaseQC.from('qc_records').delete().eq('log_id', id);
    await supabaseQC.from('reworks').delete().eq('log_id', id);
    await supabaseQC.from('weekly_objectives').delete().eq('log_id', id);
    const { error } = await supabaseQC.from('qc_logs').delete().eq('id', id);
    if (error) throw error;
    return true;
  },

  async updateRework(id: string, updates: Partial<ReworkRecord>): Promise<boolean> {
    const { error } = await supabaseQC
      .from('reworks')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (error) throw error;
    return true;
  },

  async toggleReworkVerification(id: string, currentStatus: VerificationStatus): Promise<VerificationStatus> {
    const newStatus: VerificationStatus = currentStatus === 'OK' ? 'Pending' : 'OK';
    if (newStatus === 'OK') {
      await this.approveProductionCorrectionInQC(id);
    } else {
      await this.updateRework(id, {
        verification_status: 'Pending',
        floor_status: 'qc_alert',
      });
    }
    return newStatus;
  },

  async updateQCRecordAfterCorrection(
    recordId: string,
    updates: Partial<QCRecord>,
    reworkDraft?: {
      defect_type?: DefectType;
      stage?: string;
      reason?: string;
      root_cause?: string;
      action_taken?: string;
      corrective_action?: string;
      log_id?: string;
      issue_date?: string;
    }
  ): Promise<boolean> {
    const nowIso = new Date().toISOString();
    const { error } = await supabaseQC
      .from('qc_records')
      .update({
        stage: updates.stage,
        item_name: updates.item_name,
        category: updates.category,
        in_out: updates.in_out,
        serial_no: updates.serial_no,
        job_card_no: updates.job_card_no,
        team_vendor: updates.team_vendor,
        client: updates.client,
        qty: updates.qty,
        docs: updates.docs,
        inspection_time: updates.inspection_time,
        status: updates.status,
        remarks: updates.remarks,
        checklist_data: updates.checklist_data ?? null,
      })
      .eq('id', recordId);

    if (error) throw error;

    // Keep reworks table strictly in sync with edited QC Verdict & defect details
    if (updates.status === 'Accepted') {
      await supabaseQC
        .from('reworks')
        .update({
          verification_status: 'OK',
          floor_status: 'qc_approved',
          updated_at: nowIso,
        })
        .eq('qc_record_id', recordId);
    } else if (updates.status === 'Rework' || updates.status === 'Rejected') {
      const defectType: DefectType =
        reworkDraft?.defect_type || (updates.status === 'Rejected' ? 'Rejected' : 'Rework');

      const { data: existingRework } = await supabaseQC
        .from('reworks')
        .select('id')
        .eq('qc_record_id', recordId)
        .limit(1);

      if (existingRework && existingRework.length > 0) {
        await supabaseQC
          .from('reworks')
          .update({
            job_card_no: updates.job_card_no || updates.serial_no || '',
            item_name: updates.item_name || 'Panel Defect',
            team_vendor: updates.team_vendor || '',
            stage: reworkDraft?.stage || updates.stage || 'Final QC',
            defect_type: defectType,
            qty: Math.max(1, Number(updates.qty) || 1),
            reason: reworkDraft?.reason || updates.remarks || 'Defect updated in QC record',
            root_cause: reworkDraft?.root_cause ?? '',
            action_taken: reworkDraft?.action_taken ?? '',
            corrective_action: reworkDraft?.corrective_action ?? '',
            verification_status: 'Pending',
            floor_status: 'qc_alert',
            floor_fixed_by: null,
            floor_fixed_at: null,
            floor_notes: null,
            updated_at: nowIso,
          })
          .eq('id', existingRework[0].id);
      } else {
        let logId = reworkDraft?.log_id || '';
        if (!logId) {
          const { data: recRow } = await supabaseQC
            .from('qc_records')
            .select('log_id')
            .eq('id', recordId)
            .maybeSingle();
          logId = recRow?.log_id || '';
        }
        if (logId) {
          await supabaseQC.from('reworks').insert({
            id: `rw-${generateId()}`,
            log_id: logId,
            qc_record_id: recordId,
            job_card_no: updates.job_card_no || updates.serial_no || '',
            issue_date: reworkDraft?.issue_date || nowIso.slice(0, 10),
            item_name: updates.item_name || 'Panel Defect',
            team_vendor: updates.team_vendor || '',
            stage: reworkDraft?.stage || updates.stage || 'Final QC',
            defect_type: defectType,
            qty: Math.max(1, Number(updates.qty) || 1),
            reason: reworkDraft?.reason || updates.remarks || 'Defect logged via QC record correction',
            root_cause: reworkDraft?.root_cause || '',
            action_taken: reworkDraft?.action_taken || '',
            corrective_action: reworkDraft?.corrective_action || '',
            verification_status: 'Pending',
            floor_status: 'qc_alert',
          });
        }
      }
    }

    return true;
  },

  async getActiveProductionQCAlerts(): Promise<ReworkRecord[]> {
    const { data, error } = await supabaseQC
      .from('reworks')
      .select('*')
      .in('floor_status', ['qc_alert', 'sent_to_qc'])
      .not('job_card_no', 'is', null)
      .neq('job_card_no', '')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching production QC alerts:', error);
      return [];
    }
    return (data || []) as ReworkRecord[];
  },

  async markProductionCorrectedAndSendToQC(
    reworkId: string,
    params: { fixedBy: string; actionTaken: string; notes?: string }
  ): Promise<boolean> {
    const nowIso = new Date().toISOString();
    const { error } = await supabaseQC
      .from('reworks')
      .update({
        floor_status: 'sent_to_qc',
        floor_fixed_by: params.fixedBy,
        floor_fixed_at: nowIso,
        floor_notes: params.notes || '',
        action_taken: params.actionTaken,
        updated_at: nowIso,
      })
      .eq('id', reworkId);

    if (error) throw error;
    return true;
  },

  async approveProductionCorrectionInQC(
    reworkId: string,
    qcRecordId?: string | null,
    verifiedBy?: string
  ): Promise<boolean> {
    const nowIso = new Date().toISOString();
    const { data: rwRow } = await supabaseQC
      .from('reworks')
      .select('qc_record_id, corrective_action')
      .eq('id', reworkId)
      .maybeSingle();

    const correctiveNote =
      rwRow?.corrective_action && rwRow.corrective_action.trim()
        ? rwRow.corrective_action
        : verifiedBy
          ? `QC Approved & Verified after production rework (${verifiedBy})`
          : 'QC Approved & Verified after production rework';

    const { error } = await supabaseQC
      .from('reworks')
      .update({
        floor_status: 'qc_approved',
        verification_status: 'OK',
        corrective_action: correctiveNote,
        updated_at: nowIso,
      })
      .eq('id', reworkId);

    if (error) throw error;

    const targetQcId = qcRecordId || rwRow?.qc_record_id;
    if (targetQcId) {
      const { data: remainingPending } = await supabaseQC
        .from('reworks')
        .select('id')
        .eq('qc_record_id', targetQcId)
        .neq('verification_status', 'OK')
        .limit(1);

      if (!remainingPending || remainingPending.length === 0) {
        const { data: qcRec } = await supabaseQC
          .from('qc_records')
          .select('checklist_data')
          .eq('id', targetQcId)
          .maybeSingle();

        let patchedChecklist = qcRec?.checklist_data || null;
        if (patchedChecklist && Array.isArray(patchedChecklist.items)) {
          patchedChecklist = {
            ...patchedChecklist,
            items: patchedChecklist.items.map((it: any) =>
              it.status === 'Not OK'
                ? {
                    ...it,
                    status: 'OK',
                    reworkSign: verifiedBy || 'QC Approved',
                    observation: it.observation
                      ? `${it.observation} (Verified Fixed)`
                      : 'Verified Fixed',
                  }
                : it
            ),
          };
        }

        await supabaseQC
          .from('qc_records')
          .update({
            status: 'Accepted',
            checklist_data: patchedChecklist,
          })
          .eq('id', targetQcId);
      }
    }

    return true;
  },

  async resolvePanelQCAlertsAfterAcceptance(jobCardNo: string, verifiedBy?: string): Promise<void> {
    if (!jobCardNo) return;
    const nowIso = new Date().toISOString();
    await supabaseQC
      .from('reworks')
      .update({
        floor_status: 'qc_approved',
        verification_status: 'OK',
        corrective_action: verifiedBy
          ? `Re-inspected & Accepted in Final QC (${verifiedBy})`
          : 'Re-inspected & Accepted in Final QC',
        updated_at: nowIso,
      })
      .eq('job_card_no', jobCardNo)
      .in('floor_status', ['qc_alert', 'sent_to_qc']);
  },

  async getAllRegisters(period: string = 'all', startDate?: string, endDate?: string) {
    const logs = await this.getAllLogs(period, startDate, endDate);

    const allQC: (QCRecord & { log_date: string; employee_name: string; log_id: string })[] = [];
    const allReworks: (ReworkRecord & { log_date: string; employee_name: string; log_id: string })[] = [];

    logs.forEach((log) => {
      (log.qc_records || []).forEach((q) => {
        allQC.push({
          ...q,
          log_date: log.entry_date,
          employee_name: log.employee_name,
          log_id: log.id,
        });
      });

      (log.reworks || []).forEach((rw) => {
        allReworks.push({
          ...rw,
          log_date: log.entry_date,
          employee_name: log.employee_name,
          log_id: log.id,
        });
      });
    });

    return { qcRecords: allQC, reworks: allReworks, logs };
  },
};
