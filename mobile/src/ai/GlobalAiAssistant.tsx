import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/client';
import { useAppSelector } from '../store';
import { colors, radius, shadows, spacing, typography } from '../theme/tokens';
import { formatMoney } from '../theme/format';
import { rootNavigationRef } from '../navigation/navigationRef';

type ProductMatch = { product_id: number; name: string; price?: string; currency?: string; image?: string | null };
type ServiceMatch = ProductMatch & { vendor_id?: number; vendor_name?: string; is_verified_vendor?: boolean; product_type?: string };
type VendorMatch = { vendor_id: number; name: string; store_url?: string; is_verified?: boolean; vendor_type?: string };
type PendingApproval = { sessionId: number; messageId: number };
type ChatMessage = { id: string; role: 'user' | 'assistant'; text: string; products?: ProductMatch[]; services?: ServiceMatch[]; vendors?: VendorMatch[]; pendingApproval?: PendingApproval };

const STORAGE_PREFIX = 'wmpc:ai:session:v1:';
const STARTERS = ['Find a professional service', 'Help me compare products', 'Track my order', 'How do I book a service?'];

export function shouldSuppressGlobalAiAssistant(routeName?: string): boolean {
  // Cart/checkout controls take precedence on focused transaction routes; the
  // assistant's own screens (stack route + bottom tab) already expose the full
  // conversation, so the floating launcher would only cover them.
  return routeName === 'Cart' || routeName === 'Checkout' || routeName === 'Assistant' || routeName === 'AssistantTab';
}

function pageContext() {
  const route = rootNavigationRef.getCurrentRoute();
  const id = Number((route?.params as { id?: number } | undefined)?.id);
  const entityType = route?.name === 'OrderDetail' ? 'order'
    : route?.name === 'VendorStore' ? 'vendor'
      : route?.name === 'Product' ? 'product' : undefined;
  return {
    ...(entityType ? { entityType, ...(Number.isSafeInteger(id) && id > 0 ? { entityId: id } : {}) } : {}),
    route: route?.name?.slice(0, 120) ?? 'mobile',
  };
}

function mapHistory(items: Record<string, unknown>[]): ChatMessage[] {
  return items.map((item, index): ChatMessage => ({
    id: String(item.id ?? `history-${index}`),
    role: item.sender === 'user' ? 'user' : 'assistant',
    text: String(item.message ?? ''),
  })).filter((item) => item.text.length > 0);
}

function extractAgentResults(agent: any) {
  const products = new Map<number, ProductMatch>();
  const services = new Map<number, ServiceMatch>();
  const vendors = new Map<number, VendorMatch>();
  const rows: { tool?: string; data?: unknown }[] = agent?.toolResults ?? agent?.aiMessage?.tools_used?.results ?? [];
  for (const result of rows) {
    if (!Array.isArray(result.data)) continue;
    for (const row of result.data as Record<string, any>[]) {
      const id = Number(row.id ?? row.product_id ?? row.vendor_id);
      if (!Number.isSafeInteger(id) || id <= 0) continue;
      if (result.tool === 'services.search') services.set(id, { product_id: id, name: String(row.name ?? 'Professional service'), price: row.price == null ? undefined : String(row.price), vendor_id: Number(row.vendor_id ?? row.vendor?.id ?? 0), vendor_name: String(row.vendor?.vendor_profile?.business_name ?? 'WMPC provider'), is_verified_vendor: Boolean(row.vendor?.vendor_profile?.is_verified), product_type: String(row.product_type ?? 'SERVICE') });
      else if (result.tool === 'catalog.search') products.set(id, { product_id: id, name: String(row.name ?? 'Product'), price: row.price == null ? undefined : String(row.price), currency: String(row.currency ?? 'NGN') });
      else if (result.tool === 'vendors.search') vendors.set(id, { vendor_id: id, name: String(row.name ?? 'WMPC vendor'), store_url: String(row.storeUrl ?? row.store_url ?? `/stores/${id}`), is_verified: Boolean(row.isVerified ?? row.is_verified), vendor_type: String(row.vendorType ?? row.vendor_type ?? 'GENERAL') });
    }
  }
  return { products: [...products.values()].slice(0, 5), services: [...services.values()].slice(0, 5), vendors: [...vendors.values()].slice(0, 5) };
}

