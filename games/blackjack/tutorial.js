// A practice hand with fixed cards and no Quantabucks. want: the move the step waits for.
const R = { T: 8, 6: 4, 5: 3, 7: 5, 9: 7 };
// Dealt to you, the dealer, you, the dealer, then drawn in order.
export const practiceShoe = () => [[R[7], 0], [R.T, 3], [R[5], 2], [R[6], 1], [R[6], 3], [R[9], 0]].map(([r, s]) => s * 13 + r).reverse();
export const COACH = [
  { title: 'Get closer to 21 than the dealer', text: 'Number cards count as their number. J, Q and K count 10. An ace counts 11, or 1 if 11 would take you over. Your 7 and 5 make 12.' },
  { title: 'Your 12 is weak', text: 'The dealer shows a 10. Press Hit to take another card. Going over 21 is a bust, and loses at once.', want: 'hit' },
  { title: 'Now you have 18', text: 'Another card would probably take you over. Press Stand to stop here.', want: 'stand' },
  { title: 'The dealer had 16', text: 'The dealer must draw until it has 17 or more, then always holds. The 9 made 25, a bust, so you win as much as you bet.' },
];
