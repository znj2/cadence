/*
 * Nutrition estimator.
 *
 * When a Baseten Model API key is configured, meal text is sent to an
 * OpenAI-compatible chat model. Without a key (or when the call fails), a
 * built-in food-table estimator parses the text locally so logging still works.
 */

const BASETEN_URL = 'https://inference.baseten.co/v1/chat/completions';
const DEFAULT_MODEL = 'zai-org/GLM-5.3';
const MAX_ITEMS = 30;

const SYSTEM_PROMPT = `You are a nutrition estimator for a food diary. Estimate the user's meal as ONE whole dish at the standard, typical portion a person eats for that meal. Do NOT split a dish into hyper-small raw ingredients. For example, "Chicken katsu curry with rice" is one plate with a breaded chicken cutlet, curry sauce and a normal portion of rice (about 780 kcal). "3 scrambled eggs on 2 slices sourdough" is one plate with 3 eggs, butter and 2 slices of bread (about 450 kcal). Include the cooking oil, butter, sauce and usual sides that belong to the dish. Reply with strict JSON only, no prose, in this exact shape:
{"name":"Chicken katsu curry with rice","portion":"1 plate","calories":780,"protein":38,"carbs":82,"fats":32}
Use plain dish names, numbers only for macros, and typical home or restaurant portion sizes. If the user clearly lists separate dishes, reply with {"items":[{"name":"...","portion":"...","calories":0,"protein":0,"carbs":0,"fats":0}]} with one entry per dish, still at a typical portion size.`;

