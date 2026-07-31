// Unique, easily-recognizable prefix for data created by a test run, so leftover
// rows (if a test crashes mid-way) can be spotted and cleaned up by hand.
function uniqueTag() {
  return `PWTEST_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

module.exports = { uniqueTag };
