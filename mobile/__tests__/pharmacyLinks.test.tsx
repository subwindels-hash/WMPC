import React from "react";
import TestRenderer, { act } from "react-test-renderer";

import { openPath } from "../src/navigation/linkRouter";
import { InfoScreen } from "../src/screens/content/InfoScreen";
import { MENU_GROUPS } from "../src/lib/menuGroups";

jest.mock("react-native/Libraries/Animated/NativeAnimatedHelper");

/**
 * The pharmacy vertical has no clinical screens in the app, and it must never
 * imitate one: every `/pharmacy*` link lands on the informational screen that
 * points at the web experience, where the prescription gate actually runs.
 */
const navigate = jest.fn();

beforeEach(() => navigate.mockClear());

describe("pharmacy deep links", () => {
  it.each([
    "/pharmacy",
    "/pharmacy/",
    "/pharmacy/providers",
    "/pharmacy/prescriptions",
    "/pharmacy/services",
    "/pharmacy/support",
  ])("routes %s to the pharmacy info page", (path) => {
    openPath({ navigate } as never, path);
    expect(navigate).toHaveBeenCalledWith("Info", { page: "pharmacy" });
  });

  it("keeps a neighbouring route intact", () => {
    openPath({ navigate } as never, "/animal-livestock");
    expect(navigate).toHaveBeenCalledWith("ProductList", {
      productType: "ANIMAL",
      title: "Animal & livestock",
    });
  });

  it("offers the pharmacy in the section menu", () => {
    const paths = MENU_GROUPS.flatMap((group) => group.links.map((l) => l.path));
    expect(paths).toContain("/pharmacy");
    expect(paths).toContain("/pharmacy/services");
  });
});

describe("pharmacy info page", () => {
  it("explains the prescription gate and regional limits", () => {
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <InfoScreen
          route={{ key: "k", name: "Info", params: { page: "pharmacy" } } as never}
          navigation={{ goBack: jest.fn(), navigate: jest.fn() } as never}
        />,
      );
    });
    const body = JSON.stringify(tree.toJSON());
    expect(body).toContain("Pharmacy & healthcare");
    expect(body).toContain("Prescriptions are never bypassed");
    expect(body).toContain("Not available everywhere");
    act(() => tree.unmount());
  });
});