// Per default serving. servingGrams / servingMl help convert gram or ml amounts.
const FOODS = [
  { name: 'Scrambled eggs', aliases: ['scrambled eggs', 'scrambled egg', 'eggs', 'egg', 'omelette', 'omelet', 'boiled egg', 'fried egg', 'boiled eggs', 'fried eggs'], kcal: 72, protein: 6.3, carbs: 0.4, fats: 5, servingGrams: 50 },
  { name: 'Egg whites', aliases: ['egg whites', 'egg white'], kcal: 17, protein: 3.6, carbs: 0.2, fats: 0, servingGrams: 33 },
  { name: 'Toast', aliases: ['toast', 'bread', 'slice of bread', 'whole wheat bread', 'sourdough', 'brown bread', 'white bread'], kcal: 80, protein: 3, carbs: 15, fats: 1, servingGrams: 30 },
  { name: 'French toast', aliases: ['french toast'], kcal: 220, protein: 8, carbs: 25, fats: 10 },
  { name: 'Banana', aliases: ['bananas', 'banana'], kcal: 105, protein: 1.3, carbs: 27, fats: 0.4, servingGrams: 118 },
  { name: 'Apple', aliases: ['apples', 'apple'], kcal: 95, protein: 0.5, carbs: 25, fats: 0.3, servingGrams: 182 },
  { name: 'Orange', aliases: ['oranges', 'orange'], kcal: 62, protein: 1.2, carbs: 15, fats: 0.2, servingGrams: 140 },
  { name: 'Mango', aliases: ['mango', 'mangoes'], kcal: 99, protein: 1.4, carbs: 25, fats: 0.6, servingGrams: 165 },
  { name: 'Strawberries', aliases: ['strawberries', 'strawberry'], kcal: 50, protein: 1, carbs: 12, fats: 0.5, servingGrams: 150 },
  { name: 'Blueberries', aliases: ['blueberries', 'blueberry'], kcal: 84, protein: 1.1, carbs: 21, fats: 0.5, servingGrams: 150 },
  { name: 'Grapes', aliases: ['grapes', 'grape'], kcal: 104, protein: 1.1, carbs: 27, fats: 0.2, servingGrams: 150 },
  { name: 'Oats', aliases: ['oats', 'oatmeal', 'porridge'], kcal: 150, protein: 5, carbs: 27, fats: 3, servingGrams: 40 },
  { name: 'Milk', aliases: ['milk', 'whole milk', 'dairy milk', 'skim milk', 'toned milk'], kcal: 149, protein: 8, carbs: 12, fats: 8, servingMl: 240 },
  { name: 'Almond milk', aliases: ['almond milk', 'soy milk', 'oat milk'], kcal: 30, protein: 1, carbs: 1, fats: 2.5, servingMl: 240 },
  { name: 'Greek yogurt', aliases: ['greek yogurt', 'greek yoghurt', 'yogurt', 'yoghurt', 'curd'], kcal: 130, protein: 22, carbs: 9, fats: 0.7, servingGrams: 245 },
  { name: 'Protein shake', aliases: ['protein shake', 'protein shakes', 'whey protein', 'whey', 'protein powder', 'protein scoop'], kcal: 120, protein: 24, carbs: 3, fats: 1.5, servingGrams: 32 },
  { name: 'Protein bar', aliases: ['protein bar', 'protein bars'], kcal: 200, protein: 20, carbs: 20, fats: 7, servingGrams: 60 },
  { name: 'Chicken breast', aliases: ['chicken breast', 'chicken breasts', 'grilled chicken', 'roast chicken', 'chicken'], kcal: 165, protein: 31, carbs: 0, fats: 3.6, servingGrams: 100 },
  { name: 'Chicken thigh', aliases: ['chicken thigh', 'chicken thighs'], kcal: 209, protein: 26, carbs: 0, fats: 11, servingGrams: 100 },
  { name: 'Beef', aliases: ['beef', 'steak', 'ground beef', 'minced beef', 'mince'], kcal: 250, protein: 26, carbs: 0, fats: 15, servingGrams: 100 },
  { name: 'Pork', aliases: ['pork', 'pork chop'], kcal: 242, protein: 27, carbs: 0, fats: 14, servingGrams: 100 },
  { name: 'Salmon', aliases: ['salmon', 'grilled salmon', 'baked salmon'], kcal: 208, protein: 20, carbs: 0, fats: 13, servingGrams: 100 },
  { name: 'Tuna', aliases: ['tuna', 'canned tuna', 'tuna can'], kcal: 116, protein: 26, carbs: 0, fats: 1, servingGrams: 100 },
  { name: 'White fish', aliases: ['white fish', 'cod', 'tilapia', 'fish fillet', 'fish'], kcal: 90, protein: 20, carbs: 0, fats: 1, servingGrams: 100 },
  { name: 'Shrimp', aliases: ['shrimp', 'prawns', 'prawn'], kcal: 99, protein: 24, carbs: 0, fats: 0.3, servingGrams: 100 },
  { name: 'Rice', aliases: ['white rice', 'steamed rice', 'cooked rice', 'rice'], kcal: 205, protein: 4.3, carbs: 45, fats: 0.4, servingGrams: 158 },
  { name: 'Brown rice', aliases: ['brown rice'], kcal: 218, protein: 4.5, carbs: 46, fats: 1.6, servingGrams: 195 },
  { name: 'Fried rice', aliases: ['fried rice'], kcal: 238, protein: 6, carbs: 34, fats: 9, servingGrams: 200 },
  { name: 'Biryani', aliases: ['biryani', 'biriyani', 'pulao'], kcal: 300, protein: 12, carbs: 40, fats: 10, servingGrams: 250 },
  { name: 'Pasta', aliases: ['pasta', 'spaghetti', 'penne', 'macaroni'], kcal: 220, protein: 8, carbs: 43, fats: 1.3, servingGrams: 140 },
  { name: 'Noodles', aliases: ['noodles', 'egg noodles'], kcal: 220, protein: 7, carbs: 40, fats: 2, servingGrams: 160 },
  { name: 'Roti', aliases: ['roti', 'chapati', 'chapatti', 'flatbread', 'tortilla'], kcal: 120, protein: 3, carbs: 22, fats: 2.5, servingGrams: 45 },
  { name: 'Naan', aliases: ['naan', 'kulcha'], kcal: 260, protein: 8, carbs: 45, fats: 5, servingGrams: 90 },
  { name: 'Dosa', aliases: ['dosa', 'masala dosa'], kcal: 130, protein: 3.5, carbs: 20, fats: 3.5, servingGrams: 100 },
  { name: 'Idli', aliases: ['idli', 'idlis'], kcal: 60, protein: 2, carbs: 12, fats: 0.4, servingGrams: 40 },
  { name: 'Samosa', aliases: ['samosa', 'samosas'], kcal: 260, protein: 5, carbs: 30, fats: 13, servingGrams: 80 },
  { name: 'Dal', aliases: ['dal', 'daal', 'lentils', 'lentil'], kcal: 230, protein: 18, carbs: 40, fats: 0.8, servingGrams: 200 },
  { name: 'Beans', aliases: ['black beans', 'kidney beans', 'rajma', 'chickpeas', 'chana', 'beans'], kcal: 230, protein: 15, carbs: 41, fats: 1, servingGrams: 170 },
  { name: 'Hummus', aliases: ['hummus'], kcal: 190, protein: 5, carbs: 16, fats: 12, servingGrams: 60 },
  { name: 'Paneer', aliases: ['paneer', 'cottage cheese'], kcal: 265, protein: 18, carbs: 3, fats: 20, servingGrams: 100 },
  { name: 'Tofu', aliases: ['tofu'], kcal: 144, protein: 16, carbs: 3, fats: 9, servingGrams: 100 },
  { name: 'Potato', aliases: ['boiled potato', 'baked potato', 'potatoes', 'potato', 'aloo'], kcal: 160, protein: 4, carbs: 37, fats: 0.2, servingGrams: 170 },
  { name: 'Sweet potato', aliases: ['sweet potato', 'sweet potatoes'], kcal: 112, protein: 2, carbs: 26, fats: 0.1, servingGrams: 130 },
  { name: 'Fries', aliases: ['french fries', 'fries'], kcal: 365, protein: 4, carbs: 48, fats: 18, servingGrams: 117 },
  { name: 'Quinoa', aliases: ['quinoa'], kcal: 222, protein: 8, carbs: 39, fats: 3.6, servingGrams: 185 },
  { name: 'Sweet corn', aliases: ['sweet corn', 'corn'], kcal: 132, protein: 5, carbs: 29, fats: 1.8, servingGrams: 165 },
  { name: 'Broccoli', aliases: ['broccoli'], kcal: 55, protein: 4, carbs: 11, fats: 0.6, servingGrams: 150 },
  { name: 'Spinach', aliases: ['spinach', 'palak'], kcal: 41, protein: 5, carbs: 7, fats: 0.5, servingGrams: 180 },
  { name: 'Salad', aliases: ['salad', 'green salad', 'garden salad'], kcal: 120, protein: 3, carbs: 8, fats: 8, servingGrams: 200 },
  { name: 'Mixed vegetables', aliases: ['mixed vegetables', 'mixed veggies', 'vegetables', 'veggies', 'stir fry'], kcal: 80, protein: 4, carbs: 14, fats: 1, servingGrams: 150 },
  { name: 'Tomato', aliases: ['tomato', 'tomatoes'], kcal: 22, protein: 1.1, carbs: 4.8, fats: 0.2, servingGrams: 120 },
  { name: 'Cucumber', aliases: ['cucumber'], kcal: 16, protein: 0.7, carbs: 4, fats: 0.1, servingGrams: 150 },
  { name: 'Carrot', aliases: ['carrot', 'carrots'], kcal: 25, protein: 0.6, carbs: 6, fats: 0.1, servingGrams: 60 },
  { name: 'Onion', aliases: ['onion', 'onions'], kcal: 44, protein: 1.2, carbs: 10, fats: 0.1, servingGrams: 110 },
  { name: 'Avocado', aliases: ['avocado', 'avocados'], kcal: 240, protein: 3, carbs: 12, fats: 22, servingGrams: 150 },
  { name: 'Cheese', aliases: ['cheese', 'cheddar', 'cheese slice', 'mozzarella'], kcal: 70, protein: 4, carbs: 1, fats: 5.5, servingGrams: 20 },
  { name: 'Butter', aliases: ['butter'], kcal: 102, protein: 0.1, carbs: 0, fats: 11.5, servingGrams: 14 },
  { name: 'Peanut butter', aliases: ['peanut butter', 'almond butter'], kcal: 94, protein: 4, carbs: 3, fats: 8, servingGrams: 16 },
  { name: 'Nuts', aliases: ['almonds', 'almond', 'cashews', 'walnuts', 'peanuts', 'mixed nuts', 'nuts'], kcal: 170, protein: 5, carbs: 6, fats: 15, servingGrams: 28 },
  { name: 'Olive oil', aliases: ['olive oil', 'cooking oil', 'oil', 'ghee'], kcal: 119, protein: 0, carbs: 0, fats: 13.5, servingGrams: 14 },
  { name: 'Pizza', aliases: ['slice of pizza', 'pizza slice', 'pizza'], kcal: 285, protein: 12, carbs: 36, fats: 10, servingGrams: 107 },
  { name: 'Burger', aliases: ['cheeseburger', 'hamburger', 'burger'], kcal: 500, protein: 25, carbs: 45, fats: 25, servingGrams: 220 },
  { name: 'Sandwich', aliases: ['sandwich', 'sandwiches'], kcal: 350, protein: 15, carbs: 40, fats: 14, servingGrams: 180 },
  { name: 'Burrito', aliases: ['burrito', 'wrap'], kcal: 500, protein: 20, carbs: 60, fats: 20, servingGrams: 300 },
  { name: 'Sushi', aliases: ['sushi', 'sushi roll'], kcal: 300, protein: 12, carbs: 45, fats: 7, servingGrams: 200 },
  { name: 'Ramen', aliases: ['ramen', 'instant noodles'], kcal: 450, protein: 18, carbs: 60, fats: 15, servingGrams: 500 },
  { name: 'Curry', aliases: ['chicken curry', 'curry'], kcal: 350, protein: 15, carbs: 25, fats: 20, servingGrams: 300 },
  { name: 'Soup', aliases: ['soup', 'tomato soup', 'chicken soup'], kcal: 180, protein: 8, carbs: 20, fats: 7, servingGrams: 300 },
  { name: 'Coffee', aliases: ['black coffee', 'americano', 'espresso', 'coffee'], kcal: 3, protein: 0, carbs: 0.5, fats: 0, servingMl: 240 },
  { name: 'Latte', aliases: ['latte', 'cappuccino', 'flat white'], kcal: 120, protein: 6, carbs: 10, fats: 6, servingMl: 300 },
  { name: 'Tea', aliases: ['green tea', 'black tea', 'tea'], kcal: 2, protein: 0, carbs: 0.5, fats: 0, servingMl: 240 },
  { name: 'Soda', aliases: ['soft drink', 'soda', 'cola', 'coke', 'pepsi'], kcal: 140, protein: 0, carbs: 39, fats: 0, servingMl: 355 },
  { name: 'Juice', aliases: ['orange juice', 'apple juice', 'fruit juice', 'juice'], kcal: 112, protein: 2, carbs: 26, fats: 0.2, servingMl: 240 },
  { name: 'Beer', aliases: ['beer'], kcal: 150, protein: 1.5, carbs: 13, fats: 0, servingMl: 355 },
  { name: 'Wine', aliases: ['wine'], kcal: 125, protein: 0, carbs: 4, fats: 0, servingMl: 150 },
  { name: 'Smoothie', aliases: ['smoothie'], kcal: 200, protein: 6, carbs: 35, fats: 4, servingMl: 300 },
  { name: 'Cereal', aliases: ['cereal'], kcal: 150, protein: 4, carbs: 32, fats: 2, servingGrams: 40 },
  { name: 'Granola', aliases: ['granola'], kcal: 200, protein: 5, carbs: 30, fats: 8, servingGrams: 50 },
  { name: 'Pancakes', aliases: ['pancakes', 'pancake'], kcal: 175, protein: 4, carbs: 28, fats: 5, servingGrams: 75 },
  { name: 'Waffle', aliases: ['waffle', 'waffles'], kcal: 220, protein: 5, carbs: 30, fats: 9, servingGrams: 75 },
  { name: 'Cookies', aliases: ['cookies', 'cookie', 'biscuits', 'biscuit'], kcal: 150, protein: 2, carbs: 20, fats: 7, servingGrams: 30 },
  { name: 'Chocolate', aliases: ['chocolate bar', 'chocolate'], kcal: 210, protein: 3, carbs: 24, fats: 12, servingGrams: 40 },
  { name: 'Cake', aliases: ['cake'], kcal: 300, protein: 4, carbs: 45, fats: 12, servingGrams: 90 },
  { name: 'Ice cream', aliases: ['ice cream'], kcal: 270, protein: 5, carbs: 31, fats: 14, servingGrams: 130 },
  { name: 'Chips', aliases: ['potato chips', 'crisps', 'chips'], kcal: 150, protein: 2, carbs: 15, fats: 9, servingGrams: 28 },
  { name: 'Popcorn', aliases: ['popcorn'], kcal: 90, protein: 3, carbs: 18, fats: 1, servingGrams: 24 },
];

