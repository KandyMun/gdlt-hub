// The game rules live with the Cloud Functions, because only what sits inside
// `functions/` gets deployed there. The website reads the very same file, so
// prices and odds can never differ between the two.
export * from '../../../functions/src/cards/rules'
export * from '../../../functions/src/cards/packRules'
export * from '../../../functions/src/cards/boosts'
