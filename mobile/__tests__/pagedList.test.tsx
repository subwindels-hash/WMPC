import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { usePagedList, PagedResult } from "../src/hooks/usePagedList";

type Item = { id: number };

function makePage(page: number, size = 2): PagedResult<Item> {
  const start = (page - 1) * size;
  return {
    items: Array.from({ length: size }, (_, i) => ({ id: start + i + 1 })),
    pagination: { page, limit: size, total: 6, totalPages: 3 },
  };
}

type ListApi = ReturnType<typeof usePagedList<Item>>;

function Harness({
  fetcher,
  register,
}: {
  fetcher: (page: number) => Promise<PagedResult<Item>>;
  register: (api: ListApi) => void;
}) {
  const list = usePagedList<Item>(fetcher);
  register(list);
  return null;
}

async function mount(fetcher: (page: number) => Promise<PagedResult<Item>>) {
  // Holder (not a returned snapshot) so assertions always read the latest
  // hook return value after re-renders.
  const holder: { api: ListApi } = { api: null as unknown as ListApi };
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      <Harness fetcher={fetcher} register={(value) => (holder.api = value)} />,
    );
  });
  return { holder, renderer };
}

describe("usePagedList infinite scroll guards", () => {
  it("collapses same-frame duplicate loadMore calls into one page request", async () => {
    const fetcher = jest.fn(async (page: number) => makePage(page));
    const { holder } = await mount(fetcher);

    expect(fetcher).toHaveBeenCalledTimes(1); // initial page-1 load
    expect(holder.api.items).toHaveLength(2);

    // FlatList onEndReached can fire twice before React re-renders with
    // loadingMore=true; the synchronous latch must swallow the second call.
    await act(async () => {
      const first = holder.api.loadMore();
      const second = holder.api.loadMore();
      await first;
      await second;
    });

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher).toHaveBeenLastCalledWith(2);
    expect(holder.api.items).toHaveLength(4);
  });

  it("discards a load-more that resolves after a refresh (no stale rows, no stuck spinner)", async () => {
    let resolvePageTwo!: (value: PagedResult<Item>) => void;
    const deferredPageTwo = new Promise<PagedResult<Item>>((resolve) => {
      resolvePageTwo = resolve;
    });
    const fetcher = jest.fn((page: number) =>
      page === 2 ? deferredPageTwo : Promise.resolve(makePage(page)),
    );
    const { holder } = await mount(fetcher);

    let loadMorePromise!: Promise<void>;
    await act(async () => {
      loadMorePromise = holder.api.loadMore();
      await Promise.resolve();
    });
    expect(holder.api.loadingMore).toBe(true);

    // Shopper pulls to refresh while page two is still on the wire.
    await act(async () => {
      await holder.api.refresh();
    });

    await act(async () => {
      resolvePageTwo(makePage(2));
      await loadMorePromise;
    });

    // The stale page-two rows are dropped; the list keeps the refreshed
    // first page and pagination is usable again.
    expect(holder.api.items.map((item) => item.id)).toEqual([1, 2]);
    expect(holder.api.loadingMore).toBe(false);
    expect(holder.api.loadMoreError).toBeNull();

    await act(async () => {
      void holder.api.loadMore();
      await Promise.resolve();
    });
    expect(fetcher).toHaveBeenLastCalledWith(2);
    expect(holder.api.items).toHaveLength(4);
  });
});
