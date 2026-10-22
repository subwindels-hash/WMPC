import React from "react";
import { SignInScreen } from "./SignInScreen";

export function VendorLoginScreen() {
  return <SignInScreen variant="vendor" />;
}

export function DeliveryLoginScreen() {
  return <SignInScreen variant="delivery" />;
}

export function AdminLoginScreen() {
  return <SignInScreen variant="admin" />;
}
