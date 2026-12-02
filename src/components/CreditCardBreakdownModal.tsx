import React, { useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Transaction } from '../types';
import { CategoryMeta, UNKNOWN_CATEGORY } from '../categories';
import { formatPeso } from '../currency';
import { formatShortDate, formatTimeOfDay } from '../cycleEngine';
import { isCreditCardPayment, isCreditPurchase } from '../creditCard';
import { AppTheme, useTheme } from '../theme';
import DonutChart from './DonutChart';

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

function monthStart(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function sameMonth(iso: string, month: Date): boolean {
  const d = new Date(iso);
  return d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth();
}

export default function CreditCardBreakdownModal({
  visible,
  transactions,
  categoryMap,
  onClose,
}: Props) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const currentMonth = monthStart(new Date());
  const [month, setMonth] = useState<Date>(() => monthStart(new Date()));
  const [allTime, setAllTime] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const earliestMonth = useMemo(() => {
    let earliest: Date | null = null;
    for (const t of transactions) {
      if (!isCreditPurchase(t) && !isCreditCardPayment(t)) continue;
      const m = monthStart(new Date(t.timestamp));
      if (!earliest || m < earliest) earliest = m;
    }
    return earliest;
  }, [transactions]);

  const { rows, total, paid } = useMemo(() => {
    const byCategory = new Map<string, Transaction[]>();
    let chargedTotal = 0;
    let paidTotal = 0;
    for (const t of transactions) {
      if (!allTime && !sameMonth(t.timestamp, month)) continue;
      if (isCreditCardPayment(t)) {
        paidTotal += t.amount;
      } else if (isCreditPurchase(t)) {
        chargedTotal += t.amount;
        if (!byCategory.has(t.category)) byCategory.set(t.category, []);
        byCategory.get(t.category)!.push(t);
      }
    }
    const list = Array.from(byCategory, ([key, entries]) => ({
      meta: categoryMap[key] ?? UNKNOWN_CATEGORY,
      amount: entries.reduce((s, e) => s + e.amount, 0),
      entries: entries.sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      ),
    })).sort((a, b) => b.amount - a.amount);
    return { rows: list, total: chargedTotal, paid: paidTotal };
  }, [transactions, categoryMap, allTime, month]);

  const selected = selectedKey ? rows.find((r) => r.meta.key === selectedKey) : undefined;

  const canGoPrev = !allTime && earliestMonth !== null && month > earliestMonth;
  const canGoNext = !allTime && month < currentMonth;
  const goPrev = () => {
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1));
    setSelectedKey(null);
  };
  const goNext = () => {
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1));
    setSelectedKey(null);
  };
  const toggleAllTime = () => {
    setAllTime((v) => !v);
    setMonth(monthStart(new Date()));
    setSelectedKey(null);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity
            accessibilityLabel="Close card spending breakdown"
            onPress={onClose}
            style={styles.closeButton}
          >
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Card Spending</Text>
          <View style={styles.closeButton} />
        </View>

        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
          <View style={styles.periodRow}>
            <View style={[styles.monthNav, allTime && styles.monthNavOff]}>
              <TouchableOpacity
                accessibilityLabel="Previous month"
                disabled={!canGoPrev}
                onPress={goPrev}
                style={styles.navButton}
              >
                <Text style={[styles.navArrow, !canGoPrev && styles.navArrowOff]}>‹</Text>
              </TouchableOpacity>
              <Text style={styles.monthLabel}>
                {allTime ? 'All time' : `${MONTH_NAMES[month.getMonth()]} ${month.getFullYear()}`}
              </Text>
              <TouchableOpacity
                accessibilityLabel="Next month"
                disabled={!canGoNext}
                onPress={goNext}
                style={styles.navButton}
              >
                <Text style={[styles.navArrow, !canGoNext && styles.navArrowOff]}>›</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              accessibilityLabel="Show all time"
              style={[styles.allTimeChip, allTime && styles.allTimeChipActive]}
              onPress={toggleAllTime}
            >
              <Text style={[styles.allTimeText, allTime && styles.allTimeTextActive]}>All time</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.totalCard}>
            <Text style={styles.totalLabel}>Charged to card</Text>
            <Text style={styles.totalValue}>{formatPeso(total)}</Text>
            <Text style={styles.totalSub}>Paid toward card: {formatPeso(paid)}</Text>
          </View>

          {rows.length === 0 ? (
            <Text style={styles.emptyText}>
              {allTime
                ? 'No credit card purchases logged yet.'
                : 'No credit card purchases in this month.'}
            </Text>
          ) : (
            <>
              <View style={styles.chartWrap}>
                <DonutChart
                  slices={rows.map((r) => ({
                    key: r.meta.key,
                    color: r.meta.color,
                    value: r.amount,
                  }))}
                  selectedKey={selectedKey}
                  onSelectKey={setSelectedKey}
                />
                <View style={styles.chartCenter} pointerEvents="none">
                  {selected ? (
                    <>
                      <Text style={styles.chartCenterIcon}>{selected.meta.icon}</Text>
                      <Text style={styles.chartCenterAmount}>{formatPeso(selected.amount)}</Text>
                      <Text style={styles.chartCenterSub}>
                        {Math.round((selected.amount / total) * 100)}% of card spend
                      </Text>
                    </>
                  ) : (
                    <>
                      <Text style={styles.chartCenterSub}>Card spend</Text>
                      <Text style={styles.chartCenterAmount}>{formatPeso(total)}</Text>
                    </>
                  )}
                </View>
              </View>

              {rows.map((row) => {
                const pct = total > 0 ? (row.amount / total) * 100 : 0;
                const isSelected = selectedKey === row.meta.key;
                return (
                  <TouchableOpacity
                    key={row.meta.key}
                    style={[styles.listRow, isSelected && styles.listRowSelected]}
                    onPress={() => setSelectedKey(isSelected ? null : row.meta.key)}
                  >
                    <View style={styles.listRowTop}>
                      <View style={styles.listRowLeft}>
                        <Text style={styles.listIcon}>{row.meta.icon}</Text>
                        <View>
                          <Text style={styles.listLabel}>{row.meta.label}</Text>
                          <Text style={styles.listCount}>
                            {row.entries.length} {row.entries.length === 1 ? 'purchase' : 'purchases'}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.listRowRight}>
                        <Text style={styles.listAmount}>{formatPeso(row.amount)}</Text>
                        <Text style={styles.listChevron}>{isSelected ? '▾' : '▸'}</Text>
                      </View>
                    </View>
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${pct}%`, backgroundColor: row.meta.color },
                        ]}
                      />
                    </View>
                    <Text style={styles.listPct}>{pct.toFixed(1)}%</Text>

                    {isSelected && (
                      <View style={styles.entryList}>
                        {row.entries.map((tx) => (
                          <View key={tx.id} style={styles.entryRow}>
                            <View style={styles.entryTimeCol}>
                              <Text style={styles.entryDate}>
                                {formatShortDate(new Date(tx.timestamp))}
                              </Text>
                              <Text style={styles.entryTime}>
                                {formatTimeOfDay(new Date(tx.timestamp))}
                              </Text>
                            </View>
                            <Text style={styles.entryNote} numberOfLines={1}>
                              {tx.note ?? '—'}
                            </Text>
                            <Text style={styles.entryAmount}>{formatPeso(tx.amount)}</Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </>
          )}
        </ScrollView>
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
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    closeButtonText: { fontSize: 16, color: theme.textMuted, fontWeight: '700' },
    headerTitle: { fontSize: 18, fontWeight: '800', color: theme.navy },
    periodRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
    },
    monthNav: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 20,
      paddingHorizontal: 4,
    },
    monthNavOff: { opacity: 0.6 },
    navButton: { paddingHorizontal: 12, paddingVertical: 6 },
    navArrow: { fontSize: 20, fontWeight: '700', color: theme.navy },
    navArrowOff: { color: theme.disabled },
    monthLabel: { fontSize: 13, fontWeight: '700', color: theme.text, minWidth: 110, textAlign: 'center' },
    allTimeChip: {
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 20,
      paddingHorizontal: 14,
      paddingVertical: 9,
    },
    allTimeChipActive: { backgroundColor: theme.navy, borderColor: theme.navy },
    allTimeText: { fontSize: 13, fontWeight: '600', color: theme.text },
    allTimeTextActive: { color: '#FFFFFF' },
    totalCard: {
      backgroundColor: theme.navy,
      borderRadius: 16,
      padding: 18,
      alignItems: 'center',
      marginBottom: 20,
    },
    totalLabel: { color: '#9FB2D6', fontSize: 12, fontWeight: '700', marginBottom: 4 },
    totalValue: { color: '#FFFFFF', fontSize: 28, fontWeight: '800' },
    totalSub: { color: '#9FB2D6', fontSize: 12, marginTop: 6 },
    emptyText: { color: theme.textMuted, fontSize: 14, textAlign: 'center', marginTop: 20 },
    chartWrap: { alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
    chartCenter: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
    chartCenterIcon: { fontSize: 20 },
    chartCenterAmount: { fontSize: 18, fontWeight: '800', color: theme.text, marginTop: 2 },
    chartCenterSub: { fontSize: 11, color: theme.textMuted, marginTop: 2 },
    listRow: {
      backgroundColor: theme.card,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.border,
      padding: 14,
      marginBottom: 10,
    },
    listRowSelected: { borderColor: theme.navy },
    listRowTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    listRowLeft: { flexDirection: 'row', alignItems: 'center' },
    listRowRight: { alignItems: 'flex-end' },
    listIcon: { fontSize: 18, marginRight: 8 },
    listLabel: { fontSize: 14.5, fontWeight: '700', color: theme.text },
    listCount: { fontSize: 11, color: theme.textMuted, marginTop: 1 },
    listAmount: { fontSize: 14.5, fontWeight: '700', color: theme.text },
    listChevron: { fontSize: 11, color: theme.textMuted, marginTop: 1 },
    progressTrack: {
      height: 6,
      borderRadius: 3,
      backgroundColor: theme.background,
      overflow: 'hidden',
    },
    progressFill: { height: '100%', borderRadius: 3 },
    listPct: { fontSize: 11, color: theme.textMuted, marginTop: 4, textAlign: 'right' },
    entryList: {
      marginTop: 12,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: theme.border,
      gap: 6,
    },
    entryRow: { flexDirection: 'row', alignItems: 'center' },
    entryTimeCol: { width: 60, marginRight: 4 },
    entryDate: { fontSize: 10.5, fontWeight: '600', color: theme.textMuted },
    entryTime: { fontSize: 10.5, color: theme.textMuted, marginTop: 1 },
    entryNote: { fontSize: 12.5, color: theme.text, flex: 1, marginRight: 8 },
    entryAmount: { fontSize: 12.5, fontWeight: '700', color: theme.text },
  });
