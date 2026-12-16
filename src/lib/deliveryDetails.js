import { readJSON } from './format';

/** Address, slot and instructions typed at checkout, shared by the regular and wholesale checkouts. */
export const DETAILS_KEY = 'lpsg:checkout-details';
// pin: the map location ({ latitude, longitude }); sent with the order so the rider can navigate to it.
export const readDeliveryDetails = () => ({ pin: null, ...readJSON(DETAILS_KEY, { line1: '', line2: '', deliveryInstructions: '', deliverySlot: '' }) });
export const deliveryAddressText = (details) => [details.line1, details.line2].filter(Boolean).join(', ');
