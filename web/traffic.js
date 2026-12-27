(() => {
  'use strict';

  function hasFields(value, fields) {
    return (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).length === fields.length &&
      fields.every((key) => Object.hasOwn(value, key))
    );
  }

  function timestamp(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) {
      return NaN;
    }
    const time = Date.parse(value);
    // Reject invalid calendar dates and 24:00, which Date.parse can normalize.
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 19) !== value.slice(0, 19))
      return NaN;
    return time;
  }

  // One local snapshot, with a single UTC interval and category shared by all rows.
  globalThis.parseTraffic = function parseTraffic(text, knownCodes) {
    if (typeof text !== 'string' || text.length > 65536) {
      throw new Error('Choose a JSON file of at most 64 KiB.');
    }
    let snapshot;
    try {
      snapshot = JSON.parse(text);
    } catch {
      throw new Error('The file must contain valid JSON.');
    }
    if (!hasFields(snapshot, ['start', 'end', 'rule', 'rows'])) {
      throw new Error('Include only start, end, rule and rows.');
    }
    const { start, end, rule, rows } = snapshot;
    if (!(timestamp(start) < timestamp(end))) {
      throw new Error('Use UTC timestamps with seconds and a final Z. End must follow start.');
    }
    if (typeof rule !== 'string' || rule.length > 48 || !/^[A-Za-z]+(?: [A-Za-z]+)*$/.test(rule)) {
      throw new Error('Use a short rule category with letters and spaces only, up to 48 characters.');
    }
    if (!Array.isArray(rows) || !rows.length || rows.length > knownCodes.size) {
      throw new Error('Include at least one country and at most one row per country.');
    }

    // JSON.parse silently merges repeated fields and may round tiny fractions
    // to integers. Remove quoted strings to check the original field and number tokens.
    const tokens = text.replace(/"(?:[^"\\]|\\.)*"/g, '');
    if ((tokens.match(/:/g) || []).length !== 4 + 3 * rows.length) {
      throw new Error('Each field must occur exactly once. Include country totals only.');
    }
    if (/[.eE-]/.test(tokens)) throw new Error('Write counts as nonnegative whole numbers.');

    const seen = new Set();
    let total = 0;
    for (const row of rows) {
      if (!hasFields(row, ['id', 'requests', 'flagged'])) {
        throw new Error('Each row must contain only id, requests and flagged.');
      }
      const { id, requests, flagged } = row;
      if (typeof id !== 'string' || !/^[A-Z]{3}$/.test(id) || !knownCodes.has(id)) {
        throw new Error('Use a supported three-letter uppercase country code.');
      }
      if (seen.has(id)) throw new Error('Combine duplicate country rows before importing.');
      seen.add(id);
      if (
        !Number.isSafeInteger(requests) ||
        !Number.isSafeInteger(flagged) ||
        requests < 0 ||
        flagged < 0 ||
        flagged > requests
      ) {
        throw new Error('Counts must be nonnegative integers. Flagged cannot exceed requests.');
      }
      total += requests;
      if (!Number.isSafeInteger(total)) throw new Error('The request total is too large.');
    }
    return snapshot;
  };
})();
