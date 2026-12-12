import site from '../data/site.json';
export const waLink = (msg = site.whatsappMessage) =>
  `https://wa.me/${site.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;
export const igLink = () => `https://instagram.com/${site.instagram}`;
