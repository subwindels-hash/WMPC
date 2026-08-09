'use client';
import DataPlatformManager from '@/components/dataPlatform/DataPlatformManager';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Data Platform & Analytics Lake — Step 169 (Batch 2 deep)</h1>
      <p className="text-xs text-gray-500">Data lake/warehouse, ETL/ELT, streaming/batch, AI training datasets, self-service analytics, data catalog/sharing, governance integration, enterprise reporting. Pure etlStatus IDLE/RUNNING/OVERDUE, pipelineHealth, datasetSize, selfServiceQuery, dataSharingPermission allowed/expired.</p>
      <DataPlatformManager />
    </div>
  );
}
