import { DEFAULT_DESIGN, type QRDesign } from "@/qr/design";

/** One see-through pixel. As a logo it leaves nothing but a hole in the code. */
const nothing = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
export const holed: QRDesign = { ...DEFAULT_DESIGN, errorCorrection: "H", logo: nothing, logoSize: 0.45, logoMargin: 0 };
