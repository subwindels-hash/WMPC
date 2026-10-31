import { EscrowLedger as EscrowLedgerType } from './escrow.types';

export interface Order {
  id: number;
  orderNumber: string;
  customerId: number;
  vendorId: number;
  status: OrderStatus;
  is_demo?: boolean;
  subtotal: string;
  totalAmount: string;
  shippingFee: string;
  taxAmount: string;
  currency: string;
  paymentMethod: string;
  createdAt: string;
  paidAt?: string;
  deliveredAt?: string;
  items?: OrderItem[];
  escrow?: EscrowLedgerType | null;
  customer?: { id: number; firstName: string; lastName: string };
  vendor?: { id: number; firstName: string; lastName: string };
}

export type OrderStatus =
  | 'PENDING' | 'PAID' | 'PROCESSING' | 'SHIPPED'
  | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'COMPLETED'
  | 'CANCELLED' | 'REFUNDED';

export interface OrderItem {
  id: number;
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: string;
  totalPrice: string;
}
