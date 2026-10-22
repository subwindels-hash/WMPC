/**
 * Delivery personnel workflows — the same shipment endpoints the delivery
 * dashboard uses on web (`/shipments/driver/jobs`, status + proof of delivery).
 */
import api, { getData, postData, putData } from "../api/client";
import type { Shipment } from "../types";

export async function getDriverJobs(status?: string): Promise<Shipment[]> {
  const data = await getData<Shipment[] | { items?: Shipment[] }>(
    "/shipments/driver/jobs",
    {
      params: { limit: 100, ...(status ? { status } : {}) },
    },
  );
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export async function getShipment(id: number): Promise<Shipment> {
  return getData<Shipment>(`/shipments/${id}`);
}

export async function updateShipmentStatus(
  id: number,
  status: string,
  note?: string,
): Promise<Shipment> {
  return putData<Shipment>(`/shipments/${id}/status`, {
    status,
    ...(note ? { note } : {}),
  });
}

/** Proof of delivery takes an uploaded image URL (reuses the media uploader). */
export async function uploadProofOfDelivery(
  id: number,
  imageUrl: string,
): Promise<Shipment> {
  return postData<Shipment>(`/shipments/${id}/proof`, { imageUrl });
}

export async function uploadProofImage(file: {
  uri: string;
  name: string;
  type: string;
}): Promise<string> {
  const form = new FormData();
  form.append("file", file as unknown as Blob);
  const res = await api.post("/products/media-upload", form);
  const url = res.data?.data?.url as string | undefined;
  if (!url) throw new Error("Upload failed");
  return url;
}

export const DELIVERY_STATUS_FLOW = [
  { value: "ASSIGNED", label: "Assigned" },
  { value: "PICKED_UP", label: "Picked up" },
  { value: "IN_TRANSIT", label: "In transit" },
  { value: "OUT_FOR_DELIVERY", label: "Out for delivery" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "FAILED", label: "Failed attempt" },
] as const;