const NUMBER_WORDS = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, half: 0.5, quarter: 0.25, couple: 2, dozen: 12,
};

const UNIT_WORDS = {
  g: 'g', gram: 'g', grams: 'g', kg: 'kg', kilogram: 'kg', kilograms: 'kg',
  ml: 'ml', milliliter: 'ml', milliliters: 'ml', millilitre: 'ml', millilitres: 'ml',
  l: 'l', liter: 'l', liters: 'l', litre: 'l', litres: 'l',
  cup: 'cup', cups: 'cup', slice: 'slice', slices: 'slice', piece: 'piece', pieces: 'piece',
  scoop: 'scoop', scoops: 'scoop', tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
  tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', bowl: 'bowl', bowls: 'bowl',
  serving: 'serving', servings: 'serving', can: 'can', cans: 'can', bottle: 'bottle', bottles: 'bottle',
  glass: 'glass', glasses: 'glass', handful: 'handful', handfuls: 'handful', packet: 'packet', packets: 'packet',
};

function round1(value) {
  return Math.round(value * 10) / 10;
}

function clampNumber(value, min, max, fallback = 0) {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function cleanItemName(value, fallback = 'Food item') {
  const name = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  return name || fallback;
}

function titleCase(text) {
  const cleaned = String(text).replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function normalizeItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  return rawItems
    .slice(0, MAX_ITEMS)
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const name = cleanItemName(item.name ?? item.food ?? item.item);
      const quantity = String(item.quantity ?? item.portion ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
      return {
        name,
        quantity,
        calories: round1(clampNumber(item.calories ?? item.kcal, 0, 5000)),
        protein: round1(clampNumber(item.protein, 0, 500)),
        carbs: round1(clampNumber(item.carbs, 0, 800)),
        fats: round1(clampNumber(item.fats ?? item.fat, 0, 500)),
      };
    })
    .filter(Boolean);
}

