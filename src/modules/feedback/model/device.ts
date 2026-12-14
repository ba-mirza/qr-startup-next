// Случайный id устройства гостя: база хранит только его sha256 и по нему не даёт
// отправить отзыв на одной точке чаще раза в 6 часов. Вызывать только в браузере.
const DEVICE_KEY = "kasipqr:feedback-device";

export const getFeedbackDeviceId = () => {
  try {
    const saved = window.localStorage.getItem(DEVICE_KEY);
    if (saved && saved.length >= 16) return saved;
    const created = window.crypto.randomUUID();
    window.localStorage.setItem(DEVICE_KEY, created);
    return created;
  } catch {
    // Приватный режим без localStorage: id на одну отправку.
    return window.crypto.randomUUID();
  }
};
