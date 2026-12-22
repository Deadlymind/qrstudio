import {
  CalendarDays,
  Contact,
  Link2,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Phone,
  Type,
  Wifi,
  type LucideIcon,
} from "lucide-react";
import type { ContentType } from "./content";

/** Icons per content type. Kept out of client modules so server pages can use them. */
export const CONTENT_ICONS: Record<ContentType, LucideIcon> = {
  url: Link2,
  text: Type,
  wifi: Wifi,
  email: Mail,
  phone: Phone,
  sms: MessageSquareText,
  whatsapp: MessageCircle,
  vcard: Contact,
  geo: MapPin,
  event: CalendarDays,
};
