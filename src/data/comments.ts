// Things customers say. Comments are diagnostics with jokes: each key is triggered by an actual cause,
// so the player learns what is going wrong from the line itself. Keep lines short (they show on a phone).

export type CommentKey =
  | 'slow' // waited past the happy window
  | 'angry' // close to walking out
  | 'walkout' // gave up
  | 'outOfStock' // waiting and their item is nowhere ready
  | 'dirty' // sat down while other tables are dirty
  | 'noBusboy' // dirty tables and no busboy on staff
  | 'praise'; // served while happy

export const COMMENTS: Record<CommentKey, string[]> = {
  slow: [
    "I've aged a year waiting for this.",
    'Is the chef on holiday?',
    'Any day now…',
    'I could have grown the oranges myself by now.',
    'Hello? Anyone back there?',
  ],
  angry: [
    'This is ridiculous!',
    "I'm writing a review. A long one.",
    'Last chance, kitchen.',
    "My grandmother's tortoise serves faster.",
  ],
  walkout: [
    "I'm going across the street.",
    'Never again!',
    'Enjoy your empty shop.',
    "Don't wait up.",
  ],
  outOfStock: [
    'You do HAVE that, right?',
    'Is it still being invented?',
    'The menu says you sell this…',
  ],
  dirty: [
    "Is that… yesterday's plate?",
    "Someone's crumbs are on my seat.",
    'Lovely. A dirty table. Very rustic.',
    'Do I get a discount for cleaning?',
  ],
  noBusboy: [
    'No busboy? Bold choice.',
    'Who clears the tables here? Nobody?',
    'Hire someone to wipe tables, maybe?',
  ],
  praise: [
    'Best in town! 😋',
    'Wow, that was fast!',
    "I'm telling all my friends.",
    'Five stars, no notes.',
    'Delicious!',
  ],
};
