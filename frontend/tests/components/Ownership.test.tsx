import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import Ownership from "@/components/licensing/Ownership";

afterEach(cleanup);
const entry = {
  epoch: 1,
  cause: "ISSUE",
  holderType: "USER",
  unitOrdinal: 2,
  effectiveFrom: "2026-01-01T00:00:00Z",
  recordedAt: "2026-01-01T00:01:00Z",
} as const;
it("labels both roles without exposing account IDs in the owner panel", () => {
  const mine = {
    ...entry,
    isHolder: true,
    isPurchaser: true,
    holderId: 93421,
    payerId: 93421,
  };
  render(<Ownership mine={mine} />);
  expect(screen.getAllByText("You")).toHaveLength(2);
  expect(screen.getByText("Original issue · Unit 2")).toBeVisible();
  expect(screen.queryByText(/93421/)).toBeNull();
});
it("distinguishes original payer and holder from access status in staff history", () => {
  render(<Ownership staff={{ ...entry, holderId: 90, payerId: 90 }} />);
  expect(screen.getAllByText("Account #90")).toHaveLength(2);
  expect(screen.getByText(/Ownership epoch 1/)).toBeVisible();
  expect(screen.getByText(/Check the usage/)).toBeVisible();
});
it("shows the organization as holder without confusing it with the individual payer", () => {
  render(
    <Ownership
      mine={{
        ...entry,
        holderType: "ORGANIZATION",
        teamSeats: 12,
        isPurchaser: true,
        isHolder: false,
      }}
    />,
  );
  expect(screen.getByText("Your organization")).toBeVisible();
  expect(screen.getByText("You")).toBeVisible();
  expect(screen.getByText("12")).toBeVisible();
});
