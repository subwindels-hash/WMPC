import api from "../src/api/client";
import {
  confirmServiceOrderPayment,
  gatewayCheckoutService,
  listMyServiceOrders,
  pollServiceOrder,
  resumeServiceOrderFulfilment,
} from "../src/services/nigerianServices.service";

/**
 * Contract tests for the service-marketplace checkout additions (B9):
 * my orders list, gateway-funded checkout, and the per-order
 * poll / payment-confirm / payment-resume lifecycle — the exact routes the
 * web /services page uses, so bot-era orders are manageable in-app too.
 */
describe("service marketplace checkout API contracts", () => {
  afterEach(() => jest.restoreAllMocks());

  it("lists my service orders from /ng/orders", async () => {
    const get = jest
      .spyOn(api, "get")
      .mockResolvedValue({ data: { data: [] } } as never);

    await listMyServiceOrders();
    expect(get).toHaveBeenCalledWith("/ng/orders", undefined);
  });

  it("checkouts through the gateway route with an idempotency key", async () => {
    const post = jest
      .spyOn(api, "post")
      .mockResolvedValue({ data: { data: { orderId: 9, status: "pending" } } } as never);

    await gatewayCheckoutService(
      {
        serviceType: "airtime",
        productCode: "MTN",
        destination: "08030000000",
      },
      "m-1-1700000000",
    );
    expect(post).toHaveBeenCalledWith(
      "/ng/services/gateway-checkout",
      {
        serviceType: "airtime",
        productCode: "MTN",
        destination: "08030000000",
        paymentMethod: "GATEWAY",
      },
      { headers: { "Idempotency-Key": "m-1-1700000000" } },
    );
  });

  it("drives the per-order poll / confirm / resume lifecycle", async () => {
    const post = jest
      .spyOn(api, "post")
      .mockResolvedValue({ data: { data: {} } } as never);

    await pollServiceOrder(9);
    expect(post).toHaveBeenCalledWith("/ng/orders/9/poll", undefined, undefined);

    await confirmServiceOrderPayment(9);
    expect(post).toHaveBeenCalledWith(
      "/ng/orders/9/payment/confirm",
      undefined,
      undefined,
    );

    await resumeServiceOrderFulfilment(9);
    expect(post).toHaveBeenCalledWith(
      "/ng/orders/9/payment/resume",
      undefined,
      undefined,
    );
  });
});
