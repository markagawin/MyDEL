import React, { useMemo, useState } from 'react';
import { Modal, SectionList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Transaction } from '../types';
import { CategoryMeta, UNKNOWN_CATEGORY } from '../categories';
import { formatPeso } from '../currency';
import { formatFullDate, formatTimeOfDay } from '../cycleEngine';
import { computeCreditCardBalance, isCreditCardPayment, isCreditPurchase } from '../creditCard';
import { AppTheme, useTheme } from '../theme';
import CreditCardBreakdownModal from './CreditCardBreakdownModal';

interface Props {
  visible: boolean;
  transactions: Transaction[];
  categoryMap: Record<string, CategoryMeta>;
  onClose: () => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function monthKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}`;
}

export default function CreditCardSummaryModal({ visible, transactions, categoryMap, onClose }: Props) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [breakdownVisible, setBreakdownVisible] = useState(false);

  const creditCardTransactions = useMemo(
    () => transactions.filter((t) => isCreditPurchase(t) || isCreditCardPayment(t)),
    [transactions]
  );

  const balance = useMemo(() => computeCreditCardBalance(transactions), [transactions]);

  const sections = useMemo(() => {
    const groups = new Map<string, { title: string; sortKey: number; data: Transaction[] }>();
    for (const tx of creditCardTransactions) {
      const date = new Date(tx.timestamp);
      const key = monthKey(tx.timestamp);
      if (!groups.has(key)) {
        groups.set(key, {
          title: `${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`,
          sortKey: new Date(date.getFullYear(), date.getMonth(), 1).getTime(),
          data: [],
        });
      }
      groups.get(key)!.data.push(tx);
    }
    return Array.from(groups.values())
      .sort((a, b) => b.sortKey - a.sortKey)
      .map((g) => ({
        title: g.title,
        data: g.data.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
      }));
  }, [creditCardTransactions]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity accessibilityLabel="Close credit card summary" onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Credit Card</Text>
          <TouchableOpacity
            accessibilityLabel="Card spending breakdown"
            onPress={() => setBreakdownVisible(true)}
            style={styles.breakdownButton}
          >
            <Text style={styles.breakdownIcon}>📊</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.totalCard}>
          <Text style={styles.totalLabel}>Credit Card Owed</Text>
          <Text style={styles.totalValue}>{formatPeso(balance)}</Text>
        </View>

        {sections.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>No credit card purchases or payments logged yet.</Text>
          </View>
        ) : (
          <SectionList
            sections={sections}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
            renderSectionHeader={({ section }) => (
              <Text style={styles.sectionHeader}>{section.title}</Text>
            )}
            renderItem={({ item }) => {
              const isPayment = isCreditCardPayment(item);
              const meta = isPayment ? null : categoryMap[item.category] ?? UNKNOWN_CATEGORY;
              return (
                <View style={styles.row}>
                  <View style={styles.rowMiddle}>
                    <Text style={styles.rowLabel}>
                      {isPayment ? '💳 Payment' : `${meta!.icon} ${meta!.label}`}
                    </Text>
                    {item.note ? <Text style={styles.rowNote}>{item.note}</Text> : null}
                    <Text style={styles.rowTime}>
                      {formatFullDate(new Date(item.timestamp))} · {formatTimeOfDay(new Date(item.timestamp))}
                    </Text>
                  </View>
                  <Text style={[styles.rowAmount, isPayment && styles.rowAmountPayment]}>
                    {isPayment ? '− ' : '+ '}
                    {formatPeso(item.amount)}
                  </Text>
                </View>
              );
            }}
          />
        )}

        <CreditCardBreakdownModal
          visible={breakdownVisible}
          transactions={transactions}
          categoryMap={categoryMap}
          onClose={() => setBreakdownVisible(false)}
        />
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 4,
    },
    closeButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    breakdownButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: theme.card,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: theme.border,
    },
    breakdownIcon: { fontSize: 18 },
    closeButtonText: { fontSize: 16, color: theme.textMuted, fontWeight: '700' },
    headerTitle: { fontSize: 18, fontWeight: '800', color: theme.navy },
    totalCard: {
      backgroundColor: theme.navy,
      borderRadius: 16,
      padding: 18,
      marginHorizontal: 20,
      marginTop: 12,
      alignItems: 'center',
    },
    totalLabel: { color: '#9FB2D6', fontSize: 12, fontWeight: '700', marginBottom: 4 },
    totalValue: { color: '#FFFFFF', fontSize: 28, fontWeight: '800' },
    emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
    emptyText: { color: theme.textMuted, fontSize: 14, textAlign: 'center' },
    sectionHeader: {
      fontSize: 12,
      fontWeight: '700',
      color: theme.textMuted,
      marginTop: 14,
      marginBottom: 6,
      textTransform: 'uppercase',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.border,
      padding: 14,
      marginBottom: 8,
    },
    rowMiddle: { flex: 1 },
    rowLabel: { fontSize: 14, fontWeight: '700', color: theme.text },
    rowNote: { fontSize: 12.5, color: theme.textMuted, marginTop: 2 },
    rowTime: { fontSize: 11, color: theme.textMuted, marginTop: 2 },
    rowAmount: { fontSize: 15, fontWeight: '700', color: theme.text },
    rowAmountPayment: { color: theme.success },
  });
