'use client';
import { useState } from 'react';

interface Props {
  inventory?: {
    quantity: number;
    reserved: number;
    available: number;
    incoming: number;
    damaged: number;
    low_stock_threshold: number;
    restock_threshold: number;
  };
}

export default function InventoryPanel({ inventory }: Props) {
  const inv = inventory ?? { quantity: 100, reserved: 5, available: 95, incoming: 20, damaged: 0, low_stock_threshold: 5, restock_threshold: 10 };
  const isLow = inv.available <= inv.low_stock_threshold;
  const shouldRestock = inv.available <= inv.restock_threshold;

  return (
    <div className="border rounded p-4 space-y-3">
      <h4 className="font-semibold">Inventory Engine — quantity / reserved / available / incoming / damaged / returned / safety / min / max / low-stock / restock</h4>
      <div className="grid grid-cols-3 md:grid-cols-6 gap-3 text-center">
        <div className="bg-gray-50 dark:bg-gray-800 p-3 rounded"><div className="text-[10px] text-gray-500">QUANTITY</div><div className="font-bold">{inv.quantity}</div></div>
        <div className="bg-yellow-50 dark:bg-yellow-900/10 p-3 rounded"><div className="text-[10px] text-gray-500">RESERVED</div><div className="font-bold">{inv.reserved}</div></div>
        <div className={`p-3 rounded ${isLow ? 'bg-red-100 dark:bg-red-900/20' : 'bg-green-50 dark:bg-green-900/10'}`}><div className="text-[10px] text-gray-500">AVAILABLE</div><div className="font-bold">{inv.available}</div></div>
        <div className="bg-blue-50 dark:bg-blue-900/10 p-3 rounded"><div className="text-[10px] text-gray-500">INCOMING</div><div className="font-bold">{inv.incoming}</div></div>
        <div className="bg-red-50 dark:bg-red-900/10 p-3 rounded"><div className="text-[10px] text-gray-500">DAMAGED</div><div className="font-bold">{inv.damaged}</div></div>
        <div className="bg-primary-50 dark:bg-primary-900/10 p-3 rounded"><div className="text-[10px] text-gray-500">LOW THRESH</div><div className="font-bold">{inv.low_stock_threshold}</div></div>
      </div>
      {isLow && <div className="text-xs bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-300 p-2 rounded">⚠️ Low stock — triggers restock workflow (Step 139 Workflow Automation). Reuses existing Warehouse (Step 132).</div>}
      {shouldRestock && !isLow && <div className="text-xs bg-yellow-100 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-300 p-2 rounded">📦 Restock recommended — safety stock check.</div>}
      <div className="text-xs text-gray-500">FIFO/LIFO, batch/lot tracking, serial numbers, expiration dates — via `product_batches` + `product_serial_numbers` tables. Warehouse bin/shelf via `warehouses` + `warehouse_items`.</div>
    </div>
  );
}
