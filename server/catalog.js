export const REWARD = { xp: 50, coins: 30 };

export const COMPANION_ITEMS = [
  {
    id: 'onigiri',
    category: 'meal',
    name: 'Rice Ball',
    description: 'A warm, savory snack.',
    cost: 15,
    icon: 'rice',
  },
  {
    id: 'salmon',
    category: 'meal',
    name: 'Salmon Plate',
    description: 'Fresh fish, perfectly seared.',
    cost: 25,
    icon: 'fish',
  },
  {
    id: 'ramen',
    category: 'meal',
    name: 'Miso Ramen',
    description: 'A steaming bowl of comfort.',
    cost: 35,
    icon: 'ramen',
  },
  {
    id: 'bandana',
    category: 'outfit',
    name: 'Bandana',
    description: 'A crisp everyday neckerchief.',
    cost: 20,
    icon: 'bandana',
  },
  {
    id: 'hoodie',
    category: 'outfit',
    name: 'Hoodie',
    description: 'Soft, structured, always ready.',
    cost: 30,
    icon: 'hoodie',
  },
  {
    id: 'scarf',
    category: 'outfit',
    name: 'Knit Scarf',
    description: 'A slow-morning layer.',
    cost: 40,
    icon: 'scarf',
  },
  {
    id: 'fluffy',
    category: 'haircut',
    name: 'Fluffy Cut',
    description: 'A little extra volume.',
    cost: 20,
    icon: 'fluffy',
  },
  {
    id: 'topknot',
    category: 'haircut',
    name: 'Top Knot',
    description: 'Neat, tidy, a little formal.',
    cost: 30,
    icon: 'topknot',
  },
  {
    id: 'mohawk',
    category: 'haircut',
    name: 'Mohawk',
    description: 'For days with main-character energy.',
    cost: 40,
    icon: 'mohawk',
  },
];

export function findItem(id) {
  return COMPANION_ITEMS.find((item) => item.id === id) || null;
}