function sumItems(items) {
  return items.reduce(
    (totals, item) => ({
      calories: round1(totals.calories + item.calories),
      protein: round1(totals.protein + item.protein),
      carbs: round1(totals.carbs + item.carbs),
      fats: round1(totals.fats + item.fats),
    }),
    { calories: 0, protein: 0, carbs: 0, fats: 0 }
  );
}

/* ---------------------------- Built-in parser ---------------------------- */

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function splitSegments(text) {
  return text
    .replace(/\r/g, '\n')
    .split(/\n+|;|,|\band\b|\bplus\b|\bwith\b|\+/gi)
    .map((segment) =>
      segment
        .replace(/^(i\s+(ate|had|drank|consumed)|for\s+(breakfast|lunch|dinner|a\s+snack)|today|this\s+morning|last\s+night)\b[:\s-]*/i, '')
        .replace(/^\s*(and|also)\s+/i, '')
        .trim()
    )
    .filter(Boolean);
}

function findQuantity(segment) {
  const pattern = new RegExp(
    `(^|\\s)(\\d+(?:\\.\\d+)?|${Object.keys(NUMBER_WORDS).join('|')})\\s*(${Object.keys(UNIT_WORDS).join('|')})?(?=\\s|$)`,
    'i'
  );
  const match = segment.match(pattern);
  if (!match) return { amount: 1, unit: null, text: segment, hadQuantity: false };
  const rawAmount = match[2].toLowerCase();
  const amount = NUMBER_WORDS[rawAmount] ?? Number(rawAmount);
  const rawUnit = match[3]?.toLowerCase() ?? null;
  const unit = rawUnit ? UNIT_WORDS[rawUnit] ?? null : null;
  const consumed = `${match[1]}${match[0].slice(match[1].length)}`;
  const rest = segment.replace(consumed, ' ').replace(/\s+/g, ' ').trim();
  // A bare "a"/"an" is an article, not a real quantity.
  const isArticle = rawAmount === 'a' || rawAmount === 'an';
  return {
    amount: Number.isFinite(amount) && amount > 0 ? amount : 1,
    unit,
    text: rest || segment,
    hadQuantity: !isArticle || Boolean(unit),
    rawAmount,
    rawUnit,
  };
}

