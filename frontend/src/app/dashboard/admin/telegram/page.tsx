'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';

interface TelegramFeatures {
  aiShopping: boolean;
  imageSearch: boolean;
  voiceShopping: boolean;
  miniApp: boolean;
  inlineSearch: boolean;
  checkout: boolean;
  notifications: boolean;
  promotions: boolean;
  vendorTools: boolean;
  aiCustomerCare: boolean;
}

interface TelegramConfig {
  botUsername?: string;
  botDisplayName?: string;
  environment?: string;
  webhookUrl?: string;
  miniAppUrl?: string;
  deepLinkBase?: string;
  enabled: boolean;
  features: TelegramFeatures;
  paymentProviders: string[];
  supportedCountries: string[];
  supportedCurrencies: string[];
  paymentLinkTtlSeconds: number;
  hasBotToken: boolean;
  hasWebhookSecret: boolean;
}

interface TelegramHealth {
  enabled: boolean;
  webhookUrl?: string;
  botUsername?: string;
  hasBotToken: boolean;
  hasWebhookSecret: boolean;
  eventsReceived: number;
  signatureValid: number;
  signatureInvalid: number;
  processed: number;
  failed: number;
  lastEventAt?: string;
}

interface TelegramAnalytics {
  periodDays: number;
  conversations: number;
  productSearches: number;
  imageSearches: number;
  voiceSearches: number;
  inlineSearches: number;
  productViews: number;
  addToCart: number;
  checkoutStarts: number;
  paymentAttempts: number;
  successfulPayments: number;
  orders: number;
  conversionRate: number;
  humanEscalations: number;
  support: number;
  accountLinked: number;
  miniAppOpens: number;
  revenue: number;
}

const FEATURE_LABELS: Array<{ key: keyof TelegramFeatures; label: string; hint: string }> = [
  { key: 'aiShopping', label: 'Telegram Shopping / AI', hint: 'Natural language product search' },
  { key: 'imageSearch', label: 'Image Search', hint: 'Photo → WMPC visual match' },
  { key: 'voiceShopping', label: 'Voice Search', hint: 'Voice note → STT → catalog' },
  { key: 'miniApp', label: 'Mini App', hint: 'HTML5 shopping inside Telegram' },
  { key: 'inlineSearch', label: 'Inline Search', hint: '@bot query in any chat' },
  { key: 'checkout', label: 'Checkout', hint: 'WMPC checkout + payment link' },
  { key: 'notifications', label: 'Notifications', hint: 'Order/shipping/support alerts' },
  { key: 'promotions', label: 'Promotions', hint: 'Campaign opt-in messages' },
  { key: 'aiCustomerCare', label: 'AI Customer Care', hint: '200-agent care workforce' },
  { key: 'vendorTools', label: 'Vendor Tools', hint: 'Vendor order/sales alerts' },
];

