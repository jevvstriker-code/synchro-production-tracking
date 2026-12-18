import { supabase } from '@/lib/supabase/client';
import { StageLog, PRODUCTION_STAGES } from '@/types';
import { formatLocalDate, computeStageElapsedSeconds, hasReached7PMCutoff } from '@/lib/timeUtils';

export const stageLogService = {
  async getStagesForJobCard(jobCardId: string): Promise<StageLog[]> {
    const { data, error } = await supabase
      .from('stage_logs')
      .select('*')
      .eq('job_card_id', jobCardId)
      .order('stage_index', { ascending: true });

    if (error) {
      console.error(`Error fetching stages for job card ${jobCardId}:`, error);
      throw error;
    }
    return (data || []) as StageLog[];
  },

  async startStage(
    stageId: string,
    jobCardId: string,
    stageIndex: number,
    operatorName: string
  ): Promise<StageLog> {
    // Sequential stage enforcement: previous stage must be completed
    if (stageIndex > 0) {
      const { data: stages } = await supabase
        .from('stage_logs')
        .select('stage_index, status, stage_name')
        .eq('job_card_id', jobCardId)
        .order('stage_index', { ascending: true });

      const prev = stages?.find((s) => s.stage_index === stageIndex - 1);
      if (prev && prev.status !== 'completed') {
        throw new Error(
          `Sequential Stage Rule: Stage ${stageIndex} (${prev.stage_name}) must be completed before starting this stage.`
        );
      }
    }

    const now = new Date();
    const dateStr = formatLocalDate(now);
    const timeStr = now.toTimeString().substring(0, 8);
    const startedAt = now.toISOString();

    const { data: updatedStage, error: stageErr } = await supabase
      .from('stage_logs')
      .update({
        status: 'in_progress',
        start_date: dateStr,
        start_time: timeStr,
        started_at: startedAt,
        operator_name: operatorName,
        is_timer_paused: false,
        accumulated_seconds: 0,
        last_resumed_at: startedAt,
        updated_at: startedAt,
      })
      .eq('id', stageId)
      .select()
      .single();

    if (stageErr || !updatedStage) {
      console.error('Error starting stage:', stageErr);
      throw stageErr;
    }

    // Update job card current_stage (do not downgrade dispatched panels)
    const stageName = PRODUCTION_STAGES[stageIndex]?.name || 'In Production';
    await supabase
      .from('job_cards')
      .update({
        current_stage: stageName,
        current_stage_idx: stageIndex,
        status: 'in_progress',
        updated_at: startedAt,
      })
      .eq('id', jobCardId)
      .neq('status', 'dispatched');

    return updatedStage as StageLog;
  },

  async pauseStageTimer(stageId: string): Promise<StageLog> {
    const now = new Date();
    const { data: existing } = await supabase
      .from('stage_logs')
      .select('status, started_at, accumulated_seconds, last_resumed_at, is_timer_paused')
      .eq('id', stageId)
      .single();

    if (existing?.is_timer_paused) {
      return existing as StageLog;
    }

    const newAccumulated = existing
      ? computeStageElapsedSeconds(
          { ...existing, status: existing.status || 'in_progress', is_timer_paused: false } as StageLog,
          now.getTime()
        )
      : 0;

    const { data: updated, error } = await supabase
      .from('stage_logs')
      .update({
        is_timer_paused: true,
        accumulated_seconds: newAccumulated,
        last_resumed_at: null,
        updated_at: now.toISOString(),
      })
      .eq('id', stageId)
      .eq('is_timer_paused', false)
      .select()
      .single();

    if (error || !updated) {
      throw error || new Error('Failed to pause timer');
    }
    return updated as StageLog;
  },

  async resumeStageTimer(stageId: string): Promise<StageLog> {
    const now = new Date();
    const { data: updated, error } = await supabase
      .from('stage_logs')
      .update({
        is_timer_paused: false,
        last_resumed_at: now.toISOString(),
        updated_at: now.toISOString(),
      })
      .eq('id', stageId)
      .select()
      .single();

    if (error || !updated) {
      throw error || new Error('Failed to resume timer');
    }
    return updated as StageLog;
  },

  async completeStage(
    stageId: string,
    jobCardId: string,
    stageIndex: number,
    payload: {
      operatorName: string;
      delayReason?: string;
      delayNotes?: string;
    }
  ): Promise<{ updatedStage: StageLog; nextStageIndex: number; isAllComplete: boolean }> {
    // Sequential stage enforcement: previous stage must be completed
    if (stageIndex > 0) {
      const { data: stages } = await supabase
        .from('stage_logs')
        .select('stage_index, status, stage_name')
        .eq('job_card_id', jobCardId)
        .order('stage_index', { ascending: true });

      const prev = stages?.find((s) => s.stage_index === stageIndex - 1);
      if (prev && prev.status !== 'completed') {
        throw new Error(
          `Sequential Stage Rule: Stage ${stageIndex} (${prev.stage_name}) must be completed before completing this stage.`
        );
      }
    }

    const now = new Date();
    const dateStr = formatLocalDate(now);
    const timeStr = now.toTimeString().substring(0, 8);
    const completedAt = now.toISOString();

    // Fetch existing stage to calculate active elapsed working time safely
    const { data: existing } = await supabase
      .from('stage_logs')
      .select('status, started_at, start_date, start_time, accumulated_seconds, last_resumed_at, is_timer_paused')
      .eq('id', stageId)
      .single();

    const totalSeconds = Math.max(
      60,
      existing
        ? computeStageElapsedSeconds(
            { ...existing, status: existing.status === 'pending' ? 'in_progress' : existing.status } as StageLog,
            now.getTime()
          )
        : 60
    );

    const durationHours = Math.max(0.1, Number((totalSeconds / 3600).toFixed(2)));
    const durationDisplay = `${durationHours.toFixed(1)}h`;
    const delayReason = payload.delayReason || 'None';

    const { data: updatedStage, error: stageErr } = await supabase
      .from('stage_logs')
      .update({
        status: 'completed',
        start_date: existing?.start_date || dateStr,
        start_time: existing?.start_time || '09:00:00',
        started_at: existing?.started_at || completedAt,
        end_date: dateStr,
        end_time: timeStr,
        completed_at: completedAt,
        duration_hours: durationHours,
        duration_display: durationDisplay,
        accumulated_seconds: totalSeconds,
        is_timer_paused: false,
        last_resumed_at: null,
        operator_name: payload.operatorName,
        delay_reason: delayReason,
        delay_notes: payload.delayNotes || null,
        updated_at: completedAt,
      })
      .eq('id', stageId)
      .select()
      .single();

    if (stageErr || !updatedStage) {
      console.error('Error completing stage:', stageErr);
      throw stageErr;
    }

    // Advance JobCard to first remaining incomplete stage, or move to FG Line when all 11 complete
    const { data: allStages } = await supabase
      .from('stage_logs')
      .select('stage_index, stage_name, status')
      .eq('job_card_id', jobCardId)
      .order('stage_index', { ascending: true });

    const nextIncomplete = (allStages || []).find((s: any) => s.status !== 'completed');
    const isAllComplete = allStages && allStages.length > 0 ? !nextIncomplete : stageIndex + 1 >= PRODUCTION_STAGES.length;
    const nextIndex = isAllComplete
      ? PRODUCTION_STAGES.length
      : nextIncomplete
      ? nextIncomplete.stage_index
      : stageIndex + 1;

    if (isAllComplete) {
      await supabase
        .from('job_cards')
        .update({
          current_stage: 'FG Line (Ready for Dispatch)',
          current_stage_idx: PRODUCTION_STAGES.length - 1,
          status: 'completed',
          production_end_date: dateStr,
          updated_at: completedAt
        })
        .eq('id', jobCardId);
    } else {
      const nextStageName = nextIncomplete ? nextIncomplete.stage_name : PRODUCTION_STAGES[nextIndex].name;
      await supabase
        .from('job_cards')
        .update({
          current_stage: nextStageName,
          current_stage_idx: nextIndex,
          status: delayReason !== 'None' ? 'delayed' : 'in_progress',
          updated_at: completedAt
        })
        .eq('id', jobCardId);
    }

    return {
      updatedStage: updatedStage as StageLog,
      nextStageIndex: nextIndex,
      isAllComplete
    };
  },

  async adminOverrideStage(
    stageId: string,
    overrideData: {
      startDate: string;
      startTime: string;
      endDate?: string;
      endTime?: string;
      durationHours?: number;
      operatorName: string;
      delayReason: string;
      adminName: string;
      reason: string;
    }
  ): Promise<StageLog> {
    const now = new Date().toISOString();
    const durationDisplay = overrideData.durationHours
      ? `${overrideData.durationHours.toFixed(1)}h`
      : undefined;

    const { data, error } = await supabase
      .from('stage_logs')
      .update({
        start_date: overrideData.startDate,
        start_time: overrideData.startTime,
        started_at: `${overrideData.startDate}T${overrideData.startTime}`,
        end_date: overrideData.endDate || null,
        end_time: overrideData.endTime || null,
        completed_at: overrideData.endDate && overrideData.endTime
          ? `${overrideData.endDate}T${overrideData.endTime}`
          : null,
        duration_hours: overrideData.durationHours,
        duration_display: durationDisplay,
        operator_name: overrideData.operatorName,
        delay_reason: overrideData.delayReason,
        is_admin_override: true,
        admin_override_reason: overrideData.reason,
        admin_override_by: overrideData.adminName,
        admin_override_at: now,
        updated_at: now
      })
      .eq('id', stageId)
      .select()
      .single();

    if (error) {
      console.error(`Error overriding stage ${stageId}:`, error);
      throw error;
    }
    return data as StageLog;
  },

  /** Check if a job card has an approved overtime extension after 7 PM today */
  async hasApprovedOvertimeToday(jobCardNo: string): Promise<boolean> {
    if (!jobCardNo) return false;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const { data, error } = await supabase
      .from('approval_requests')
      .select('id')
      .eq('request_type', 'overtime_extend')
      .eq('status', 'approved')
      .eq('job_card_no', jobCardNo)
      .gte('created_at', todayStart.toISOString())
      .limit(1);
    if (error) return false;
    return (data || []).length > 0;
  },

  /** Auto-pause all running timers at/after 7:00 PM unless approved for overtime today */
  async autoPauseTimersAt7PM(): Promise<number> {
    const now = new Date();
    if (!hasReached7PMCutoff(now)) return 0;

    const { data: runningStages, error } = await supabase
      .from('stage_logs')
      .select('*')
      .eq('status', 'in_progress')
      .eq('is_timer_paused', false);

    if (error || !runningStages || runningStages.length === 0) return 0;

    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);

    const { data: approvedOvertime } = await supabase
      .from('approval_requests')
      .select('action_payload')
      .eq('request_type', 'overtime_extend')
      .eq('status', 'approved')
      .gte('created_at', todayStart.toISOString());

    const exemptJobCardIds = new Set<string>();
    const exemptStageIds = new Set<string>();
    (approvedOvertime || []).forEach((row: any) => {
      if (row.action_payload?.jobCardId) exemptJobCardIds.add(row.action_payload.jobCardId);
      if (row.action_payload?.stageId) exemptStageIds.add(row.action_payload.stageId);
    });

    const nowMs = now.getTime();
    const nowIso = now.toISOString();
    let pausedCount = 0;

    for (const st of runningStages as StageLog[]) {
      if (exemptStageIds.has(st.id) || exemptJobCardIds.has(st.job_card_id)) continue;

      const cappedSeconds = computeStageElapsedSeconds(st, nowMs, false);
      const { error: upErr } = await supabase
        .from('stage_logs')
        .update({
          is_timer_paused: true,
          accumulated_seconds: cappedSeconds,
          last_resumed_at: null,
          updated_at: nowIso,
        })
        .eq('id', st.id)
        .eq('is_timer_paused', false);

      if (!upErr) pausedCount++;
    }

    return pausedCount;
  },
};
