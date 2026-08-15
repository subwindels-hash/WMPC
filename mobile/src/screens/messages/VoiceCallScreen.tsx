import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, Linking, TouchableOpacity } from 'react-native';
import api from '../../api/client';
import { colors } from '../../theme/tokens';

// ============================================================
// WMPC Voice — call history (mobile)
//
// Live WebRTC dialing runs in the browser dialer (WebView-safe,
// no native media module needed). The mobile surface shows the
// authoritative call records from the platform voice_calls model
// and deep-links to the web dialer for placing/receiving calls.
// ============================================================

interface CallLog {
  id: number;
  caller_id: number;
  callee_id: number;
  status: string;
  started_at: string;
  ended_at: string | null;
}

const WEB_DIALER_URL = 'https://app.windels.com/services/voice';

export function VoiceCallScreen() {
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const res = await api.get<{ data?: { data?: CallLog[] } }>('/voice/calls');
      setCalls(res.data?.data?.data ?? []);
    } catch {
      setCalls([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>WMPC Voice</Text>
      <Text style={styles.subtitle}>Browser-based WebRTC calls between WMPC accounts — this screen shows your authoritative call history.</Text>

      <TouchableOpacity
        style={styles.dialerButton}
        onPress={() => Linking.openURL(WEB_DIALER_URL).catch(() => undefined)}
      >
        <Text style={styles.dialerText}>Open the web dialer</Text>
      </TouchableOpacity>

      {loading ? (
        <Text style={styles.empty}>Loading call history…</Text>
      ) : calls.length === 0 ? (
        <Text style={styles.empty}>No calls yet.</Text>
      ) : (
        <FlatList
          data={calls}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Text style={styles.rowTitle}>
                {item.caller_id} → {item.callee_id}
              </Text>
              <Text style={styles.rowMeta}>{new Date(item.started_at).toLocaleString()} · {item.status}</Text>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: 16 },
  title: { fontSize: 22, fontWeight: '700', color: colors.text.primary },
  subtitle: { fontSize: 13, color: colors.text.muted, marginTop: 4, marginBottom: 12 },
  dialerButton: { backgroundColor: colors.primary[600], borderRadius: 8, padding: 12, alignItems: 'center', marginBottom: 12 },
  dialerText: { color: '#fff', fontWeight: '600' },
  row: { borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 10 },
  rowTitle: { fontSize: 14, fontWeight: '600', color: colors.text.primary },
  rowMeta: { fontSize: 12, color: colors.text.muted, marginTop: 2 },
  empty: { marginTop: 20, color: colors.text.muted, textAlign: 'center' },
});
