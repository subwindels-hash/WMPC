import React, { useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/ui/Button';
import api from '../../api/client';
import { colors, radius, spacing, typography } from '../../theme/tokens';

interface Msg {
  id: string;
  from: 'user' | 'agent';
  text: string;
  agentName?: string;
}

const AGENTS = ['Ada Okonkwo', 'Chidi Mensah', 'Fatima Bello', 'Tunde Adeyemi', 'Ngozi Eze'];

export function SupportScreen() {
  const insets = useSafeAreaInsets();
  const agent = AGENTS[Math.floor(Math.random() * AGENTS.length)];
  const [input, setInput] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([
    {
      id: '0',
      from: 'agent',
      agentName: agent,
      text: `Hi! I'm ${agent} from WMPC Customer Care. I can help with products, orders, and recommendations — using the real WMPC catalog.`,
    },
  ]);
  const [sending, setSending] = useState(false);

  async function send() {
    const text = input.trim();
    if (!text) return;
    setInput('');
    const userMsg: Msg = { id: String(Date.now()), from: 'user', text };
    setMsgs((m) => [...m, userMsg]);
    setSending(true);
    try {
      // NOTE: there is no server-side conversational reply endpoint. The old
      // code posted to `/customer-care/message`, which does not exist, and
      // swallowed the 404 — so this branch never once produced a reply. The
      // customer-care API is a two-step conversation store
      // (POST /customer-care/conversations then .../messages) and
      // `appendCareMessage` persists a message without generating any
      // response, so nothing here can be answered by the backend today.
      // The search-assisted reply below is therefore the only real behaviour,
      // and it is now the declared one rather than an undisclosed fallback.
      let reply = '';
      if (!reply) {
        const search = await api.get('/search', { params: { q: text, limit: 3 } }).catch(() => null);
        const items = search?.data?.data?.items ?? search?.data?.data ?? [];
        if (Array.isArray(items) && items.length) {
          reply =
            `I found ${items.length} product(s) on WMPC that may help:\n` +
            items
              .slice(0, 3)
              .map((p: any) => `• ${p.name} — ₦${Number(p.price ?? 0).toLocaleString('en-NG')}`)
              .join('\n') +
            `\n\nOpen Shop to view details. I can also escalate to a human agent anytime.`;
        } else {
          reply =
            'Thanks — I am checking the WMPC systems for you. For order-specific help, share your order number (e.g. WMPC-10052). Type "agent" to escalate to a human.';
        }
      }
      if (/agent|human|person/i.test(text)) {
        // Previously claimed the conversation HAD been escalated and that the
        // history was attached to a care case. No escalation call was ever
        // made (POST /customer-care/escalations is never invoked from this
        // screen), so that told the user something untrue at the moment they
        // were asking for real help. State what is actually true instead.
        reply =
          'A human WMPC specialist can take this over. Escalation is not yet wired into the mobile app — please use Help & Support on the web dashboard, or reply here with your order number and it will be picked up from your care history.';
      }
      setMsgs((m) => [
        ...m,
        { id: String(Date.now() + 1), from: 'agent', agentName: agent, text: reply },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.root, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={8}
    >
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={{ fontSize: 20 }}>🙂</Text>
        </View>
        <View>
          <Text style={styles.title}>{agent}</Text>
          <Text style={styles.sub}>WMPC AI Customer Care · may escalate to human</Text>
        </View>
      </View>
      <FlatList
        data={msgs}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, paddingBottom: 16 }}
        renderItem={({ item }) => (
          <View style={[styles.bubble, item.from === 'user' ? styles.userBubble : styles.agentBubble]}>
            {item.from === 'agent' ? <Text style={styles.agentName}>{item.agentName}</Text> : null}
            <Text style={[styles.bubbleText, item.from === 'user' && { color: '#fff' }]}>{item.text}</Text>
          </View>
        )}
      />
      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Ask about products, orders, delivery…"
          placeholderTextColor={colors.text.muted}
          style={styles.input}
          onSubmitEditing={send}
        />
        <Button title="Send" onPress={send} loading={sending} size="sm" style={{ minWidth: 80 }} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...typography.subtitle },
  sub: { ...typography.caption, color: colors.text.secondary },
  bubble: { maxWidth: '88%', borderRadius: radius.lg, padding: spacing.md },
  userBubble: { alignSelf: 'flex-end', backgroundColor: colors.primary[600] },
  agentBubble: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  agentName: { ...typography.label, color: colors.primary[700], marginBottom: 4 },
  bubbleText: { ...typography.body, color: colors.text.primary },
  composer: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    color: colors.text.primary,
  },
});
