// Station names as they are written on the ground. Maharashtra: Marathi and Hindi share a script, and most of these names are spelled the same in both.
export const NAMES = {
  bkc: { en: 'Mumbai', sub: 'Bandra Kurla Complex', hi: 'मुंबई', local: null, slug: 'mumbai', long: { hi: 'बांद्रा कुर्ला कॉम्प्लेक्स', mr: 'वांद्रे कुर्ला संकुल' } },
  thane: { en: 'Thane', hi: 'ठाणे', slug: 'thane' }, virar: { en: 'Virar', hi: 'विरार', slug: 'virar' }, boisar: { en: 'Boisar', hi: 'बोईसर', slug: 'boisar' },
  vapi: { en: 'Vapi', hi: 'वापी', gu: 'વાપી', slug: 'vapi' }, bilimora: { en: 'Bilimora', hi: 'बिलीमोरा', gu: 'બીલીમોરા', slug: 'bilimora' }, surat: { en: 'Surat', hi: 'सूरत', gu: 'સુરત', slug: 'surat' },
  bharuch: { en: 'Bharuch', hi: 'भरूच', gu: 'ભરૂચ', slug: 'bharuch' }, vadodara: { en: 'Vadodara', hi: 'वडोदरा', gu: 'વડોદરા', slug: 'vadodara' }, anand: { en: 'Anand', sub: 'Anand and Nadiad', hi: 'आणंद', gu: 'આણંદ', slug: 'anand' },
  ahmedabad: { en: 'Ahmedabad', hi: 'अहमदाबाद', gu: 'અમદાવાદ', slug: 'ahmedabad' }, sabarmati: { en: 'Sabarmati', hi: 'साबरमती', gu: 'સાબરમતી', slug: 'sabarmati' },
};
// Cities for orientation from high up: [name, lat, lon, rank]. Rank 1 shows from the farthest.
export const CITIES = [['Delhi', 28.61, 77.21, 1], ['Karachi', 24.86, 67.01, 1], ['Hyderabad', 17.39, 78.49, 1], ['Nagpur', 21.15, 79.09, 2], ['Jaipur', 26.91, 75.79, 2], ['Pune', 18.52, 73.86, 2], ['Indore', 22.72, 75.86, 2], ['Rajkot', 22.3, 70.8, 2], ['Udaipur', 24.58, 73.71, 3], ['Nashik', 20.0, 73.79, 3], ['Bhavnagar', 21.76, 72.15, 3], ['Gandhinagar', 23.22, 72.65, 4], ['Silvassa', 20.27, 73.0, 4], ['Navsari', 20.95, 72.93, 4], ['Valsad', 20.61, 72.93, 4], ['Ankleshwar', 21.63, 73.0, 4], ['Nadiad', 22.69, 72.86, 4], ['Navi Mumbai', 19.03, 73.03, 4]];
export const SEAS = [['Arabian Sea', 19.4, 69.4, 3e5, 4e6], ['Gulf of Khambhat', 21.35, 72.3, 9e4, 9e5]];
