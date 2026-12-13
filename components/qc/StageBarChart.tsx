'use client';

import React from 'react';
import { FlexibleChartCard } from '@/components/FlexibleChartCard';

interface StageBarChartProps {
  data: Record<string, number>;
  onSelectStage: (stage: string) => void;
}

export function StageBarChart({ data, onSelectStage }: StageBarChartProps) {
  return (
    <FlexibleChartCard
      title="QC Status by Stage"
      badgeText="Click to drill down"
      labels={Object.keys(data)}
      values={Object.values(data)}
      valueLabel="Inspections"
      defaultType="bar"
      emptyLabel="No Data"
      heightClass="min-h-[220px]"
      onSelectLabel={onSelectStage}
    />
  );
}
