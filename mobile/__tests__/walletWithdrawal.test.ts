import api from "../src/api/client";
import {
  addPayoutBankAccount,
  listPayoutBankAccounts,
  withdrawFromWallet,
} from "../src/services/account.service";

describe("mobile wallet payout & withdrawal contracts", () => {
  afterEach(() => jest.restoreAllMocks());

  it("lists verified bank beneficiaries from /gift-card-trading/payouts/bank-accounts", async () => {
    const get = jest.spyOn(api, "get").mockResolvedValue({
      data: {
        data: [
          {
            id: 7,
            bank_name: "GTBank",
            masked_account_number: "0123****89",
            account_name: "Test User",
            verification_status: "VERIFIED",
            is_default: true,
          },
        ],
      },
    } as never);

    const rows = await listPayoutBankAccounts();
    expect(get).toHaveBeenCalledWith(
      "/gift-card-trading/payouts/bank-accounts",
      undefined,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(7);
  });

  it("adds a verified bank beneficiary via /gift-card-trading/payouts/bank-accounts", async () => {
    const post = jest.spyOn(api, "post").mockResolvedValue({
      data: {
        data: {
          id: 9,
          bank_name: "GTBank",
          masked_account_number: "0123****89",
          account_name: "Test User",
          verification_status: "VERIFIED",
          is_default: true,
        },
      },
    } as never);

    const acct = await addPayoutBankAccount({
      gateway: "PAYSTACK",
      bankCode: "058",
      accountNumber: "0123456789",
      makeDefault: true,
    });
    expect(post).toHaveBeenCalledWith(
      "/gift-card-trading/payouts/bank-accounts",
      {
        gateway: "PAYSTACK",
        bankCode: "058",
        accountNumber: "0123456789",
        makeDefault: true,
      },
      undefined,
    );
    expect(acct.id).toBe(9);
  });

  it("posts withdrawals to /gift-card-trading/payouts/withdrawals with Idempotency-Key (never retired /wallet/withdraw)", async () => {
    const post = jest.spyOn(api, "post").mockResolvedValue({
      data: {
        data: {
          withdrawalId: "wd_1",
          reference: "ref_1",
          amountNgn: "5000",
          feeNgn: "50",
          totalDebitNgn: "5050",
          status: "PENDING",
          providerStatus: null,
        },
      },
    } as never);

    const res = await withdrawFromWallet({
      bankAccountId: 7,
      amountNgn: 5000,
      gateway: "PAYSTACK",
    });

    expect(post).toHaveBeenCalledTimes(1);
    const [url, body, config] = post.mock.calls[0];
    expect(url).toBe("/gift-card-trading/payouts/withdrawals");
    expect(body).toEqual({
      bankAccountId: 7,
      amountNgn: "5000",
      gateway: "PAYSTACK",
    });
    expect(
      (config as { headers?: Record<string, string> })?.headers?.[
        "Idempotency-Key"
      ],
    ).toMatch(/^wmpc-mobile-withdraw-/);
    expect(res.withdrawalId).toBe("wd_1");
  });
});
