// Rakam grubu satır sonunda iki farklı sayı gibi görünmesin.
export const readable = (s: string) => s.replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0')
