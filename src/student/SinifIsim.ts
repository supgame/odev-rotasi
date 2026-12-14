export const initials = (name: string) =>
  name.trim().split(/\s+/, 2).map(word => Array.from(word)[0]).join('').toLocaleUpperCase('tr-TR')

export const byName = (a: { display_name: string }, b: { display_name: string }) =>
  a.display_name.localeCompare(b.display_name, 'tr-TR')

/** En uzun kelimenin harf sayısı: yazı, kelime bölünmeden sığacak kadar küçülsün. */
export const longestWord = (name: string) =>
  Math.max(1, ...name.trim().split(/\s+/).map(word => Array.from(word).length))

export const CARD_COLORS = [
  '#f5d790', '#a9dcd6', '#f1bfa6', '#dbd0f0', '#c9ddaa', '#f0c5d3',
  '#c4d8f4', '#dfce9d', '#f4aa95', '#b7d8ed', '#f7d6b0', '#cee7cd',
  '#f0bad5', '#bedee9', '#ead6aa', '#ccc8f2',
]