function findFoodMatches(segment) {
  const lower = ` ${segment.toLowerCase()} `;
  const matches = [];
  for (const food of FOODS) {
    let best = null;
    for (const alias of food.aliases) {
      const pattern = new RegExp(`(?:^|[^a-z])(${escapeRegExp(alias)})(?=$|[^a-z])`, 'i');
      const match = pattern.exec(lower);
      if (match) {
        const start = match.index + match[0].indexOf(match[1]);
        const end = start + match[1].length;
        if (!best || start < best.start || (start === best.start && end - start > best.end - best.start)) {
          best = { food, start, end };
        }
      }
    }
    if (best) matches.push(best);
  }
  matches.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const picked = [];
  let lastEnd = -1;
  for (const match of matches) {
    if (match.start < lastEnd) continue;
    if (picked.some((entry) => entry.food === match.food)) continue;
    picked.push(match);
    lastEnd = match.end;
  }
  return picked;
}

function multiplierFor(food, quantity) {
  const { amount, unit } = quantity;
  if (unit === 'g' && food.servingGrams) return amount / food.servingGrams;
  if (unit === 'kg' && food.servingGrams) return (amount * 1000) / food.servingGrams;
  if (unit === 'ml' && (food.servingMl || food.servingGrams)) return amount / (food.servingMl || food.servingGrams);
  if (unit === 'l' && (food.servingMl || food.servingGrams)) return (amount * 1000) / (food.servingMl || food.servingGrams);
  return amount;
}

