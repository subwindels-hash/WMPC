'use client';
import { createContext, useContext } from 'react';
export const MarketplaceContext = createContext({ active: false, chrome: false });
export const useMarketplace = () => useContext(MarketplaceContext);