export function GlobalAiAssistant() {
  const [currentRouteName, setCurrentRouteName] = useState<string | undefined>(() =>
    rootNavigationRef.isReady() ? rootNavigationRef.getCurrentRoute()?.name : undefined,
  );
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const userId = useAppSelector((state) => state.auth.user?.id);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([{ id: 'welcome', role: 'assistant', text: 'I can search WMPC products, professional services and providers, or help explain your authorized order information. Search and normal platform workflows remain available if AI is offline.' }]);
  const sessionId = useRef<number | null>(null);
  const historyLoaded = useRef(false);
  const scrollRef = useRef<ScrollView>(null);
  const storageKey = useMemo(() => `${STORAGE_PREFIX}${userId ?? 'guest'}`, [userId]);

  const restoreConversation = useCallback(async () => {
    if (historyLoaded.current || !isAuthenticated || !userId) return;
    historyLoaded.current = true;
    try {
      const stored = await AsyncStorage.getItem(storageKey);
      const result = await api.get('/ai-agent/sessions', { params: { limit: 10 } });
      const sessions = (result.data?.data ?? []) as { id: number; status?: string; updated_at?: string }[];
      const activeSessions = sessions.filter((item) => item.status === 'ACTIVE');
      const savedId = Number(stored);
      const session = activeSessions.find((item) => item.id === savedId) ?? activeSessions[0];
      if (!session) return;
      sessionId.current = session.id;
      await AsyncStorage.setItem(storageKey, String(session.id));
      const history = await api.get(`/ai-agent/sessions/${session.id}/messages`);
      const rows = (history.data?.data ?? []) as Record<string, unknown>[];
      const restored = mapHistory(rows);
      if (restored.length) setMessages([{ id: 'welcome', role: 'assistant', text: 'Your private WMPC assistant history has been restored from your account.' }, ...restored]);
    } catch { /* restore failure is non-blocking; a new private session can be opened */ }
  }, [isAuthenticated, storageKey, userId]);

  useEffect(() => {
    sessionId.current = null;
    historyLoaded.current = false;
    setMessages([{ id: 'welcome', role: 'assistant', text: 'I can search WMPC products, professional services and providers, or help explain your authorized order information. Search and normal platform workflows remain available if AI is offline.' }]);
    setOffline(false);
  }, [userId, isAuthenticated]);
  useEffect(() => { if (open) void restoreConversation(); }, [open, restoreConversation]);
  useEffect(() => {
    const updateRoute = () => {
      if (rootNavigationRef.isReady()) setCurrentRouteName(rootNavigationRef.getCurrentRoute()?.name);
    };
    updateRoute();
    return rootNavigationRef.addListener('state', updateRoute);
  }, []);

  async function ensureSession(): Promise<number | null> {
    if (sessionId.current) return sessionId.current;
    const route = pageContext();
    const contextType = route.entityType === 'order' ? 'order_support' : ['product', 'service', 'vendor'].includes(String(route.entityType)) ? 'product_discovery' : 'marketplace_assistant';
    const result = await api.post('/ai-agent/sessions', { contextType });
    const id = Number(result.data?.data?.id);
    if (!Number.isSafeInteger(id) || id <= 0) return null;
    sessionId.current = id;
    if (userId) await AsyncStorage.setItem(storageKey, String(id)).catch(() => undefined);
    return id;
  }

  async function send(textOverride?: string) {
    const text = (textOverride ?? draft).trim();
    if (!text || busy) return;
    setDraft('');
    setBusy(true);
    setMessages((prior) => [...prior, { id: `user-${Date.now()}`, role: 'user', text }]);
    const privateAccountQuery = /(?:\b(?:my|mine|our)\s+(?:order|account|wallet|payment|refund|delivery)\b|\btrack\s+(?:my\s+)?order\b|\border\s*(?:#|number|status|tracking)\b|\brefund\s+(?:status|request)\b)/i.test(text);
    if (privateAccountQuery && !isAuthenticated) {
      setMessages((prior) => [...prior, { id: `signin-${Date.now()}`, role: 'assistant', text: 'Please sign in to ask about a private order, payment, wallet, refund or account record. Public WMPC listings remain available.' }]);
      setBusy(false);
      return;
    }
    const searchPromise = privateAccountQuery ? Promise.resolve(null) : api.post('/recommendations/assistant', { query: text, limit: 8 }).then((response) => response.data?.data ?? response.data).catch(() => null);
    try {
      let agent: any = null;
      let activeSessionId: number | null = null;
      if (isAuthenticated) {
        try {
          activeSessionId = await ensureSession();
          if (activeSessionId) {
            const response = await api.post(`/ai-agent/sessions/${activeSessionId}/messages`, { message: text, context: pageContext() });
            agent = response.data?.data ?? response.data;
          }
        } catch { /* data search still works; private questions will not be answered from public data */ }
      } else {
        const response = await api.post('/ai-agent/public/messages', { message: text }).catch(() => null);
        agent = response?.data?.data ?? response?.data ?? null;
      }
      if (isAuthenticated && privateAccountQuery && !agent) {
        setMessages((prior) => [...prior, { id: `private-fallback-${Date.now()}`, role: 'assistant', text: 'I could not access your authenticated account session, so I have not looked up or answered private account data. Please retry after signing in.' }]);
        return;
      }
      const search = await searchPromise;
      const agentResults = extractAgentResults(agent);
      const products = Array.isArray(search?.matches) ? search.matches.slice(0, 5).map((row: any) => ({ product_id: Number(row.product_id), name: String(row.name), price: String(row.price ?? ''), currency: String(row.currency ?? 'NGN') })) : agentResults.products;
      const services = Array.isArray(search?.services) ? search.services.slice(0, 5).map((row: any) => ({ product_id: Number(row.product_id), name: String(row.name), price: String(row.price ?? ''), currency: String(row.currency ?? 'NGN'), vendor_id: Number(row.vendor_id), vendor_name: String(row.vendor_name ?? 'WMPC provider'), is_verified_vendor: Boolean(row.is_verified_vendor), product_type: String(row.product_type ?? 'SERVICE') })) : agentResults.services;
      const vendors = Array.isArray(search?.vendors) ? search.vendors.slice(0, 5).map((row: any) => ({ vendor_id: Number(row.vendor_id), name: String(row.name), store_url: String(row.store_url ?? `/stores/${row.vendor_id}`), is_verified: Boolean(row.is_verified), vendor_type: String(row.vendor_type ?? 'GENERAL') })) : agentResults.vendors;
      const runtimeOffline = agent?.runtime?.available === false || !agent;
      setOffline(runtimeOffline);
      const textReply = agent?.response ?? agent?.message ?? (products.length || services.length || vendors.length ? `I found ${products.length} products, ${services.length} services and ${vendors.length} vendors from published WMPC listings.` : 'I could not find published listings for that request. Try different wording or open normal search.');
      const aiMessageId = Number(agent?.aiMessage?.id);
      const pendingApproval = activeSessionId && aiMessageId && agent?.pendingApproval ? { sessionId: activeSessionId, messageId: aiMessageId } : undefined;
      setMessages((prior) => [...prior, { id: `assistant-${Date.now()}`, role: 'assistant', text: String(textReply), products, services, vendors, pendingApproval }]);
    } catch {
      setOffline(true);
      setMessages((prior) => [...prior, { id: `assistant-${Date.now()}`, role: 'assistant', text: 'AI assistance is temporarily unavailable. Use the main WMPC search and existing account workflows; no transaction was attempted.' }]);
    } finally { setBusy(false); }
  }

  async function confirmAction(approval: PendingApproval) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await api.post(`/ai-agent/sessions/${approval.sessionId}/messages/${approval.messageId}/approve`);
      const status = result.data?.data?.status ?? 'COMPLETED';
      setMessages((prior) => [...prior.map((item) => item.pendingApproval?.messageId === approval.messageId ? { ...item, pendingApproval: undefined } : item), { id: `approval-${Date.now()}`, role: 'assistant', text: status === 'COMPLETED' ? 'The confirmed action completed through the WMPC backend. Check the relevant dashboard for its authoritative record.' : 'The action did not complete. Check the returned status or contact support.' }]);
    } catch {
      setMessages((prior) => [...prior, { id: `approval-error-${Date.now()}`, role: 'assistant', text: 'The action was not approved. No client-side transaction was performed.' }]);
    } finally { setBusy(false); }
  }

  function openResult(kind: 'product' | 'service' | 'vendor' | 'order', id: number) {
    setOpen(false);
    if (kind === 'vendor') rootNavigationRef.navigate('VendorStore', { id, name: 'WMPC vendor' });
    else if (kind === 'order') rootNavigationRef.navigate('OrderDetail', { id });
    else rootNavigationRef.navigate('Product', { id });
  }

  // The assistant remains available everywhere else, but cart and checkout
  // controls take precedence on these focused transaction routes.
  if (shouldSuppressGlobalAiAssistant(currentRouteName)) return null;

  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Open WMPC AI assistant" style={styles.fab}><Ionicons name="sparkles" size={20} color="#ffffff"/><Text style={styles.fabText}>Ask WMPC</Text></Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalFrame}>
            <View style={styles.panel}>
              <View style={styles.header}><View style={styles.headerCopy}><Text style={styles.title}>WMPC AI Assistant</Text><Text style={styles.subtitle}>Grounded in published marketplace and authorized account data</Text></View><Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="Close AI assistant" hitSlop={10}><Ionicons name="close-circle-outline" size={27} color={colors.text.primary}/></Pressable></View>
              {offline ? <Text style={styles.offline}>Local AI is unavailable. Standard search and platform workflows remain active.</Text> : null}
              <ScrollView ref={scrollRef} onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })} contentContainerStyle={styles.messageList} keyboardShouldPersistTaps="handled">
                {messages.map((message) => <View key={message.id} style={[styles.message, message.role === 'user' ? styles.userMessage : styles.agentMessage]}><Text style={[styles.messageText, message.role === 'user' && styles.userMessageText]}>{message.text}</Text>
                  {message.pendingApproval ? <Pressable onPress={() => void confirmAction(message.pendingApproval!)} disabled={busy} style={styles.confirm}><Text style={styles.confirmText}>Confirm this proposed action</Text></Pressable> : null}
                  {message.vendors?.map((vendor) => <Pressable key={`vendor-${vendor.vendor_id}`} onPress={() => openResult('vendor', vendor.vendor_id)} style={styles.resultRow}><Ionicons name="storefront-outline" size={16} color={colors.primary[700]}/><Text numberOfLines={1} style={styles.resultName}>{vendor.name}{vendor.is_verified ? ' · Verified' : ''}</Text><Ionicons name="chevron-forward" size={15} color={colors.text.muted}/></Pressable>)}
                  {message.products?.map((product) => <Pressable key={`product-${product.product_id}`} onPress={() => openResult('product', product.product_id)} style={styles.resultRow}><Ionicons name="bag-handle-outline" size={16} color={colors.primary[700]}/><Text numberOfLines={1} style={styles.resultName}>{product.name}</Text><Text style={styles.resultPrice}>{product.price ? formatMoney(Number(product.price), 'NGN') : ''}</Text></Pressable>)}
                  {message.services?.map((service) => <Pressable key={`service-${service.product_id}`} onPress={() => openResult('service', service.product_id)} style={styles.resultRow}><Ionicons name="construct-outline" size={16} color={colors.primary[700]}/><View style={{ flex: 1 }}><Text numberOfLines={1} style={styles.resultName}>{service.name}</Text><Text numberOfLines={1} style={styles.resultSub}>{service.vendor_name}{service.is_verified_vendor ? ' · Verified' : ''}</Text></View><Text style={styles.resultPrice}>{service.price ? formatMoney(Number(service.price), service.currency ?? 'NGN') : ''}</Text></Pressable>)}
                </View>)}
                {messages.length === 1 ? <View style={styles.starters}>{STARTERS.map((item) => <Pressable key={item} onPress={() => void send(item)} style={styles.starter}><Text style={styles.starterText}>{item}</Text></Pressable>)}</View> : null}
                {busy ? <View style={styles.busy}><ActivityIndicator size="small" color={colors.primary[700]}/><Text style={styles.busyText}>Searching WMPC…</Text></View> : null}
              </ScrollView>
              <View style={styles.composer}><TextInput value={draft} onChangeText={setDraft} onSubmitEditing={() => void send()} returnKeyType="send" maxLength={1000} placeholder="Ask about products, services or your order…" accessibilityLabel="Message WMPC AI assistant" style={styles.input}/><Pressable onPress={() => void send()} disabled={busy || !draft.trim()} accessibilityRole="button" accessibilityLabel="Send message" style={[styles.send, (busy || !draft.trim()) && styles.sendDisabled]}><Ionicons name="arrow-up" size={20} color="#ffffff"/></Pressable></View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: { position: 'absolute', right: 16, bottom: 18, zIndex: 50, flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: radius.full, backgroundColor: colors.primary[700], paddingHorizontal: 15, paddingVertical: 12, ...shadows.card },
  fabText: { ...typography.caption, color: '#ffffff', fontWeight: '800' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.46)' },
  modalFrame: { maxHeight: '94%', width: '100%' },
  panel: { minHeight: '70%', maxHeight: '94%', overflow: 'hidden', borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: colors.background, paddingTop: spacing.md, paddingBottom: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  headerCopy: { flex: 1 },
  title: { ...typography.title, color: colors.text.primary },
  subtitle: { ...typography.caption, color: colors.text.muted, marginTop: 2 },
  offline: { ...typography.caption, color: colors.text.secondary, backgroundColor: '#fef3c7', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  messageList: { padding: spacing.lg, gap: spacing.md },
  message: { maxWidth: '94%', borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  userMessage: { alignSelf: 'flex-end', backgroundColor: colors.primary[700] },
  agentMessage: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  messageText: { ...typography.body, color: colors.text.primary, lineHeight: 21 },
  userMessageText: { color: '#ffffff' },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm },
  resultName: { ...typography.caption, color: colors.text.primary, fontWeight: '700', flex: 1 },
  resultSub: { ...typography.small, color: colors.text.muted },
  resultPrice: { ...typography.small, color: colors.text.primary, fontWeight: '800' },
  confirm: { alignSelf: 'flex-start', borderRadius: radius.md, backgroundColor: colors.primary[700], paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  confirmText: { ...typography.caption, color: '#ffffff', fontWeight: '800' },
  starters: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  starter: { borderRadius: radius.full, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  starterText: { ...typography.small, color: colors.text.secondary, fontWeight: '600' },
  busy: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  busyText: { ...typography.caption, color: colors.text.muted },
  composer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  input: { minHeight: 45, flex: 1, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: spacing.md, color: colors.text.primary, ...typography.body },
  send: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: colors.primary[700] },
  sendDisabled: { opacity: 0.45 },
});
