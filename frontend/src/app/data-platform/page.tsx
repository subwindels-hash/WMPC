
'use client';
export default function DataPlatformPage() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Data Platform & Analytics Lake — Step 169</h1>
      <p className="text-xs text-gray-500">Data lake/warehouse, ETL/ELT, streaming/batch processing, AI training datasets, self-service analytics, data catalog/sharing, governance integration, enterprise reporting. Pure etlStatus lastRun/schedule IDLE/RUNNING/OVERDUE, pipelineHealth steps failed, datasetSize bytes to KB/MB/GB, selfServiceQuery valid tables, dataSharingPermission allowed/expired.</p>
      <div className="border rounded p-4"><h3 className="font-semibold">Data Lake/Warehouse, ETL/ELT, Streaming/Batch, AI Datasets, Self-Service, Catalog Sharing, Enterprise Reports</h3><div className="text-xs text-gray-500 mt-2">DataLake name/type s3/gcs/azure/location/config/is_active + DataWarehouse name/type redshift/bigquery/snowflake/postgres/connection/is_active + EtlJob name/type ETL/ELT/source/destination/schedule/status IDLE/RUNNING/SUCCESS/FAILED/last_run_at + DataPipeline name/steps source/transformation/destination/status + StreamingJob source kafka/kinesis/pulsar/destination/status + BatchJob name/schedule/status + AiTrainingDataset name/description/source/size_bytes/format/is_active + SelfServiceAnalytics name/query/visualization_type table/chart/dashboard/config/created_by + DataCatalogSharing catalog_id/shared_with_user_id/tenant_id/permission view/edit/expires_at + EnterpriseReport name/type/data/generated_at. Reuses DataCatalog/DataQualityReport/BiReport/AnalyticsEvent/ProductAnalytics.</div></div>
    </div>
  );
}
