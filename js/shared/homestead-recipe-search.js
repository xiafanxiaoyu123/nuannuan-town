// 按实际用料检索。可选鲜奶仅在奶香版本中算作用料，描述里的食物名字不参与缺料计算。
import { catalogTerms, catalogText, matchesCatalog } from './catalog-search.js';
import { RECIPES, recipeUnlock, recipeCost } from './homestead.js';

const CATEGORY = { dessert: '甜点 甜品', drink: '饮料 饮品', soup: '汤品', breakfast: '早餐 早饭' };
const ALIASES = { cheese: '芝士 起司', milk: '鲜奶', goat_milk: '羊奶', peach: '桃子', radish: '萝卜' };

function matchesRecipe(recipe, variant, words, name) {
  if (!words.length) return true;
  const need = recipeCost(recipe, variant).map(([id]) => name(id) + ' ' + (ALIASES[id] || ''));
  const fields = [recipe.name, ...need, CATEGORY[recipe.category], ...recipe.tags, recipe.desc];
  return matchesCatalog(catalogText(fields.join(' ')), words);
}

function matchesFilter(filter, row) {
  switch (filter) {
    case 'ready': return row.unlocked && !row.missing.length;
    case 'one': return row.unlocked && row.missing.length === 1;
    case 'favorite': return row.favorite;
    case 'order': return row.requested;
    default: return true;
  }
}

function recipeRank(row) {
  if (row.tracking) return -1;
  if (!row.unlocked) return 99;
  return row.missing.length * 2 + (row.requested ? 0 : 1);
}

export function kitchenRecipes(state, { query, filter, orders, variantFor, missingFor, name }) {
  const words = catalogTerms(query);
  const home = state.homestead;
  const rows = [];
  for (const recipe of RECIPES) {
    const variant = variantFor(recipe);
    if (!matchesRecipe(recipe, variant, words, name)) continue;
    const row = {
      recipe, variant, unlocked: recipeUnlock(state, recipe.id).ok,
      tracking: home.prep?.recipe === recipe.id, favorite: home.favorites.includes(recipe.id),
      requested: orders.some(order => !order.done && order.recipe === recipe.id),
      missing: missingFor(recipe, variant),
    };
    if (matchesFilter(filter, row)) rows.push(row);
  }
  return rows.sort((a, b) => recipeRank(a) - recipeRank(b));
}
