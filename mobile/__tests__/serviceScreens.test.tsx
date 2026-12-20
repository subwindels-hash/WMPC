import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Provider } from "react-redux";
import { store } from "../src/store";
import { SERVICE_CATEGORIES } from "../src/constants/serviceCategories";


jest.mock("../src/services/serviceListing.service", () => {
  const actual = jest.requireActual("../src/services/serviceListing.service");
  const { SERVICE_CATEGORIES: categories } = jest.requireActual(
    "../src/constants/serviceCategories",
  );
  const mockListing = {
    id: 21,
    vendor_id: 13,
    category_id: 60,
    name: "AC installation & servicing (Abuja)",
    slug: "ac-installation-servicing-abuja",
    description: "Split and window unit installation.\n\nCategory: Repairs & maintenance",
    price: 25000,
    currency: "NGN",
    status: "ACTIVE",
    stock: 0,
    product_type: "SERVICE",
    tags: ["repairs", "ac"],
    average_rating: "4.9",
    rating_count: 63,
    vendor: { id: 13, vendor_profile: { business_name: "Home Comfort", is_verified: true } },
  };
  return {
    ...actual,
    listServiceCategoriesWithListings: jest.fn(async () =>
      categories.map((category: { slug: string }) => ({
        category,
        listings: category.slug === "repairs" ? [mockListing] : [],
      })),
    ),
    listServiceListings: jest.fn(async () => [mockListing]),
    createServiceListing: jest.fn(async () => mockListing),
  };
});

const Stack = createNativeStackNavigator();

function texts(tree: TestRenderer.ReactTestRenderer): string {
  return tree.root
    .findAll((node) => typeof node.type === "string" && String(node.type) === "Text")
    .map((node) => node.children.filter((child) => typeof child === "string").join(""))
    .join(" ");
}

async function renderScreen(
  Component: React.ComponentType<never>,
  params?: object,
): Promise<TestRenderer.ReactTestRenderer> {
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = TestRenderer.create(
      <Provider store={store}>
        <NavigationContainer>
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Screen" component={Component as never} initialParams={params as never} />
          </Stack.Navigator>
        </NavigationContainer>
      </Provider>,
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 40));
  });
  return tree;
}

describe("service category page", () => {
  it("shows the category that fits the service, its providers and the post control", async () => {
    const { ServiceCategoryScreen } = require("../src/screens/services/ServiceCategoryScreen");
    const tree = await renderScreen(ServiceCategoryScreen, { slug: "repairs" });

    const copy = texts(tree);
    expect(copy).toContain("Repairs & maintenance");
    expect(copy).toContain("AC installation & servicing (Abuja)");
    expect(copy).toContain("Home Comfort");

    const postButton = tree.root.find(
      (node) =>
        node.props?.accessibilityLabel === "Post your service in Repairs & maintenance",
    );
    expect(typeof postButton.props.onPress).toBe("function");
    act(() => tree.unmount());
  });

  it("indexes every service category when no category is chosen", async () => {
    const { ServiceCategoryScreen } = require("../src/screens/services/ServiceCategoryScreen");
    const tree = await renderScreen(ServiceCategoryScreen, undefined);

    const copy = texts(tree);
    expect(copy).toContain("Browse Other Services categories");
    for (const category of SERVICE_CATEGORIES.slice(0, 4)) {
      expect(copy).toContain(category.name);
    }
    act(() => tree.unmount());
  });

  it("uses detected-country discovery and offers explicit international browsing", async () => {
    const { ServiceCategoryScreen } = require("../src/screens/services/ServiceCategoryScreen");
    const service = require("../src/services/serviceListing.service");
    service.listServiceCategoriesWithListings.mockClear();
    const tree = await renderScreen(ServiceCategoryScreen, undefined);

    expect(service.listServiceCategoriesWithListings).toHaveBeenCalledWith({ country: expect.any(String) });
    expect(texts(tree)).toContain("Service market");

    const international = tree.root.find(
      (node) => node.props?.accessibilityLabel === "Browse international services",
    );
    await act(async () => {
      international.props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 40));
    });

    expect(service.listServiceCategoriesWithListings).toHaveBeenLastCalledWith({});
    expect(texts(tree)).toContain("International — all countries");
    act(() => tree.unmount());
  });
});

describe("post a service", () => {
  it("asks an anonymous visitor to sign in and explains the category rule", async () => {
    const { PostServiceScreen } = require("../src/screens/services/PostServiceScreen");
    const tree = await renderScreen(PostServiceScreen, { slug: "repairs" });

    const copy = texts(tree);
    expect(copy).toContain("Sign in to post");
    expect(copy).toContain("1. Category");
    // Category preselected from the route ("post in this category").
    expect(copy).toContain("Publish in Repairs & maintenance");
    act(() => tree.unmount());
  });

  it("blocks publishing until the category and service details are filled in", async () => {
    const { PostServiceScreen } = require("../src/screens/services/PostServiceScreen");
    const tree = await renderScreen(PostServiceScreen, undefined);

    const publish = tree.root.find(
      (node) => node.props?.accessibilityLabel === undefined && node.props?.onPress && node.props?.loading === false,
    );
    expect(publish).toBeTruthy();
    await act(async () => {
      const result = publish.props.onPress() as unknown;
      if (result && typeof (result as Promise<void>).then === "function") {
        await (result as Promise<void>);
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    const copy = texts(tree);
    expect(copy).toContain("Choose the category that fits your service");
    act(() => tree.unmount());
  });
});

describe("home page service links", () => {
  it("opens the service category for a trade instead of a shop search", () => {
    const { ProfessionalServicesCard } = require("../src/components/home/sections/engage");
    const onOpenCategory = jest.fn();
    const onSeeAll = jest.fn();
    const onRegister = jest.fn();

    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <Provider store={store}>
          <ProfessionalServicesCard
            onOpenCategory={onOpenCategory}
            onSeeAll={onSeeAll}
            onRegister={onRegister}
          />
        </Provider>,
      );
    });

    // The card starts collapsed; expand it like a visitor would.
    const header = tree.root.find(
      (node) => node.props?.accessibilityLabel === "Professional services",
    );
    act(() => header.props.onPress());

    const acRepair = tree.root.find(
      (node) =>
        node.props?.accessibilityLabel === "AC repair — open the service category",
    );
    act(() => acRepair.props.onPress());
    expect(onOpenCategory).toHaveBeenCalledWith("repairs");

    const cac = tree.root.find(
      (node) =>
        node.props?.accessibilityLabel ===
        "CAC company registration — open the service category",
    );
    act(() => cac.props.onPress());
    expect(onOpenCategory).toHaveBeenCalledWith("business-legal");

    expect(onSeeAll).not.toHaveBeenCalled();
    act(() => tree.unmount());
  });
});
