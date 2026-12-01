export const PROBE_RECEIPT_REGISTRY_ADDRESS = "0x32cd41A9F61615d60d8c71a9b6F1a27e5fA7c314";
export const PROBE_RECEIPT_REGISTRY_DEPLOY_TX = "0x4584f920450f813e3be8ef4261eced116008ec8fda9896953ccc6f4e1c25f25f";
export const PROBE_RECEIPT_REGISTRY_URL = `https://bscscan.com/address/${PROBE_RECEIPT_REGISTRY_ADDRESS}#code`;
export const PROBE_RECEIPT_REGISTRY_WRITE_URL = `https://bscscan.com/address/${PROBE_RECEIPT_REGISTRY_ADDRESS}#writeContract`;

export const PROBE_RECEIPT_PUBLISH_TXS: Record<string, string> = {
  reckon: "0xea20edb01da4fc00bac82e2a0b6fc58bc97fea0de425753d7af64ba350ccfe0c",
  mintbeacon: "0xc0097532179d5058581b40c401fb711da099b5eba243ab69db93d80a70ea663e",
  pokter: "0x6775c7f9c328cf43fc5344c10db440a73e46e6418b4bf36e95a1b0dde049d45f",
};

export function bscscanTxUrl(hash: string): string {
  return `https://bscscan.com/tx/${hash}`;
}
