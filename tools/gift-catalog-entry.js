import { CLOTHES, CROPS, FRUITS, DECOR } from '../js/data.js';
import { PANTRY, RECIPES, dishKey } from '../js/shared/homestead.js';
const view = (items) => items.map(({ id, name }) => ({ id, name }));
const qualityNames = { normal: '家常', tasty: '可口', fine: '精致' };
const dishes = RECIPES.flatMap(recipe => (recipe.milkOption ? ['plain', 'milky'] : ['plain']).flatMap(variant => Object.entries(qualityNames).map(([quality, label]) => ({ id: dishKey(recipe.id, quality, variant), name: `${recipe.name} · ${label}${variant === 'milky' ? ' · 奶香' : ''}` }))));
console.log(JSON.stringify({ schema: 1, owned: view(CLOTHES), seeds: view(CROPS), crops: view([...CROPS, ...FRUITS]), decor: view(DECOR), pantry: view(Object.values(PANTRY)), dishes }, null, 2));
