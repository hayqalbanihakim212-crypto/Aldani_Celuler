export const STORE = {
  name: "ALDANI CELLULER",
  subtitle: "Medan Store",
  slogan: "Smartphone Murah, Belanja Lebih Mudah.",
  whatsapp: "6283836490900",
  whatsappDisplay: "083836490900",
  instagram: "aldanicellulermedan.id",
  email: "aldanicelluler12@gmail.com",
  issuePhone: "6287796095892",
  issuePhoneDisplay: "+62-877-9609-5892",
};

export const whatsappUrl = (message = "Halo ALDANI CELLULER, saya ingin bertanya tentang produk.") =>
  `https://wa.me/${STORE.whatsapp}?text=${encodeURIComponent(message)}`;

export const formatRupiah = (amount) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);

