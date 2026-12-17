/**
 * Frontend dynamic Indian Financial Year helpers.
 */
export function getCurrentIndianFy(referenceDate = new Date()) {
  const now = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  const year = now.getFullYear();
  const month = now.getMonth();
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
    endDateStr: `${fyEndYear}-03-31`
  };
}

export function getFutureDateStr(years = 1, referenceDate = new Date()) {
  const d = referenceDate instanceof Date ? new Date(referenceDate.getTime()) : new Date(referenceDate);
  d.setFullYear(d.getFullYear() + Number(years || 1));
  return d.toISOString().slice(0, 10);
}

/**
 * Returns the active Financial Year ID consistently across tabs (sessionStorage first, then localStorage).
 */
export function getSelectedFyId() {
  if (typeof window === 'undefined') return 'all';
  return window.sessionStorage?.getItem('selectedFyId') || window.localStorage?.getItem('selectedFyId') || 'all';
}
