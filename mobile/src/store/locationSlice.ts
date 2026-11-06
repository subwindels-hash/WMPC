import { createAsyncThunk, createSlice, PayloadAction } from "@reduxjs/toolkit";
import {
  DeliveryLocation,
  loadDeliveryLocation,
  saveDeliveryLocation,
} from "../api/storage";

interface LocationState {
  location: DeliveryLocation;
  hydrated: boolean;
}

// Device delivery location is unknown until detection or a shopper choice.
// Do not invent a Lagos/Nigeria address for global visitors.
const DEFAULT_LOCATION: DeliveryLocation = {
  country: "",
  city: "",
  label: "Global",
};

const initialState: LocationState = {
  location: DEFAULT_LOCATION,
  hydrated: false,
};

export const hydrateLocation = createAsyncThunk(
  "location/hydrate",
  async () => {
    return (await loadDeliveryLocation()) ?? DEFAULT_LOCATION;
  },
);

const locationSlice = createSlice({
  name: "location",
  initialState,
  reducers: {
    setLocation(state, action: PayloadAction<DeliveryLocation>) {
      state.location = {
        ...action.payload,
        label:
          action.payload.label ||
          [action.payload.city, action.payload.state, action.payload.country]
            .filter(Boolean)
            .join(", "),
      };
      void saveDeliveryLocation(state.location);
    },
  },
  extraReducers: (builder) => {
    builder.addCase(hydrateLocation.fulfilled, (state, action) => {
      state.location = action.payload;
      state.hydrated = true;
    });
  },
});

export const { setLocation } = locationSlice.actions;
export default locationSlice.reducer;
