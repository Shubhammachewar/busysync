/**
 * Dynamic Financial Year helpers (Indian April-March fiscal calendar).
 * Eliminates hardcoded 'FY 2025-2026', '2025-04-01', 'db12026.bds', etc.
 */

function getCurrentIndianFy(referenceDate = new Date()) {
  const now = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-indexed (0 = Jan, 3 = Apr)
  const fyStartYear = month >= 3 ? year : year - 1;
  const fyEndYear = fyStartYear + 1;
  const endShort = String(fyEndYear).slice(-2);

  return {
    startYear: fyStartYear,
    endYear: fyEndYear,
    label: `FY ${fyStartYear}-${endShort}`,
    fullLabel: `FY ${fyStartYear}-${fyEndYear}`,
    bdsFolderName: `FY 1${fyStartYear}`,
    bdsFileName: `db1${fyStartYear}.bds`,
    startDateStr: `${fyStartYear}-04-01`,
    endDateStr: `${fyEndYear}-03-31`,
    startDate: new Date(`${fyStartYear}-04-01T00:00:00.000Z`),
    endDate: new Date(`${fyEndYear}-03-31T23:59:59.999Z`)
  };
}

function getPreviousIndianFy(referenceDate = new Date()) {
  const cur = getCurrentIndianFy(referenceDate);
  return getCurrentIndianFy(new Date(`${cur.startYear - 1}-04-15T00:00:00.000Z`));
}

function getNextYearsDateStr(years = 1, referenceDate = new Date()) {
  const d = referenceDate instanceof Date ? new Date(referenceDate.getTime()) : new Date(referenceDate);
  d.setFullYear(d.getFullYear() + Number(years || 1));
  return d.toISOString().slice(0, 10);
}

module.exports = {
  getCurrentIndianFy,
  getPreviousIndianFy,
  getNextYearsDateStr
};