function quantityLabel(quantity) {
  const { amount, unit, rawAmount, rawUnit, hadQuantity } = quantity;
  if (!hadQuantity) return '';
  const displayAmount = Number.isInteger(amount) ? String(amount) : String(round1(amount));
  if (rawUnit && unit) return `${displayAmount} ${rawUnit}`;
  if (unit) return `${displayAmount} ${unit}`;
  if (rawAmount === 'a' || rawAmount === 'an') return '';
  return `${displayAmount} serving${amount === 1 ? '' : 's'}`;
}

function estimateBuiltinItem(segment, food, quantity, multiplier) {
  return {
    name: food.name,
    quantity: quantityLabel(quantity),
    calories: round1(food.kcal * multiplier),
    protein: round1(food.protein * multiplier),
    carbs: round1(food.carbs * multiplier),
    fats: round1(food.fats * multiplier),
  };
}

/* Whole dishes at a typical portion, checked before the ingredient table. */
const DISHES = [
  { pattern: /\bkatsu\b/i, name: 'Chicken katsu curry with rice', kcal: 780, protein: 38, carbs: 82, fats: 32 },
  { pattern: /\b(?:[a-z]+\s+)?curry\s+(?:with|and)\s+rice\b|\brice\s+(?:with|and)\s+(?:[a-z]+\s+)?curry\b/i, name: 'Curry with rice', kcal: 560, protein: 21, carbs: 70, fats: 21 },
  { pattern: /\b(?:chicken|beef|pork|paneer|tofu|prawn|shrimp|salmon|tuna|veg(?:etable)?)\s+(?:and\s+)?rice\s+bowl\b|\brice\s+bowl\b/i, name: 'Rice bowl', kcal: 520, protein: 32, carbs: 62, fats: 14 },
  { pattern: /\bchicken\s+(?:and|with)\s+rice\b|\brice\s+(?:and|with)\s+chicken\b/i, name: 'Chicken and rice', kcal: 430, protein: 35, carbs: 48, fats: 8 },
  { pattern: /\b(?:salmon|fish)\s+(?:with|and)\s+(?:brown\s+|white\s+)?rice\b/i, name: 'Salmon with rice', kcal: 560, protein: 37, carbs: 58, fats: 20 },
  { pattern: /\b(?:burger|cheeseburger|hamburger)\s+(?:and|with)\s+fries\b/i, name: 'Burger and fries', kcal: 865, protein: 29, carbs: 93, fats: 43 },
  { pattern: /\bfish\s+(?:and|with)\s+chips\b/i, name: 'Fish and chips', kcal: 840, protein: 35, carbs: 80, fats: 42 },
  { pattern: /\b(?:spaghetti|pasta)\s+(?:bolognese|with\s+meat\s+sauce)\b|\bbolognese\b/i, name: 'Pasta bolognese', kcal: 560, protein: 28, carbs: 70, fats: 18 },
  { pattern: /\b(?:chicken|prawn)\s+(?:pasta|noodles)\b|\bpasta\s+(?:with|and)\s+chicken\b/i, name: 'Chicken pasta', kcal: 540, protein: 38, carbs: 66, fats: 13 },
  { pattern: /\bavocado\s+(?:toast|on\s+toast)\b/i, name: 'Avocado toast', kcal: 350, protein: 10, carbs: 34, fats: 20 },
  { pattern: /\b(?:dal|daal|lentils)\s+(?:with|and)\s+(?:rice|roti|chapati)\b|\b(?:rice|roti)\s+(?:with|and)\s+(?:dal|daal)\b/i, name: 'Dal with rice', kcal: 435, protein: 22, carbs: 85, fats: 1.5 },
  { pattern: /\bbiryani\b|\bbiriyani\b/i, name: 'Biryani', kcal: 550, protein: 24, carbs: 65, fats: 22 },
  { pattern: /\bchicken\s+(?:salad|caesar)\b|\bsalad\s+(?:with|and)\s+chicken\b/i, name: 'Chicken salad', kcal: 350, protein: 32, carbs: 10, fats: 20 },
  { pattern: /\bchicken\s+wrap\b|\bwrap\b|\bburrito\b/i, name: 'Chicken wrap', kcal: 450, protein: 30, carbs: 42, fats: 18 },
  { pattern: /\bbeans?\s+(?:on|and)\s+toast\b/i, name: 'Beans on toast', kcal: 430, protein: 20, carbs: 62, fats: 11 },
  { pattern: /\bprotein\s+shake\s+(?:with|and)\s+milk\b/i, name: 'Protein shake with milk', kcal: 270, protein: 32, carbs: 15, fats: 5.5 },
  { pattern: /\b(?:oats|oatmeal|porridge)\s+(?:with|and)\s+banana\b/i, name: 'Oats with banana', kcal: 255, protein: 6.3, carbs: 54, fats: 3.4 },
  { pattern: /\bsoup\s+(?:and|with)\s+(?:bread|toast|a\s+roll)\b/i, name: 'Soup with bread', kcal: 260, protein: 11, carbs: 35, fats: 8 },
];

