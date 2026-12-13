'use client';

import React from 'react';
import { FlexibleChartCard } from '@/components/FlexibleChartCard';

interface ProcessDoughnutChartProps {
  data: Record<string, number>;
  onSelectStage: (stage: string) => void;
}

export function ProcessDoughnutChart({ data, onSelectStage }: ProcessDoughnutChartProps) {
  return (
    <FlexibleChartCard
      title="Process-wise Defect Breakdown"
      badgeText="Click to drill down"
      labels={Object.keys(data)}
      values={Object.values(data)}
      valueLabel="Defects"
      defaultType="pie"
      emptyLabel="No Defect Data"
      heightClass="min-h-[220px]"
      onSelectLabel={onSelectStage}
    />
  );
}
