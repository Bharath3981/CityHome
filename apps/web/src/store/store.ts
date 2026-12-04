import { configureStore } from "@reduxjs/toolkit";
import { useDispatch, useSelector } from "react-redux";
import { api } from "./api";
import { ui } from "./ui";

// A function, not one shared object: on the server every request must get its own store.
export const makeStore = () =>
  configureStore({
    reducer: { [api.reducerPath]: api.reducer, ui: ui.reducer },
    middleware: (defaults) => defaults().concat(api.middleware),
  });

export type AppStore = ReturnType<typeof makeStore>;
export const useAppDispatch = useDispatch.withTypes<AppStore["dispatch"]>();
export const useAppSelector = useSelector.withTypes<ReturnType<AppStore["getState"]>>();
