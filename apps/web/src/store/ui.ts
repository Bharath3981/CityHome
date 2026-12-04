// A slice is for state that exists only in the browser: the "added to your cart" notice, and the ZIP code the visitor typed.
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export const ui = createSlice({
  name: "ui",
  initialState: { notice: null as string | null, postalCode: "" },
  reducers: {
    postalCodeChosen: (state, action: PayloadAction<string>) => {
      state.postalCode = action.payload;
    },
    noticeShown: (state, action: PayloadAction<string>) => {
      state.notice = action.payload; // looks like a mutation; Immer makes a new object
    },
    noticeClosed: (state) => {
      state.notice = null;
    },
  },
});

export const { noticeShown, noticeClosed, postalCodeChosen } = ui.actions;
