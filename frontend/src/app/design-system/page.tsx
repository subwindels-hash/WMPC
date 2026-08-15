'use client';

import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  Skeleton,
  Spinner,
  StatCard,
  Tabs,
  Textarea,
} from '@wmpc/ui';
import catalogJson from '../../lib/component-catalog.json';
import tokensJson from '../../../tokens/design-tokens.json';

const catalog = catalogJson as any;
const tokens = tokensJson as any;

const STATUS = ['success', 'danger', 'warning', 'info'] as const;
const PALETTES = ['primary', 'accent', 'danger', 'success', 'warning', 'info'] as const;

export default function DesignSystemPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [tab, setTab] = useState('overview');

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-10">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">WMPC Design System</h1>
        <p className="text-sm text-gray-500">
          STEP 211/227 — component library <code>@wmpc/ui</code> ({catalog.stats.components} components) styled
          exclusively from the derived design tokens ({catalog.components.reduce((a: number, c: any) => a + c.tokens.length, 0)}{' '}
          token references across the library).
        </p>
      </header>

      {/* ---- tokens ---- */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold border-b pb-1">Design tokens</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {Object.entries(tokens.color.semantic ?? {}).map(([name, v]: [string, any]) => (
            <div key={name} className="border rounded-lg p-3 space-y-1">
              <div className="h-8 rounded-md border" style={{ backgroundColor: v.$value }} />
              <div className="text-xs font-mono">{name}</div>
              <div className="text-xs text-gray-400 font-mono">{v.$value}</div>
            </div>
          ))}
          {PALETTES.flatMap((p) =>
            ['500', '600'].map((step) => (
              <div key={`${p}-${step}`} className="border rounded-lg p-3 space-y-1">
                <div className="h-8 rounded-md border" style={{ backgroundColor: tokens.color[p]?.[step]?.$value }} />
                <div className="text-xs font-mono">{p}-{step}</div>
                <div className="text-xs text-gray-400 font-mono">{tokens.color[p]?.[step]?.$value}</div>
              </div>
            )),
          )}
        </div>
      </section>

      {/* ---- components ---- */}
      <section className="space-y-6">
        <h2 className="text-lg font-semibold border-b pb-1">Components</h2>

        <div className="grid md:grid-cols-2 gap-4">
          <Card heading="Buttons" description="primary / secondary / outline / ghost / danger">
            <div className="flex flex-wrap gap-2">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Danger</Button>
              <Button loading>Loading</Button>
              <Button disabled>Disabled</Button>
            </div>
          </Card>

          <Card heading="Badges" description="neutral / primary / accent / status variants">
            <div className="flex flex-wrap gap-2">
              <Badge>neutral</Badge>
              <Badge variant="primary">primary</Badge>
              <Badge variant="accent">accent</Badge>
              {STATUS.map((s) => (
                <Badge key={s} variant={s}>{s}</Badge>
              ))}
            </div>
          </Card>

          <Card heading="Form controls" description="Input / Select / Textarea with label + error states">
            <div className="space-y-3">
              <Input label="Email" type="email" placeholder="buyer@example.com" hint="We never share your email." />
              <Input label="Card number" placeholder="1234 …" error="Required field" />
              <Select
                label="Country"
                options={[
                  { value: 'ng', label: 'Nigeria' },
                  { value: 'gh', label: 'Ghana' },
                  { value: 'ke', label: 'Kenya' },
                ]}
                placeholder="Select…"
              />
              <Textarea label="Note" placeholder="Order note…" rows={2} />
            </div>
          </Card>

          <Card heading="Alerts" description="info / success / warning / danger / primary">
            <div className="space-y-2">
              <Alert variant="info" title="Heads up">New settlement window opens Monday.</Alert>
              <Alert variant="success" title="Payment captured">₦45,000 settled to your wallet.</Alert>
              <Alert variant="warning" title="KYC pending">Complete verification before your next payout.</Alert>
              <Alert variant="danger" title="Card expired">This gift card can no longer be redeemed.</Alert>
              <Alert variant="primary" title="Featured">Your listing is live on the marketplace.</Alert>
            </div>
          </Card>

          <Card heading="Stats + feedback" description="StatCard / Spinner / Skeleton / EmptyState">
            <div className="grid grid-cols-2 gap-3 mb-4">
              <StatCard label="Revenue" value="₦1.24M" delta="+12.4%" hint="vs last 30 days" />
              <StatCard label="Refunds" value="₦18k" delta="-3.1%" hint="vs last 30 days" />
            </div>
            <div className="flex items-center gap-3 mb-4">
              <Spinner size="sm" />
              <Spinner size="md" />
              <Skeleton width={140} height={12} />
              <Skeleton variant="circle" width={28} height={28} />
            </div>
            <EmptyState icon="📦" title="No orders yet" description="Orders will appear here once customers check out." action={<Button size="sm" variant="outline">Invite a buyer</Button>} />
          </Card>

          <Card heading="Tabs + Modal" description="Controlled tabs; overlay dialog">
            <Tabs
              activeId={tab}
              onChange={setTab}
              items={[
                { id: 'overview', label: 'Overview', content: <p className="text-sm">Tab one — overview content.</p> },
                { id: 'details', label: 'Details', content: <p className="text-sm">Tab two — details content.</p> },
              ]}
            />
            <div className="mt-4">
              <Button onClick={() => setModalOpen(true)}>Open modal</Button>
            </div>
          </Card>
        </div>

        <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Confirm action" footer={<><Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button><Button onClick={() => setModalOpen(false)}>Confirm</Button></>}>
          <p className="text-sm">This modal is built from the component library primitives — tokens only, no Tailwind.</p>
        </Modal>
      </section>

      {/* ---- catalog ---- */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold border-b pb-1">Component catalogue</h2>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
          {catalog.components.map((c: any) => (
            <div key={c.name} className="border rounded-lg p-3 space-y-2">
              <div className="font-medium text-sm">{c.name}</div>
              <div className="text-xs text-gray-500">{c.description}</div>
              <div className="flex flex-wrap gap-1">
                {c.tokens.map((t: string) => (
                  <span key={t} className="text-[10px] font-mono bg-gray-100 border rounded px-1.5 py-0.5">{t}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
