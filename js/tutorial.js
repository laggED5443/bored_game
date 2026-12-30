// Guided first game. Each step either waits for Next, or for one specific move.
export const tutorialGame = { // fixed hands and goals so the lesson always lines up
  hands: [[0, 24, 14, 28], [12, 6, 40, 25]], goals: [3, 0, 5, 6], seed: 11,
};
export const STEPS = [
  { title: 'Welcome to the shore', text: 'You have four moons, six turns each, to build the liveliest shoreline. Highest score wins. On a turn you do one thing: settle a creature, or work a zone.' },
  { at: '#shore', title: 'Three zones, one waterline', text: 'The Splash line gives food, the Kelp bed raises young, and the Drop-off gives cards. The gold outline and the water’s edge show where the tide is now.' },
  { at: '#tide', title: 'Read the tide', text: 'The tide moves after every round, always in the same order. In its zone, settling costs 1 less food and working gives 1 extra. This strip shows where it goes next.' },
  { at: '#hand', title: 'Settle your first creature', text: 'Choose Shore crab in your hand, then the glowing pool on the Splash line. It costs 1 scraps, but the tide is there, so it’s free.', want: a => a.do === 'settle' && a.id === 0 && a.zone === 0 },
  { at: '#zones .zone:nth-child(2)', title: 'Follow the tide to the Kelp bed', text: 'Your rival took a turn, then the tide moved. Press Nurture to raise young. Kelp gives 2, plus 1 for the tide, and your crab has room for all 3. Each is worth a point.', want: a => a.do === 'work' && a.zone === 1 },
  { at: '#zones .zone:nth-child(3)', title: 'Draw some cards', text: 'Now the tide is in the Drop-off. Press Survey, then take each card from the three face up or from the deck.', want: a => a.do === 'work' && a.zone === 2 },
  { at: '#zones .zone:nth-child(1)', title: 'Set off a power', text: 'Working a zone also runs every “When worked” power there, left to right. Press Forage: you take food from the driftline, on the sand above the board, then your crab finds scraps by itself. More creatures means bigger turns.', want: a => a.do === 'work' && a.zone === 0 },
  { at: '#players', title: 'Watch the table', text: 'Everyone’s shore is always here. The big board zooms to whoever is playing. Press any small shore to look closer, and the button above the big board to go back.' },
  { at: '#goalbar', title: 'Aim for something', text: 'This bar shows the goal for this moon, who leads, and the points each player would get now. Later moons pay more, and finished moons list who placed where. Your secret note scores once, at the very end.' },
  { at: '#hand', title: 'The rest is yours', text: 'Creatures get costlier as a zone fills: the third needs 1 extra food and the fourth needs 2. If you lack a food, any 2 others replace it. Finish this game at your own pace. The Rules card is always at the top.', last: true },
];