function TelegramControlCenter() {
  const [config, setConfig] = useState<TelegramConfig | null>(null);
  const [health, setHealth] = useState<TelegramHealth | null>(null);
  const [analytics, setAnalytics] = useState<TelegramAnalytics | null>(null);
  const [botToken, setBotToken] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [settingWebhook, setSettingWebhook] = useState(false);

  async function load() {
    const [c, h, a] = await Promise.all([
      api.get('/telegram/admin/config').catch(() => null),
      api.get('/telegram/admin/health').catch(() => null),
      api.get('/telegram/admin/analytics?days=30').catch(() => null),
    ]);
    if (c?.data?.data) setConfig(c.data.data);
    if (h?.data?.data) setHealth(h.data.data);
    if (a?.data?.data) setAnalytics(a.data.data);
  }

  useEffect(() => {
    load();
  }, []);

  async function save(partial?: Partial<TelegramConfig> & { botToken?: string; webhookSecret?: string }) {
    if (!config && !partial) return;
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        botUsername: partial?.botUsername ?? config?.botUsername,
        botDisplayName: partial?.botDisplayName ?? config?.botDisplayName,
        environment: partial?.environment ?? config?.environment,
        webhookUrl: partial?.webhookUrl ?? config?.webhookUrl,
        miniAppUrl: partial?.miniAppUrl ?? config?.miniAppUrl,
        deepLinkBase: partial?.deepLinkBase ?? config?.deepLinkBase,
        enabled: partial?.enabled ?? config?.enabled,
        features: partial?.features ?? config?.features,
        paymentLinkTtlSeconds: partial?.paymentLinkTtlSeconds ?? config?.paymentLinkTtlSeconds,
      };
      if (botToken.trim()) body.botToken = botToken.trim();
      if (webhookSecret.trim()) body.webhookSecret = webhookSecret.trim();
      if (partial?.botToken) body.botToken = partial.botToken;
      if (partial?.webhookSecret) body.webhookSecret = partial.webhookSecret;
      const res = await api.post('/telegram/admin/config', body);
      setConfig(res.data.data);
      setBotToken('');
      setWebhookSecret('');
      toast.success('Telegram config saved (secrets never returned)');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to save');
      // Feature toggles flip local state before saving; reload the server
      // copy so a rejected save cannot leave the UI showing the wrong state.
      void load();
    } finally {
      setSaving(false);
    }
  }

  async function toggleEnabled() {
    if (!config) return;
    await save({ enabled: !config.enabled });
  }

  async function toggleFeature(key: keyof TelegramFeatures) {
    if (!config) return;
    const features = { ...config.features, [key]: !config.features[key] };
    setConfig({ ...config, features });
    await save({ features });
  }

  async function testConnection() {
    setTesting(true);
    try {
      const res = await api.post('/telegram/admin/test-connection');
      const bot = res.data?.data?.bot;
      toast.success(bot?.username ? `Connected as @${bot.username}` : 'Connection OK');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Connection failed');
    } finally {
      setTesting(false);
    }
  }

  async function registerWebhook() {
    setSettingWebhook(true);
    try {
      await api.post('/telegram/admin/set-webhook', {});
      toast.success('Webhook registered with Telegram');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Webhook registration failed');
    } finally {
      setSettingWebhook(false);
    }
  }

  async function disconnect() {
    if (!confirm('Disable Telegram commerce channel?')) return;
    try {
      const res = await api.post('/telegram/admin/disconnect');
      setConfig(res.data.data);
      toast.success('Telegram channel disabled');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Disconnect failed');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Telegram Control Center</h1>
          <p className="mt-1 text-sm text-gray-500 max-w-2xl">
            Telegram is a <strong>channel</strong> into the existing WMPC marketplace — one catalog, one cart,
            one checkout, one payment engine, one wallet/ledger/settlement. Bot tokens are encrypted server-side
            and never returned to the browser.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button onClick={toggleEnabled} disabled={!config || saving}>
            {config?.enabled ? 'Disable Integration' : 'Enable Integration'}
          </Button>
          <Button onClick={testConnection} disabled={testing || !config?.hasBotToken}>
            {testing ? 'Testing…' : 'Test Connection'}
          </Button>
          <Button onClick={registerWebhook} disabled={settingWebhook || !config?.webhookUrl}>
            {settingWebhook ? 'Setting…' : 'Set Webhook'}
          </Button>
          <Button onClick={disconnect} className="!bg-red-600 hover:!bg-red-700">
            Disconnect
          </Button>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <Card className="p-4">
          <div className="text-xs text-gray-500 uppercase tracking-wide">Status</div>
          <div className={`mt-1 text-lg font-semibold ${config?.enabled ? 'text-green-700' : 'text-gray-500'}`}>
            {config?.enabled ? 'ENABLED' : 'DISABLED'}
          </div>
          <div className="text-xs text-gray-500 mt-1">
            @{config?.botUsername || 'not set'} · {config?.environment || 'sandbox'}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-gray-500 uppercase tracking-wide">Secrets</div>
          <div className="mt-1 text-sm">
            Bot token: {config?.hasBotToken ? '✅ configured' : '❌ missing'}
          </div>
          <div className="text-sm">
            Webhook secret: {config?.hasWebhookSecret ? '✅ configured' : '⚠️ optional'}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-gray-500 uppercase tracking-wide">Webhook health</div>
          <div className="mt-1 text-sm">Events: {health?.eventsReceived ?? 0}</div>
          <div className="text-sm">
            OK {health?.processed ?? 0} · Invalid sig {health?.signatureInvalid ?? 0} · Failed {health?.failed ?? 0}
          </div>
          <div className="text-xs text-gray-400 mt-1">Last: {health?.lastEventAt ? new Date(health.lastEventAt).toLocaleString() : '—'}</div>
        </Card>
      </div>

      <Card className="p-4 space-y-4">
        <h2 className="font-semibold">Bot configuration</h2>
        <div className="grid md:grid-cols-2 gap-3">
          <Input
            label="Bot username"
            placeholder="WMPCBot"
            value={config?.botUsername ?? ''}
            onChange={(e) => config && setConfig({ ...config, botUsername: e.target.value })}
          />
          <Input
            label="Display name"
            placeholder="WINDELS Marketplace Community"
            value={config?.botDisplayName ?? ''}
            onChange={(e) => config && setConfig({ ...config, botDisplayName: e.target.value })}
          />
          <Input
            label="Webhook URL"
            placeholder="https://api.example.com/api/v1/integrations/telegram/webhook"
            value={config?.webhookUrl ?? ''}
            onChange={(e) => config && setConfig({ ...config, webhookUrl: e.target.value })}
          />
          <Input
            label="Mini App URL"
            placeholder="https://app.example.com/telegram-mini-app"
            value={config?.miniAppUrl ?? ''}
            onChange={(e) => config && setConfig({ ...config, miniAppUrl: e.target.value })}
          />
          <Input
            label="Bot token (write-only)"
            type="password"
            placeholder={config?.hasBotToken ? '•••••••• (leave blank to keep)' : '123456:ABC-DEF…'}
            value={botToken}
            onChange={(e) => setBotToken(e.target.value)}
          />
          <Input
            label="Webhook secret token (write-only)"
            type="password"
            placeholder={config?.hasWebhookSecret ? '•••••••• (leave blank to keep)' : 'random-secret'}
            value={webhookSecret}
            onChange={(e) => setWebhookSecret(e.target.value)}
          />
        </div>
        <div className="flex gap-2">
          <Button onClick={() => save()} disabled={saving}>
            {saving ? 'Saving…' : 'Save configuration'}
          </Button>
        </div>
        <p className="text-xs text-gray-500">
          Webhook endpoint: <code className="bg-gray-100 px-1 rounded">POST /api/v1/integrations/telegram/webhook</code>
          {' '}· Header <code className="bg-gray-100 px-1 rounded">X-Telegram-Bot-Api-Secret-Token</code> verified
          server-side. Tokens never appear in logs or API responses.
        </p>
      </Card>

      <Card className="p-4 space-y-3">
        <h2 className="font-semibold">Feature toggles (independent)</h2>
        <p className="text-xs text-gray-500">
          Also registered in Platform Feature Control (
          <code>communication_hub.telegram.*</code>). Channel config toggles apply immediately to the bot.
        </p>
        <div className="grid md:grid-cols-2 gap-2">
          {FEATURE_LABELS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => toggleFeature(f.key)}
              className={`text-left p-3 rounded border transition ${
                config?.features?.[f.key] ? 'bg-green-50 border-green-200' : 'bg-gray-50 border-gray-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{f.label}</span>
                <span className="text-xs font-mono">{config?.features?.[f.key] ? 'ON' : 'OFF'}</span>
              </div>
              <div className="text-xs text-gray-500 mt-0.5">{f.hint}</div>
            </button>
          ))}
        </div>
      </Card>

      <Card className="p-4">
        <h2 className="font-semibold mb-3">Commerce analytics (channel = telegram)</h2>
        {analytics ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            <Metric label="Conversations" value={analytics.conversations} />
            <Metric label="Searches" value={analytics.productSearches} />
            <Metric label="Image searches" value={analytics.imageSearches} />
            <Metric label="Voice searches" value={analytics.voiceSearches} />
            <Metric label="Inline searches" value={analytics.inlineSearches} />
            <Metric label="Add to cart" value={analytics.addToCart} />
            <Metric label="Checkouts" value={analytics.checkoutStarts} />
            <Metric label="Orders" value={analytics.orders} />
            <Metric label="Payments OK" value={analytics.successfulPayments} />
            <Metric label="Conversion %" value={analytics.conversionRate} />
            <Metric label="Support" value={analytics.support} />
            <Metric label="Linked accounts" value={analytics.accountLinked} />
            <Metric label="Mini App opens" value={analytics.miniAppOpens} />
            <Metric label="Revenue (meta)" value={analytics.revenue} />
          </div>
        ) : (
          <div className="text-sm text-gray-500">No analytics yet — events flow through existing AnalyticsEvent.</div>
        )}
      </Card>

      <Card className="p-4 bg-blue-50 border-blue-100">
        <h3 className="font-semibold text-sm">Architecture reminder</h3>
        <p className="text-xs text-gray-600 mt-1">
          Telegram User → WMPC Telegram Bot → Integration Layer → WMPC API Gateway → Core Services
          (Product / Vendor / Cart / Payment / Order / Wallet). The bot never accesses the database directly.
          Payments use the existing Paystack/Flutterwave/Stripe/Bank Transfer providers. Vendor settlement
          and ledger are unchanged.
        </p>
      </Card>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded border bg-white p-2">
      <div className="text-[11px] text-gray-500 uppercase">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value ?? 0}</div>
    </div>
  );
}

export default function TelegramAdminPage() {
  return (
    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
      <DashboardLayout>
        <TelegramControlCenter />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
