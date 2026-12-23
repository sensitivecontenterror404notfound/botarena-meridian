// Bot interface: a bot is a function (visibleState) => integer bid, or null to pass.
// visibleState = { orderIndex, size, ceiling, costPerUnit, cost, capacityLeft,
//   ordersLeft, seat, playing, seed, myScore, opponentCapacityLeft }
// A bid is valid only above cost, at or below the ceiling, with capacity left.
export function defineBot(name, description, bidFunction) {
  return { name, description, bid: bidFunction };
}
export function clampBid(state, wanted) {
  const lowest = state.cost + 1;
  if (state.capacityLeft < state.size || lowest > state.ceiling) return null;
  return Math.max(lowest, Math.min(state.ceiling, Math.round(wanted)));
}
export const BOT_INTERFACE_EXAMPLE =
`export const myBot = defineBot("MyBot", "Bids cost + 4", (state) => {
  if (state.capacityLeft < state.size) return null; // pass
  return clampBid(state, state.cost + 4);
});`;
