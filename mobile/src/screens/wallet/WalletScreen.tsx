import React, { useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppHeader,
  Screen,
  Panel,
  ListRow,
  Badge,
  SectionHeader,
  InlineSpinner,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Input, OptionChips } from "../../components/ui/Input";
import { BottomSheet } from "../../components/ui/Sheet";
import PreviousPayoutAccountVerification, {
  type MobilePreviousPayoutAccountGrant,
} from "../../components/payout/PreviousPayoutAccountVerification";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { usePagedList } from "../../hooks/usePagedList";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import {
  addPayoutBankAccount,
  getWallet,
  getWalletTransactions,
  initializeTopUp,
  listPayoutBankAccounts,
  verifyPayment,
  withdrawFromWallet,
  type PayoutBankAccount,
} from "../../services/account.service";
import { redeemGiftCardCodeToWallet } from "../../services/content.service";
import { useAppSelector } from "../../store";
import { formatMoney, formatDate, humanise } from "../../theme/format";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import { useAsync } from "../../hooks/useAsync";
import { matchesRealtimeTypes, useRealtimeRefresh } from "../../realtime/useRealtimeRefresh";
import type { RootStackParamList } from "../../navigation/types";
import type { WalletTransaction } from "../../types";

type Props = NativeStackScreenProps<RootStackParamList, "Wallet">;

const TOP_UP_PRESETS = [2000, 5000, 10000, 20000, 50000];
const GATEWAYS = [
  { value: "PAYSTACK", label: "Paystack" },
  { value: "FLUTTERWAVE", label: "Flutterwave" },
] as const;

function isPayoutEligible(account: PayoutBankAccount): boolean {
  return account.verification_status === "VERIFIED"
    && account.payout_status === "VERIFIED";
}

