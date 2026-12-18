import { supabase, supabaseQC } from '@/lib/supabase/client';
import { ApprovalRequest, ApprovalRequestStatus, PRODUCTION_STAGES, StageLog } from '@/types';
import { stageLogService } from '@/services/stageLogService';
import { auditService } from '@/services/auditService';
import { formatLocalDate, computeStageElapsedSeconds } from '@/lib/timeUtils';

export const approvalService = {
  async getPendingRequests(): Promise<ApprovalRequest[]> {
    const { data, error } = await supabase
      .from('approval_requests')
      .select('*')
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching pending approval requests:', error);
      throw error;
    }
    return (data || []) as ApprovalRequest[];
  },

  async getAllRequests(limit: number = 50): Promise<ApprovalRequest[]> {
    const { data, error } = await supabase
      .from('approval_requests')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('Error fetching all approval requests:', error);
      throw error;
    }
    return (data || []) as ApprovalRequest[];
  },

  async createRequest(payload: {
    request_type: ApprovalRequest['request_type'];
    job_card_no: string;
    panel_name?: string;
    stage_name?: string;
    requester_name: string;
    requester_role: string;
    requester_id?: string;
    action_payload: any;
  }): Promise<ApprovalRequest> {
    const { data, error } = await supabase
      .from('approval_requests')
      .insert({
        request_type: payload.request_type,
        job_card_no: payload.job_card_no,
        panel_name: payload.panel_name || null,
        stage_name: payload.stage_name || null,
        requester_name: payload.requester_name,
        requester_role: payload.requester_role,
        requester_id: payload.requester_id || null,
        action_payload: payload.action_payload,
        status: 'pending',
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating approval request:', error);
      throw error;
    }

    // Log to audit trail that a change request was submitted
    try {
      await auditService.logAudit({
        job_card_no: payload.job_card_no,
        action: `Approval Requested: ${payload.request_type}`,
        actor_name: payload.requester_name,
        actor_role: payload.requester_role,
        details: `Stage/Panel: ${payload.stage_name || payload.panel_name || 'N/A'} (Awaiting Admin Review)`,
      });
    } catch (e) {
      console.warn('Could not audit approval submission', e);
    }

    return data as ApprovalRequest;
  },

  async approveRequest(requestId: string, adminName: string, adminNotes?: string): Promise<boolean> {
    // 1. Fetch request
    const { data: req, error: fetchErr } = await supabase
      .from('approval_requests')
      .select('*')
      .eq('id', requestId)
      .single();

    if (fetchErr || !req) {
      throw new Error(`Approval request not found: ${fetchErr?.message}`);
    }

    const payload = req.action_payload;

    // 2. Execute the underlying action
    if (req.request_type === 'stage_update') {
      const { stageId, stageIndex, status, operatorName, delayReason, delayNotes, startDate, startTime, endDate, endTime, durationHours, jobCardId } = payload;
      const now = new Date();
      const nowIso = now.toISOString();

      const { data: existingStage } = await supabase
        .from('stage_logs')
        .select('status, started_at, start_date, start_time, accumulated_seconds, last_resumed_at, is_timer_paused')
        .eq('id', stageId)
        .maybeSingle();

      const computedHours =
        durationHours !== undefined
          ? Number(durationHours)
          : existingStage
          ? Math.max(
              0.1,
              Number(
                (
                  Math.max(
                    60,
                    computeStageElapsedSeconds(
                      { ...existingStage, status: existingStage.status === 'pending' ? 'in_progress' : existingStage.status } as StageLog,
                      now.getTime()
                    )
                  ) / 3600
                ).toFixed(2)
              )
            )
          : 0.5;

      const updateData: any = {
        status: status || 'completed',
        operator_name: operatorName,
        delay_reason: delayReason || 'None',
        delay_notes: delayNotes || null,
        completed_at: nowIso,
        is_timer_paused: false,
        duration_hours: computedHours,
        duration_display: `${computedHours.toFixed(1)}h`,
        updated_at: nowIso,
      };

      updateData.start_date = startDate || existingStage?.start_date || formatLocalDate(now);
      updateData.start_time = startTime || existingStage?.start_time || now.toTimeString().substring(0, 8);
      if (endDate) updateData.end_date = endDate;
      if (endTime) updateData.end_time = endTime;

      const { error: stageErr } = await supabase
        .from('stage_logs')
        .update(updateData)
        .eq('id', stageId);

      if (stageErr) throw stageErr;

      // Advance job card if completed (preserve active timers & never downgrade already dispatched panels)
      if (status === 'completed' && jobCardId) {
        const { data: jcRow } = await supabase
          .from('job_cards')
          .select('status')
          .eq('id', jobCardId)
          .maybeSingle();

        if (jcRow?.status !== 'dispatched') {
          const { data: allStages } = await supabase
            .from('stage_logs')
            .select('stage_index, stage_name, status')
            .eq('job_card_id', jobCardId)
            .order('stage_index', { ascending: true });

          const nextIncomplete = (allStages || []).find((s: any) => s.status !== 'completed');
          const isAllComplete = !nextIncomplete;

          await supabase
            .from('job_cards')
            .update({
              current_stage: isAllComplete ? 'FG Line (Ready for Dispatch)' : nextIncomplete.stage_name,
              current_stage_idx: isAllComplete ? 10 : nextIncomplete.stage_index,
              status: isAllComplete ? 'completed' : 'in_progress',
              production_end_date: isAllComplete ? formatLocalDate(now) : null,
              updated_at: nowIso,
            })
            .eq('id', jobCardId);
        }
      }
    } else if (req.request_type === 'job_card_create') {
      const { data: insertedJc, error: jcErr } = await supabase
        .from('job_cards')
        .insert(payload)
        .select()
        .single();
      if (jcErr || !insertedJc) throw jcErr || new Error('Failed to create job card from approval');

      // Automatically generate all 11 production stage records for the approved card
      const stageInserts = PRODUCTION_STAGES.map((stage, idx) => ({
        job_card_id: insertedJc.id,
        stage_index: idx,
        stage_name: stage.name,
        status: 'pending',
        delay_reason: 'None',
        is_admin_override: false,
        is_timer_paused: false,
        accumulated_seconds: 0,
      }));

      const { error: stageErr } = await supabase
        .from('stage_logs')
        .insert(stageInserts);

      if (stageErr) {
        console.error('Error generating stage records for approved job card:', stageErr);
      }
    } else if (req.request_type === 'rework_log') {
      const { error: rwErr } = await supabase
        .from('rework_logs')
        .insert(payload);
      if (rwErr) throw rwErr;
    } else if (req.request_type === 'panel_assign') {
      const { jobCardId, assemblyLine } = payload;
      const { error: asErr } = await supabase
        .from('job_cards')
        .update({ assembly_line: assemblyLine, updated_at: new Date().toISOString() })
        .eq('id', jobCardId);
      if (asErr) throw asErr;
    } else if (req.request_type === 'report_edit') {
      const { jobCardId, updates } = payload;
      if (jobCardId && updates) {
        const { error: repErr } = await supabase
          .from('job_cards')
          .update({
            ...updates,
            updated_at: new Date().toISOString(),
          })
          .eq('id', jobCardId);
        if (repErr) throw repErr;
      }
    } else if (req.request_type === 'qc_report_edit') {
      const { qcRecordId, logId, recordUpdates, logUpdates } = payload;
      if (qcRecordId && recordUpdates) {
        const { error: qcErr } = await supabaseQC
          .from('qc_records')
          .update(recordUpdates)
          .eq('id', qcRecordId);
        if (qcErr) throw qcErr;
      }
      if (logId && logUpdates && Object.keys(logUpdates).length > 0) {
        const { error: logErr } = await supabaseQC
          .from('qc_logs')
          .update(logUpdates)
          .eq('id', logId);
        if (logErr) throw logErr;
      }
    } else if (req.request_type === 'overtime_extend') {
      const { stageId } = payload || {};
      if (stageId) {
        const { data: st } = await supabase
          .from('stage_logs')
          .select('id, status, is_timer_paused')
          .eq('id', stageId)
          .maybeSingle();
        if (st && st.status === 'in_progress' && st.is_timer_paused) {
          const nowIso = new Date().toISOString();
          await supabase
            .from('stage_logs')
            .update({
              is_timer_paused: false,
              last_resumed_at: nowIso,
              updated_at: nowIso,
            })
            .eq('id', stageId);
        }
      }
    }

    // 3. Mark request as approved
    const { error: upErr } = await supabase
      .from('approval_requests')
      .update({
        status: 'approved',
        admin_notes: adminNotes || 'Approved by Admin Manager',
        reviewed_by: adminName,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', requestId);

    if (upErr) throw upErr;

    // 4. Log to audit trail
    await auditService.logAudit({
      job_card_no: req.job_card_no,
      action: `Admin Manager Approved: ${req.request_type}`,
      actor_name: adminName,
      actor_role: 'admin',
      details: `Approved changes submitted by ${req.requester_name} (${req.requester_role}). Notes: ${adminNotes || 'None'}`,
    });

    return true;
  },

  async rejectRequest(requestId: string, adminName: string, adminNotes?: string): Promise<boolean> {
    const { data: req, error: fetchErr } = await supabase
      .from('approval_requests')
      .select('*')
      .eq('id', requestId)
      .single();

    if (fetchErr || !req) {
      throw new Error(`Approval request not found: ${fetchErr?.message}`);
    }

    const { error } = await supabase
      .from('approval_requests')
      .update({
        status: 'rejected',
        admin_notes: adminNotes || 'Rejected by Admin Manager',
        reviewed_by: adminName,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', requestId);

    if (error) throw error;

    await auditService.logAudit({
      job_card_no: req.job_card_no,
      action: `Admin Manager Rejected: ${req.request_type}`,
      actor_name: adminName,
      actor_role: 'admin',
      details: `Rejected changes from ${req.requester_name} (${req.requester_role}). Reason: ${adminNotes || 'Declined'}`,
    });

    return true;
  },
};
