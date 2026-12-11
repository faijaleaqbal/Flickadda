import { ALL_MEDIA_ITEMS } from '../src/data/catalog.ts';
const round = ALL_MEDIA_ITEMS.filter((i) => i.voteCount > 100 && i.voteCount % 100 === 0);
console.log('multiples-of-100', round.length);
for (const i of round) console.log(`${i.type}:${i.id} ${i.title} votes=${i.voteCount} rating=${i.rating}`);
const million = ALL_MEDIA_ITEMS.filter((i) => i.voteCount >= 1_000_000);
console.log('million+', million.map((i) => `${i.title}=${i.voteCount}`));
