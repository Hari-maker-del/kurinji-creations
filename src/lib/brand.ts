/** One place for the store's name and contact details. */
export const brand = {
  name: "Kurinji Creations",
  short: "Kurinji",
  tamil: "குறிஞ்சி",
  tagline: "Jewellery and accessories from independent Indian makers",
  whatsapp: (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "919345858353").replace(/\D/g, ""),
  instagram: "https://www.instagram.com/kurinji_creations_/",
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL || "https://kurinji-creations.vercel.app").replace(/\/$/, ""),
} as const;

export const whatsappLink = (text = "Hello Kurinji Creations, I have a question.", number: string = brand.whatsapp) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
