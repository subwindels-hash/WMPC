'use client';
import { useState } from 'react';

export default function MediaManager({ productId }: { productId: number }) {
  const [images, setImages] = useState<string[]>([]);
  const [isCapturing, setIsCapturing] = useState(false);

  return (
    <div className="border rounded p-4 space-y-4">
      <h4 className="font-semibold">Media — unlimited images/video/audio/docs + 360°/3D/AR</h4>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border-2 border-dashed rounded p-6 text-center">
          <div className="text-3xl mb-2">📸</div>
          <div className="text-sm font-medium">Standard Images / Video / Docs</div>
          <div className="text-xs text-gray-500">JPG, PNG, WebP, MP4, PDF, manuals — CDN + optimization + watermarking</div>
          <button className="mt-3 text-sm bg-gray-900 text-white px-3 py-1 rounded">Upload (S3/R2 in prod)</button>
        </div>
        <div className="border-2 border-dashed rounded p-6 text-center bg-blue-50 dark:bg-blue-900/10">
          <div className="text-3xl mb-2">🔄</div>
          <div className="text-sm font-medium">AI 360 Capture Assistant (v4.7 merge)</div>
          <div className="text-xs text-gray-500">Phone-camera guided: front/back/left/right/top/bottom + optional diagonals. Auto background removal, align, lighting, stitch.</div>
          <button onClick={() => setIsCapturing(!isCapturing)} className="mt-3 text-sm bg-blue-600 text-white px-3 py-1 rounded">{isCapturing ? 'Capturing...' : 'Start 6-Position Capture'}</button>
          {isCapturing && (
            <div className="mt-3 grid grid-cols-3 gap-2 text-[10px]">
              {['front','back','left','right','top','bottom'].map(p => (
                <div key={p} className="bg-white dark:bg-gray-800 p-2 rounded border">📷 {p} ✓</div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <div className="font-medium text-sm">3D Viewer — glTF/GLB/USDZ/OBJ/FBX, AR-ready</div>
          <div className="text-xs text-gray-500">AI 3D Reconstruction: GLB/GLTF from capture photos, mesh/texture optimization</div>
          <div className="mt-2 text-xs font-mono">Supported: GLB, GLTF, USDZ, OBJ, FBX — lighting/shadows/reflection, exploded views</div>
        </div>
        <div className="border rounded p-4">
          <div className="font-medium text-sm">AR — View in room / on table / on body / in space</div>
          <div className="text-xs text-gray-500">QR launch, Apple Quick Look, Android Scene Viewer — reuse existing `product_media` schema</div>
        </div>
      </div>
      <div className="text-xs text-gray-500">Event Ticket Media (v4.7 merge): venue walkthroughs, interactive seating previews, stage/booth previews — reuses same media tables via same viewer component.</div>
    </div>
  );
}
