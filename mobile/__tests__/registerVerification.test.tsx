import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { Text } from "react-native";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import authReducer from "../src/store/authSlice";
import { RegisterScreen } from "../src/screens/auth/RegisterScreen";
import { Input } from "../src/components/ui/Input";
import { Button } from "../src/components/ui/Button";
import * as authService from "../src/services/auth.service";

jest.mock("react-native/Libraries/Animated/NativeAnimatedHelper");

function allText(tree: TestRenderer.ReactTestRenderer): string {
  return tree.root
    .findAllByType(Text)
    .map((node) => {
      const children = node.props.children;
      if (typeof children === "string") return children;
      if (Array.isArray(children)) {
        return children
          .map((c) => (typeof c === "string" ? c : ""))
          .join("");
      }
      return "";
    })
    .join(" ");
}

describe("RegisterScreen email verification notice", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("shows the spam/junk/promotions verification prompt after registration and supports resend", async () => {
    jest.spyOn(authService, "register").mockResolvedValue({
      id: 12,
      email: "ada@example.com",
      firstName: "Ada",
      lastName: "Obi",
      phone: null,
      avatarUrl: null,
      roleName: "CUSTOMER",
      accountStatus: "ACTIVE",
      emailVerified: false,
      vendorProfile: null,
    });
    const resendSpy = jest
      .spyOn(authService, "resendVerificationEmail")
      .mockResolvedValue(
        "A new verification link has been sent. Please check your Spam, Junk, or Promotions folder.",
      );

    const store = configureStore({ reducer: { auth: authReducer } });
    const navigation = {
      canGoBack: jest.fn(() => true),
      goBack: jest.fn(),
      navigate: jest.fn(),
      reset: jest.fn(),
    } as never;
    const route = { key: "Register", name: "Register", params: {} } as never;

    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <Provider store={store}>
          <RegisterScreen navigation={navigation} route={route} />
        </Provider>,
      );
    });

    const fill = (label: string, value: string) => {
      const input = tree.root
        .findAllByType(Input)
        .find((node) => node.props.label === label);
      expect(input).toBeDefined();
      act(() => {
        input!.props.onChangeText(value);
      });
    };

    fill("First name", "Ada");
    fill("Last name", "Obi");
    fill("Email address", "ada@example.com");
    fill("Password", "Password123!");
    fill("Confirm password", "Password123!");

    const submitButton = tree.root
      .findAllByType(Button)
      .find((node) => node.props.title === "Create account");
    expect(submitButton).toBeDefined();

    await act(async () => {
      await submitButton!.props.onPress();
    });

    const rendered = allText(tree);
    expect(rendered).toContain("Please check your email to complete verification.");
    expect(rendered).toContain("ada@example.com");
    expect(rendered).toContain("Spam, Junk, or Promotions");
    expect(rendered).toContain("contact our support team");
    expect(rendered).toContain("Thank you for choosing Windels Marketplace Community!");
    expect((navigation as { reset: jest.Mock }).reset).not.toHaveBeenCalled();

    const resendButton = tree.root
      .findAllByType(Button)
      .find((node) => node.props.title === "Resend verification email");
    expect(resendButton).toBeDefined();

    await act(async () => {
      await resendButton!.props.onPress();
    });

    expect(resendSpy).toHaveBeenCalledTimes(1);
    expect(allText(tree)).toContain("A new verification link has been sent.");
  });
});