export function WalletScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const currency = useAppSelector((s) => s.prefs.currency);
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [giftCode, setGiftCode] = useState("");
  const [giftPin, setGiftPin] = useState("");
  const [amount, setAmount] = useState("5000");
  const [gateway, setGateway] = useState<"PAYSTACK" | "FLUTTERWAVE">(
    "PAYSTACK",
  );
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [selectedBankAccountId, setSelectedBankAccountId] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountFormOpen, setAccountFormOpen] = useState(false);
  const [previousAccountGrant, setPreviousAccountGrant] =
    useState<MobilePreviousPayoutAccountGrant | null>(null);
  const [previousVerificationRequired, setPreviousVerificationRequired] = useState<boolean | null>(null);
  const [previousAccountResetKey, setPreviousAccountResetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const wallet = useAsync(getWallet, [isAuthenticated], {
    skip: !isAuthenticated,
  });
  const payoutAccounts = useAsync(listPayoutBankAccounts, [isAuthenticated], {
    skip: !isAuthenticated,
  });
  const transactions = usePagedList<WalletTransaction>(
    async (page) => {
      const result = await getWalletTransactions(page, 20);
      return { items: result.items, pagination: result.pagination };
    },
    [isAuthenticated],
    { enabled: isAuthenticated },
  );
  useRealtimeRefresh(wallet.refresh, matchesRealtimeTypes("wallet.", "payment."));
  useRealtimeRefresh(transactions.refresh, matchesRealtimeTypes("wallet.", "payment."));

  if (!isAuthenticated) {
    return (
      <Screen edges={false}>
        <AppHeader title="Wallet" onBack={() => navigation.goBack()} />
        <EmptyState
          icon="wallet-outline"
          title="Sign in to open your wallet"
          message="WMPC wallet balances, ledgers and withdrawals are protected by your signed-in account."
          actionLabel="Sign in"
          onAction={() => navigation.navigate("Auth")}
        />
      </Screen>
    );
  }

  async function topUp() {
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 100) {
      setActionError("Enter an amount of at least ₦100");
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      const result = await initializeTopUp(value, gateway);
      if (result.authorizationUrl) {
        await WebBrowser.openBrowserAsync(result.authorizationUrl);
        setTopUpOpen(false);
        if (result.reference) {
          const verified = await verifyPayment(result.reference, gateway);
          const status = String((verified as any)?.status ?? "").toLowerCase();
          if (
            ["success", "successful", "completed", "paid", "verified"].includes(
              status,
            )
          ) {
            toast.success("Wallet topped up");
          } else {
            toast.info(
              "Complete the payment in the gateway tab, then refresh your wallet",
            );
          }
        }
      } else {
        toast.info("Top-up started — finish the payment in the gateway");
      }
      wallet.reload();
      transactions.reload();
    } catch (err) {
      setActionError(apiErrorMessage(err, "Could not start the top-up"));
    } finally {
      setBusy(false);
    }
  }

  function resetPreviousAccount() {
    setPreviousAccountGrant(null);
    setPreviousVerificationRequired(null);
    setPreviousAccountResetKey((key) => key + 1);
  }

  async function verifyBankBeneficiary() {
    if (!bankCode.trim() || accountNumber.trim().length < 10) {
      setActionError("Enter a bank code and 10-digit account number");
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      if (previousVerificationRequired === null) {
        setActionError("Previous payout account verification is still loading. Please try again.");
        return;
      }
      if (previousVerificationRequired === true && !previousAccountGrant) {
        setActionError("Verify your previous bank account before requesting a change");
        return;
      }
      const created = await addPayoutBankAccount({
        gateway,
        bankCode: bankCode.trim(),
        accountNumber: accountNumber.trim(),
        makeDefault: (payoutAccounts.data?.length ?? 0) === 0,
        ...(previousAccountGrant ? {
          previousAccountVerificationToken: previousAccountGrant.token,
          stepUpToken: previousAccountGrant.stepUpToken,
        } : {}),
      });
      setAccountNumber("");
      setBankCode("");
      resetPreviousAccount();
      setAccountFormOpen(false);
      toast.success(created.payout_status && created.payout_status !== "VERIFIED"
        ? "New bank account submitted for security review"
        : "Bank beneficiary verified");
      payoutAccounts.reload();
    } catch (err) {
      resetPreviousAccount();
      setActionError(
        apiErrorMessage(err, "Could not verify the bank beneficiary"),
      );
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    const value = Number(withdrawAmount);
    if (!Number.isFinite(value) || value <= 0) {
      setActionError("Enter the amount you want to withdraw");
      return;
    }
    const accounts = (payoutAccounts.data ?? []).filter(isPayoutEligible);
    const defaultAccount =
      accounts.find((a) => a.is_default) ?? accounts[0] ?? null;
    const selectedAccount = accounts.find(
      (account) => String(account.id) === selectedBankAccountId,
    );
    const bankAccountId = Number(selectedAccount?.id ?? defaultAccount?.id ?? 0);
    if (!Number.isInteger(bankAccountId) || bankAccountId <= 0) {
      setActionError("Verify and select a payout bank account first");
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      const created = await withdrawFromWallet({
        bankAccountId,
        amountNgn: value,
        gateway,
      });
      toast.success(
        created?.statusDetail?.message ??
          "Withdrawal request recorded — funds remain reserved until provider confirmation",
      );
      setWithdrawOpen(false);
      setWithdrawAmount("");
      setSelectedBankAccountId("");
      setAccountFormOpen(false);
      setAccountNumber("");
      setBankCode("");
      resetPreviousAccount();
      wallet.reload();
      transactions.reload();
    } catch (err) {
      setActionError(apiErrorMessage(err, "Could not request the withdrawal"));
    } finally {
      setBusy(false);
    }
  }

  async function redeemGiftCard() {
    const presented = giftCode.trim();
    if (!presented) {
      setActionError("Enter the WMPC Gift Card code");
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      const result = await redeemGiftCardCodeToWallet({
        code: presented,
        pin: giftPin.trim() || undefined,
      });
      const credited = Number(result.wallet_amount ?? result.amount ?? 0);
      toast.success(
        credited > 0
          ? `${formatMoney(credited, result.wallet_currency ?? currency)} added to your wallet`
          : "Gift card redeemed to your wallet",
      );
      setRedeemOpen(false);
      setGiftCode("");
      setGiftPin("");
      wallet.reload();
      transactions.reload();
    } catch (err) {
      setActionError(apiErrorMessage(err, "Could not redeem this gift card"));
    } finally {
      setBusy(false);
    }
  }

  const balance = Number(wallet.data?.balance ?? 0);
  const pending = Number(wallet.data?.pending_balance ?? 0);
  const frozen = Number(wallet.data?.frozen_balance ?? 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <AppHeader
        title="WMPC Wallet"
        subtitle="Balance, top-ups and ledger"
        onBack={() => navigation.goBack()}
      />

      {wallet.loading ? (
        <ListSkeleton rows={5} />
      ) : wallet.error ? (
        <ErrorState
          title="Wallet could not load"
          message={wallet.error}
          onRetry={wallet.reload}
        />
      ) : (
        <FlatList
          data={transactions.items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            padding: spacing.lg,
            paddingBottom: insets.bottom + 100,
            gap: spacing.lg,
          }}
          refreshing={wallet.refreshing || transactions.refreshing}
          onRefresh={() => {
            void wallet.refresh();
            void transactions.refresh();
          }}
          onEndReached={transactions.loadMore}
          onEndReachedThreshold={0.4}
          ListHeaderComponent={
            <View style={{ gap: spacing.lg }}>
              <View style={styles.balanceCard}>
                <View style={styles.balanceTop}>
                  <Text style={styles.balanceLabel}>Available balance</Text>
                  <Badge
                    label={wallet.data?.is_frozen ? "Frozen" : "Active"}
                    tone={wallet.data?.is_frozen ? "danger" : "success"}
                  />
                </View>
                <Text style={styles.balance}>
                  {formatMoney(balance, currency)}
                </Text>
                <View style={styles.balanceMeta}>
                  <Text style={styles.balanceMetaText}>
                    Pending {formatMoney(pending, currency)}
                  </Text>
                  <Text style={styles.balanceMetaText}>
                    Held {formatMoney(frozen, currency)}
                  </Text>
                </View>
                <View style={styles.balanceActions}>
                  <Button
                    title="Top up"
                    onPress={() => {
                      setActionError(null);
                      setTopUpOpen(true);
                    }}
                    icon="add"
                    style={{ flex: 1 }}
                  />
                  <Button
                    title="Withdraw"
                    variant="secondary"
                    onPress={() => {
                      setActionError(null);
                      setWithdrawOpen(true);
                    }}
                    icon="arrow-up-outline"
                    style={{ flex: 1 }}
                    disabled={Boolean(wallet.data?.is_frozen)}
                  />
                </View>
              </View>

              <Panel padded={false}>
                <ListRow
                  icon="gift-outline"
                  title="Redeem WMPC Gift Card"
                  subtitle="Enter a code to credit this wallet"
                  onPress={() => {
                    setActionError(null);
                    setRedeemOpen(true);
                  }}
                />
                <ListRow
                  icon="wallet-outline"
                  title="My gift cards"
                  subtitle="Balances and owned cards"
                  onPress={() => navigation.navigate("GiftCards")}
                />
                <ListRow
                  icon="card-outline"
                  title="Payments & refunds"
                  subtitle="Gateway transactions and refund requests"
                  onPress={() => navigation.navigate("Orders")}
                  last
                />
              </Panel>

              <SectionHeader
                title="Transaction history"
                subtitle="Every credit and debit is written to the wallet ledger"
              />
              {transactions.error ? (
                <Text style={styles.errorText}>{transactions.error}</Text>
              ) : null}
            </View>
          }
          renderItem={({ item }) => (
            <TransactionRow transaction={item} currency={currency} />
          )}
          ListEmptyComponent={
            transactions.loading ? (
              <ListSkeleton rows={4} />
            ) : (
              <EmptyState
                icon="receipt-outline"
                title="No wallet transactions yet"
                message="Top up your wallet or pay for an order to see ledger entries here."
                actionLabel="Top up wallet"
                onAction={() => setTopUpOpen(true)}
              />
            )
          }
          ListFooterComponent={
            transactions.loadingMore ? (
              <InlineSpinner label="Loading more" />
            ) : undefined
          }
        />
      )}

      <BottomSheet
        visible={topUpOpen}
        onClose={() => setTopUpOpen(false)}
        title="Top up your wallet"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: insets.bottom + spacing.lg,
          }}
        >
          <OptionChips
            label="Quick amounts"
            value={amount}
            onChange={setAmount}
            options={TOP_UP_PRESETS.map((preset) => ({
              value: String(preset),
              label: formatMoney(preset, "NGN"),
            }))}
          />
          <Input
            label="Amount (NGN)"
            value={amount}
            onChangeText={(value) => setAmount(value.replace(/[^0-9.]/g, ""))}
            keyboardType="decimal-pad"
            icon="cash-outline"
          />
          <OptionChips
            label="Payment gateway"
            value={gateway}
            onChange={(value) => setGateway(value)}
            options={GATEWAYS.map((item) => ({
              value: item.value,
              label: item.label,
            }))}
          />
          <Text style={styles.note}>
            The wallet is credited only after the gateway payment is verified by
            the WMPC backend. Display currency does not change the amount
            charged — WMPC wallets are NGN.
          </Text>
          {actionError ? (
            <Text style={styles.errorText}>{actionError}</Text>
          ) : null}
          <Button
            title="Continue to payment"
            onPress={topUp}
            loading={busy}
            fullWidth
          />
        </View>
      </BottomSheet>

      <BottomSheet
        visible={withdrawOpen}
        onClose={() => {
          setWithdrawOpen(false);
          setAccountFormOpen(false);
          setAccountNumber("");
          setBankCode("");
          resetPreviousAccount();
        }}
        title="Withdraw from wallet"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: insets.bottom + spacing.lg,
          }}
        >
          <Input
            label="Amount (NGN)"
            value={withdrawAmount}
            onChangeText={(value) =>
              setWithdrawAmount(value.replace(/[^0-9.]/g, ""))
            }
            keyboardType="decimal-pad"
            icon="cash-outline"
            hint={`Available: ${formatMoney(balance, currency)}`}
          />
          <OptionChips
            label="Payout gateway"
            value={gateway}
            onChange={(value) => setGateway(value)}
            options={GATEWAYS.map((item) => ({
              value: item.value,
              label: item.label,
            }))}
          />
          {payoutAccounts.data?.some(isPayoutEligible) ? (
            <>
              <OptionChips
                label="Verified bank beneficiary"
                value={
                  selectedBankAccountId ||
                  String(
                    (
                      payoutAccounts.data?.find((account) => account.is_default && isPayoutEligible(account)) ??
                      payoutAccounts.data?.find(isPayoutEligible)
                    )?.id ?? "",
                  )
                }
                onChange={setSelectedBankAccountId}
                  options={(payoutAccounts.data ?? []).filter(isPayoutEligible).map((acct) => ({
                  value: String(acct.id),
                  label: `${acct.bank_name} · ${acct.masked_account_number}`,
                }))}
              />
              <Button
                title="Add or change bank account"
                variant="secondary"
                onPress={() => {
                  setAccountFormOpen(true);
                  resetPreviousAccount();
                }}
                fullWidth
              />
            </>
          ) : null}
          {accountFormOpen || (payoutAccounts.data?.length ?? 0) === 0 ? (
            <View style={{ gap: spacing.sm }}>
              {accountFormOpen && (payoutAccounts.data?.length ?? 0) > 0 ? (
                <Button
                  title="Cancel bank account change"
                  variant="ghost"
                  onPress={() => {
                    setAccountFormOpen(false);
                    setAccountNumber("");
                    setBankCode("");
                    resetPreviousAccount();
                  }}
                  fullWidth
                />
              ) : null}
              <Text style={styles.note}>
                New destinations remain pending security review. Payouts use only
                beneficiaries approved for payout.
              </Text>
              <Input
                label="Bank code (e.g. 058)"
                value={bankCode}
                onChangeText={(value) =>
                  setBankCode(value.replace(/[^0-9A-Za-z]/g, ""))
                }
                placeholder="058"
                icon="business-outline"
              />
              <Input
                label="10-digit account number"
                value={accountNumber}
                onChangeText={(value) =>
                  setAccountNumber(value.replace(/[^0-9]/g, ""))
                }
                keyboardType="number-pad"
                placeholder="0123456789"
                icon="card-outline"
                secureTextEntry
                autoComplete="off"
                autoCapitalize="none"
              />
              <PreviousPayoutAccountVerification
                accountType="CUSTOMER"
                onVerified={setPreviousAccountGrant}
                onContextChange={setPreviousVerificationRequired}
                resetKey={previousAccountResetKey}
                disabled={busy}
              />
              <Button
                title="Submit bank account for verification"
                variant="secondary"
                onPress={() => void verifyBankBeneficiary()}
                loading={busy}
                disabled={previousVerificationRequired === null || (previousVerificationRequired === true && !previousAccountGrant)}
                fullWidth
              />
            </View>
          ) : null}
          {actionError ? (
            <Text style={styles.errorText}>{actionError}</Text>
          ) : null}
          <Button
            title="Request withdrawal"
            onPress={withdraw}
            loading={busy}
            fullWidth
          />
        </View>
      </BottomSheet>

      <BottomSheet
        visible={redeemOpen}
        onClose={() => setRedeemOpen(false)}
        title="Redeem WMPC Gift Card"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: insets.bottom + spacing.lg,
          }}
        >
          <Text style={styles.note}>
            The available balance is credited to this account wallet. A fully
            redeemed card cannot be used at checkout.
          </Text>
          <Input
            label="Gift card code"
            value={giftCode}
            onChangeText={(value) => setGiftCode(value.toUpperCase())}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="WMPC-XXXX-XXXX-XXXX"
            icon="gift-outline"
          />
          <Input
            label="PIN (if your card has one)"
            value={giftPin}
            onChangeText={(value) => setGiftPin(value.replace(/[^0-9]/g, ""))}
            keyboardType="number-pad"
            secureTextEntry
            icon="keypad-outline"
          />
          {actionError ? (
            <Text style={styles.errorText}>{actionError}</Text>
          ) : null}
          <Button
            title="Redeem to wallet"
            onPress={() => void redeemGiftCard()}
            loading={busy}
            fullWidth
          />
        </View>
      </BottomSheet>
    </View>
  );
}

