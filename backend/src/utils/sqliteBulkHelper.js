'use strict';

/**
 * High-Speed SQLite Parameterized Bulk Persistence Helpers
 *
 * Replaces hundreds/thousands of sequential Prisma `.upsert()` / `.create()` round-trips
 * with multi-row `INSERT INTO ... VALUES (...), (...) ON CONFLICT (...) DO UPDATE SET ...`
 * statements executed inside a single SQLite transaction.
 */

const SQLITE_MAX_PARAMS = 900; // Safe below SQLite's bind variable limit across all builds

/**
 * Normalize JS Date / ISO string / number / null into SQLite integer epoch ms (Prisma format).
 * @param {Date|number|string|null|undefined} val
 * @returns {number|null}
 */
function toSqlDateMs(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'bigint') {
    const n = Number(val);
    return Number.isFinite(n) ? Math.trunc(n) : null;
  }
  if (val instanceof Date) {
    const t = val.getTime();
    return Number.isFinite(t) ? t : null;
  }
  if (typeof val === 'number') {
    return Number.isFinite(val) ? Math.trunc(val) : null;
  }
  const d = new Date(val);
  const t = d.getTime();
  return Number.isFinite(t) ? t : null;
}

/**
 * Normalize a single column parameter for SQLite raw execution.
 */
function toSqlParam(val) {
  if (val === undefined || val === null) return null;
  if (typeof val === 'bigint') {
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
  }
  if (val instanceof Date) {
    const t = val.getTime();
    return Number.isFinite(t) ? t : null;
  }
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  return val;
}

/**
 * Split an array into fixed-size chunks.
 * @template T
 * @param {T[]} arr
 * @param {number} size
 * @returns {T[][]}
 */
function chunkArray(arr, size) {
  if (!Array.isArray(arr) || arr.length === 0) return [];
  const out = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

/**
 * Execute multi-row SQLite INSERT ... ON CONFLICT (...) DO UPDATE / DO NOTHING in chunks
 * within a single transaction (unless caller passes an active `tx`).
 *
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {Object} opts
 * @param {string} opts.table - Exact SQLite table name
 * @param {string[]} opts.columns - Column names to insert
 * @param {string[]} [opts.conflictColumns] - Conflict target column(s)
 * @param {string[]} [opts.updateColumns] - Columns to overwrite on conflict
 * @param {boolean} [opts.doNothingOnConflict=false] - Use ON CONFLICT DO NOTHING
 * @param {Array<Object|Array>} opts.rows - Row objects keyed by column names (or ordered value arrays)
 * @param {boolean} [opts.inTransaction=false] - True if `prisma` is already a transaction client
 * @returns {Promise<number>} Total affected row operations
 */
async function bulkUpsert(prisma, {
  table,
  columns,
  conflictColumns = [],
  updateColumns = [],
  doNothingOnConflict = false,
  rows,
  inTransaction = false
}) {
  if (!rows || rows.length === 0) return 0;

  const colList = columns.map(c => `"${c}"`).join(', ');
  const singleRowPlaceholders = `(${columns.map(() => '?').join(', ')})`;

  let conflictClause = '';
  if (conflictColumns.length > 0) {
    const target = conflictColumns.map(c => `"${c}"`).join(', ');
    if (doNothingOnConflict || updateColumns.length === 0) {
      conflictClause = ` ON CONFLICT(${target}) DO NOTHING`;
    } else {
      const updates = updateColumns.map(c => `"${c}" = excluded."${c}"`).join(', ');
      conflictClause = ` ON CONFLICT(${target}) DO UPDATE SET ${updates}`;
    }
  }

  const rowsPerBatch = Math.max(1, Math.min(200, Math.floor(SQLITE_MAX_PARAMS / columns.length)));
  const batches = chunkArray(rows, rowsPerBatch);

  const runBatches = async (client) => {
    let total = 0;
    for (const batch of batches) {
      const valuesClause = batch.map(() => singleRowPlaceholders).join(', ');
      const sql = `INSERT INTO "${table}" (${colList}) VALUES ${valuesClause}${conflictClause}`;
      const params = [];
      for (const r of batch) {
        if (Array.isArray(r)) {
          for (let i = 0; i < columns.length; i++) params.push(toSqlParam(r[i]));
        } else {
          for (let i = 0; i < columns.length; i++) params.push(toSqlParam(r[columns[i]]));
        }
      }
      const affected = await client.$executeRawUnsafe(sql, ...params);
      total += typeof affected === 'number' ? affected : batch.length;
    }
    return total;
  };

  if (inTransaction || typeof prisma.$transaction !== 'function') {
    return await runBatches(prisma);
  }
  return await prisma.$transaction(async (tx) => await runBatches(tx), { timeout: 60000 });
}

/**
 * Execute multi-row SQLite INSERT [OR IGNORE] in chunks inside a single transaction.
 */
async function bulkInsert(prisma, {
  table,
  columns,
  rows,
  ignoreDuplicates = false,
  inTransaction = false
}) {
  if (!rows || rows.length === 0) return 0;

  const colList = columns.map(c => `"${c}"`).join(', ');
  const singleRowPlaceholders = `(${columns.map(() => '?').join(', ')})`;
  const prefix = ignoreDuplicates ? 'INSERT OR IGNORE INTO' : 'INSERT INTO';
  const rowsPerBatch = Math.max(1, Math.min(200, Math.floor(SQLITE_MAX_PARAMS / columns.length)));
  const batches = chunkArray(rows, rowsPerBatch);

  const runBatches = async (client) => {
    let total = 0;
    for (const batch of batches) {
      const valuesClause = batch.map(() => singleRowPlaceholders).join(', ');
      const sql = `${prefix} "${table}" (${colList}) VALUES ${valuesClause}`;
      const params = [];
      for (const r of batch) {
        if (Array.isArray(r)) {
          for (let i = 0; i < columns.length; i++) params.push(toSqlParam(r[i]));
        } else {
          for (let i = 0; i < columns.length; i++) params.push(toSqlParam(r[columns[i]]));
        }
      }
      const affected = await client.$executeRawUnsafe(sql, ...params);
      total += typeof affected === 'number' ? affected : batch.length;
    }
    return total;
  };

  if (inTransaction || typeof prisma.$transaction !== 'function') {
    return await runBatches(prisma);
  }
  return await prisma.$transaction(async (tx) => await runBatches(tx), { timeout: 60000 });
}

module.exports = {
  SQLITE_MAX_PARAMS,
  toSqlDateMs,
  toSqlParam,
  chunkArray,
  bulkUpsert,
  bulkInsert
};