function countFromWord(raw) {
  const key = String(raw ?? '').toLowerCase();
  if (Object.prototype.hasOwnProperty.call(NUMBER_WORDS, key)) return NUMBER_WORDS[key];
  const value = Number(key);
  return Number.isFinite(value) && value > 0 ? value : NaN;
}

// Eggs on toast is a classic whole plate: count the eggs, the bread slices and the butter.
function estimateEggsOnToast(text) {
  if (!/\b(?:toast|sourdough|bread)\b/i.test(text)) return null;
  let eggCount = NaN;
  const countedEggs = text.match(/\b(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|half|a\s+couple)\s+(?:scrambled\s+|fried\s+|poached\s+|boiled\s+)?eggs?\b/i);
  if (countedEggs) eggCount = countFromWord(countedEggs[1].replace(/^a\s+/i, ''));
  else if (/\beggs?\b/i.test(text)) eggCount = 2;
  if (!Number.isFinite(eggCount)) return null;
  let sliceCount = NaN;
  const countedSlices = text.match(/\b(\d+|one|two|three|four|five|six)\s+(?:slices?|pieces?)\s+(?:of\s+)?(?:sourdough|toast|bread)\b/i);
  if (countedSlices) sliceCount = countFromWord(countedSlices[1]);
  if (!Number.isFinite(sliceCount)) sliceCount = 2;
  const calories = round1(eggCount * 72 + sliceCount * 95 + 40);
  const protein = round1(eggCount * 6.3 + sliceCount * 3.5 + 0.1);
  const carbs = round1(eggCount * 0.4 + sliceCount * 17);
  const fats = round1(eggCount * 5 + sliceCount * 1.2 + 4.5);
  return {
    name: titleCase(text).slice(0, 80) || 'Eggs on toast',
    quantity: '1 plate',
    calories,
    protein,
    carbs,
    fats,
  };
}