function TransactionRow({
  transaction,
  currency,
}: {
  transaction: WalletTransaction;
  currency: string;
}) {
  const amount = Number(transaction.amount);
  const credit = amount >= 0;
  return (
    <View style={styles.txRow}>
      <View
        style={[
          styles.txIcon,
          { backgroundColor: credit ? colors.success[50] : colors.danger[50] },
        ]}
      >
        <Ionicons
          name={credit ? "arrow-down-outline" : "arrow-up-outline"}
          size={16}
          color={credit ? colors.success[700] : colors.danger[600]}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.txTitle} numberOfLines={1}>
          {transaction.description ?? humanise(transaction.type)}
        </Text>
        <Text style={styles.txMeta}>
          {formatDate(transaction.created_at)}
          {transaction.reference ? ` · ${transaction.reference}` : ""}
          {transaction.status ? ` · ${humanise(transaction.status)}` : ""}
        </Text>
      </View>
      <Text
        style={[
          styles.txAmount,
          { color: credit ? colors.success[700] : colors.danger[600] },
        ]}
      >
        {credit ? "+" : "−"} {formatMoney(Math.abs(amount), currency)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  balanceCard: {
    backgroundColor: colors.chrome[900],
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.xs,
    ...shadows.raised,
  },
  balanceTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  balanceLabel: {
    ...typography.small,
    color: colors.chrome.muted,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  balance: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "800",
    color: "#ffffff",
    letterSpacing: -0.8,
  },
  balanceMeta: { flexDirection: "row", gap: spacing.lg },
  balanceMetaText: { ...typography.small, color: colors.chrome.text },
  balanceActions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  txRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  txIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  txTitle: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.text.primary,
  },
  txMeta: { ...typography.small, color: colors.text.muted, marginTop: 1 },
  txAmount: { ...typography.caption, fontWeight: "800" },
  note: { ...typography.small, color: colors.text.faint, lineHeight: 16 },
  errorText: {
    ...typography.caption,
    color: colors.danger[700],
    backgroundColor: colors.danger[50],
    padding: spacing.sm,
    borderRadius: radius.sm,
  },
});
