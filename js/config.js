// The founders' Google Apps Script web app (Google Sheets + Drive backend).
// The URL alone gives no access: each device is connected once with the founders'
// private link, which carries the key. The key is never stored in this repository.
export const API_URL = 'https://script.google.com/macros/s/AKfycbz09E-HvLjjtOiXlYOdyDNrVaYtbDPhdFrFGgkVJZath1-DoLiK-tkyMD6oklOnq-e2qA/exec';

// How often an open app refreshes from the Sheet (ms) so every device shows the same data.
export const REFRESH_MS = 30000;
