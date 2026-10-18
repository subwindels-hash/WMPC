export type VendorType = 'GENERAL' | 'FOOD' | 'DIGITAL' | 'SERVICE';

/**
 * The sign-up question always asks what the vendor sells or what they render.
 * Service providers (repairers, designers, legal and other professionals) are asked about services.
 */
export function vendorSellingPrompt(vendorType: VendorType) {
  if (vendorType === 'SERVICE') {
    return {
      label: 'What services do you render?',
      placeholder: 'e.g. AC repair, phone repair, web design',
    };
  }
  return {
    label: 'What are you selling?',
    placeholder: 'e.g. Ankara dresses, phone accessories',
  };
}

/** Returns true when the answer has real content, not only spaces. */
export function hasSellingAnswer(value: string) {
  return value.trim().length > 0;
}