export function estimateBuiltin(text) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return { items: [], totals: sumItems([]) };

  // 1. Whole-dish patterns first, so a meal is not broken into tiny raw parts.
  const eggs = estimateEggsOnToast(clean);
  if (eggs) return { items: [eggs], totals: sumItems([eggs]) };
  const dish = DISHES.find((entry) => entry.pattern.test(clean));
  if (dish) {
    const item = {
      name: dish.name,
      quantity: '1 serving',
      calories: dish.kcal,
      protein: dish.protein,
      carbs: dish.carbs,
      fats: dish.fats,
    };
    return { items: [item], totals: sumItems([item]) };
  }

  // 2. Ingredient fallback: estimate each part, then combine it into one whole-dish entry.
  const parts = [];
  const segments = splitSegments(clean);
  for (const segment of segments) {
    if (!segment) continue;
    const quantity = findQuantity(segment);
    const matches = findFoodMatches(quantity.text);
    if (matches.length === 0) {
      const fallbackMultiplier = Math.min(4, Math.max(0.5, quantity.amount));
      parts.push({
        name: titleCase(segment).slice(0, 60),
        quantity: quantityLabel(quantity),
        calories: round1(190 * fallbackMultiplier),
        protein: round1(8 * fallbackMultiplier),
        carbs: round1(23 * fallbackMultiplier),
        fats: round1(7 * fallbackMultiplier),
      });
    } else {
      matches.forEach((match, index) => {
        const multiplier = index === 0 ? multiplierFor(match.food, quantity) : 1;
        parts.push(estimateBuiltinItem(segment, match.food, index === 0 ? quantity : { ...quantity, hadQuantity: false }, multiplier));
      });
    }
    if (parts.length >= MAX_ITEMS) break;
  }
  if (parts.length === 0) return { items: [], totals: sumItems([]) };
  const totals = sumItems(parts);
  const combined = {
    name: titleCase(clean).slice(0, 80) || 'Meal',
    quantity: parts.length === 1 ? parts[0].quantity || '' : '',
    calories: totals.calories,
    protein: totals.protein,
    carbs: totals.carbs,
    fats: totals.fats,
  };
  return { items: [combined], totals: sumItems([combined]) };
}

/* ------------------------------ AI provider ------------------------------ */

export function getAiConfig() {
  const apiKey = process.env.BASETEN_API_KEY || process.env.AI_API_KEY || '';
  if (!apiKey) return null;
  let apiUrl = process.env.BASETEN_API_URL || process.env.AI_API_URL || BASETEN_URL;
  apiUrl = apiUrl.trim();
  if (apiUrl.endsWith('/')) apiUrl = apiUrl.slice(0, -1);
  if (apiUrl.endsWith('/v1')) apiUrl = `${apiUrl}/chat/completions`;
  else if (!apiUrl.endsWith('/chat/completions')) apiUrl = `${apiUrl}/v1/chat/completions`;
  const model = process.env.BASETEN_MODEL_ID || process.env.AI_MODEL || DEFAULT_MODEL;
  return { apiKey, apiUrl, model };
}

function parseModelJson(content) {
  if (typeof content !== 'string') return null;
  let text = content.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

async function callAiModel(text, config) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(config.apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.1,
        max_tokens: 1200,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: text },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`AI model returned ${response.status}${detail ? `: ${detail.slice(0, 180)}` : ''}`);
    }
    const payload = await response.json();
    const content = payload?.choices?.[0]?.message?.content;
    const parsed = parseModelJson(content);
    let rawItems = Array.isArray(parsed?.items) ? parsed.items : [];
    // A single whole-dish reply has the macros at the top level.
    if (rawItems.length === 0 && parsed && (parsed.calories !== undefined || parsed.kcal !== undefined)) {
      rawItems = [parsed];
    }
    const items = normalizeItems(rawItems);
    if (items.length === 0) throw new Error('AI model returned no usable food estimate.');
    return items;
  } finally {
    clearTimeout(timeout);
  }
}

export async function estimateNutrition(text) {
  const cleanText = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 1000);
  if (!cleanText) throw new Error('Describe what you ate first.');
  const config = getAiConfig();
  if (config) {
    try {
      const items = await callAiModel(cleanText, config);
      return { items, totals: sumItems(items), engine: 'ai', model: config.model, notice: null };
    } catch (error) {
      const fallback = estimateBuiltin(cleanText);
      return {
        ...fallback,
        engine: 'builtin',
        model: null,
        notice: 'The AI model could not be reached. The built-in estimator estimated this dish. Edit the numbers if needed.',
      };
    }
  }
  const fallback = estimateBuiltin(cleanText);
  return {
    ...fallback,
    engine: 'builtin',
    model: null,
    notice:
      fallback.items.length === 0
        ? 'No food was found. Try a simple dish description, like "chicken katsu curry with rice".'
        : null,
  };
}

export function aiConfigured() {
  return Boolean(getAiConfig());
}
