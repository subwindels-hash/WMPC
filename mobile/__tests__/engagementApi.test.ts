import api from "../src/api/client";
import {
  createRfq,
  followVendor,
  listMyRfqs,
  unfollowVendor,
} from "../src/services/engagement.service";
import {
  listServiceCatalog,
  purchaseService,
  quoteService,
} from "../src/services/nigerianServices.service";

/**
 * Contract tests: these pin the exact backend routes and payloads the home
 * page's engagement + services sections depend on. A route rename on either
 * side fails here instead of silently breaking the storefront.
 */
describe("home engagement API contracts", () => {
  afterEach(() => jest.restoreAllMocks());

  it("posts a follow / unfollow to the show-love vendor route", async () => {
    const post = jest
      .spyOn(api, "post")
      .mockResolvedValue({ data: { data: {} } } as never);
    const del = jest
      .spyOn(api, "delete")
      .mockResolvedValue({ data: { data: {} } } as never);

    await followVendor(12);
    expect(post).toHaveBeenCalledWith(
      "/show-love/vendors/12/follow",
      undefined,
      undefined,
    );

    await unfollowVendor(12);
    expect(del).toHaveBeenCalledWith("/show-love/vendors/12/follow");
  });

  it("posts RFQ payloads to /marketplace/rfq and reads /marketplace/rfq/mine", async () => {
    const post = jest
      .spyOn(api, "post")
      .mockResolvedValue({ data: { data: { rfqId: 44 } } } as never);
    const payload = {
      productName: "100 school uniforms",
      description: "Navy blue",
      quantity: "100 units",
      targetPrice: "₦150,000 total",
      location: "Abuja",
      specs: "Cotton",
      deadline: "2026-11-30",
    };
    await expect(createRfq(payload)).resolves.toMatchObject({ rfqId: 44 });
    expect(post).toHaveBeenCalledWith("/marketplace/rfq", payload, undefined);

    const get = jest
      .spyOn(api, "get")
      .mockResolvedValue({ data: { data: [{ rfqId: 1 }] } } as never);
    await expect(listMyRfqs()).resolves.toHaveLength(1);
    expect(get).toHaveBeenCalledWith("/marketplace/rfq/mine", undefined);
  });
});

describe("Nigeria services API contracts", () => {
  afterEach(() => jest.restoreAllMocks());

  it("reads the public catalog and drops disabled entries", async () => {
    jest.spyOn(api, "get").mockResolvedValue({
      data: {
        data: [
          { id: 1, service_type: "AIRTIME", label: "Airtime", is_enabled: true },
          { id: 2, service_type: "GAS", label: "Gas", is_enabled: false },
        ],
      },
    } as never);
    const catalog = await listServiceCatalog();
    expect(catalog.map((entry) => entry.id)).toEqual([1]);
  });

  it("requests a quote from the public quoting endpoint", async () => {
    const post = jest.spyOn(api, "post").mockResolvedValue({
      data: {
        data: {
          catalogId: 3,
          provider: "SANDBOX",
          label: "Airtime",
          quote: {
            serviceType: "AIRTIME",
            productCode: "MTN",
            faceValue: 1000,
            markupPercent: 2,
            markupAmount: 20,
            chargeAmount: 1020,
            currency: "NGN",
          },
        },
      },
    } as never);

    const result = await quoteService({
      catalogId: 3,
      serviceType: "AIRTIME",
      productCode: "MTN",
      destination: "08030000000",
      amount: 1000,
    });
    expect(result.quote.chargeAmount).toBe(1020);
    expect(post).toHaveBeenCalledWith(
      "/ng/services/quote",
      {
        catalogId: 3,
        serviceType: "AIRTIME",
        productCode: "MTN",
        destination: "08030000000",
        amount: 1000,
      },
      undefined,
    );
  });

  it("purchases with WALLET and an Idempotency-Key header", async () => {
    const post = jest
      .spyOn(api, "post")
      .mockResolvedValue({ data: { data: { orderId: 91 } } } as never);

    await purchaseService(
      {
        catalogId: 3,
        serviceType: "AIRTIME",
        productCode: "MTN",
        destination: "08030000000",
        amount: 1000,
      },
      "key-123",
    );

    expect(post).toHaveBeenCalledWith(
      "/ng/services/purchase",
      {
        catalogId: 3,
        serviceType: "AIRTIME",
        productCode: "MTN",
        destination: "08030000000",
        amount: 1000,
        paymentMethod: "WALLET",
      },
      { headers: { "Idempotency-Key": "key-123" } },
    );
  });
});
