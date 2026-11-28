export const SHOP_CONTACT = {
  name: "Vesa Barber Shop",
  city: "Struga",
  country: "North Macedonia",
  address: "Struga center, North Macedonia",
  postalCode: "6330",
  phoneDisplay: "+1 234 567 890",
  whatsappNumber: "1234567890",
  mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Struga center, North Macedonia")}`,
  whatsappUrl: `https://wa.me/1234567890?text=${encodeURIComponent("Përshëndetje Vesa! Do të doja të rezervoja një termin.")}`,
  hours: "Tue–Sun 09:00–19:00",
} as const;
