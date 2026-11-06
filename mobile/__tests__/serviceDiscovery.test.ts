import { getData } from "../src/api/client";
import { listAllServiceListings } from "../src/services/serviceListing.service";

jest.mock("../src/api/client", () => {
  const actual = jest.requireActual("../src/api/client");
  return { ...actual, getData: jest.fn() };
});

const mockedGetData = getData as jest.MockedFunction<typeof getData>;

describe("Other Services country discovery API", () => {
  beforeEach(() => {
    mockedGetData.mockReset();
    mockedGetData.mockResolvedValue({
      items: [{ id: 1, name: "Remote consulting", product_type: "SERVICE" }],
    } as never);
  });

  it("passes a normalized ISO2 country for local discovery", async () => {
    await listAllServiceListings({ country: "gb" });
    expect(mockedGetData).toHaveBeenCalledWith("/search", {
      params: { productType: "SERVICE", limit: 100, page: 1, country: "GB" },
    });
  });

  it("omits country for explicit international browsing", async () => {
    await listAllServiceListings();
    expect(mockedGetData).toHaveBeenCalledWith("/search", {
      params: { productType: "SERVICE", limit: 100, page: 1 },
    });
  });
});
