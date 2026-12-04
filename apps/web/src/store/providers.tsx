"use client";

import { useState } from "react";
import { Provider } from "react-redux";
import { makeStore } from "./store";

export function Providers({ children }: Readonly<{ children: React.ReactNode }>) {
  const [store] = useState(makeStore); // made once for this visit
  return <Provider store={store}>{children}</Provider>;
}
