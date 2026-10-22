import React from "react";
import { SignInScreen } from "./SignInScreen";

/** Customer sign-in. Staff portals have their own screens and deep links. */
export function LoginScreen() {
  return <SignInScreen variant="customer" />;
}
