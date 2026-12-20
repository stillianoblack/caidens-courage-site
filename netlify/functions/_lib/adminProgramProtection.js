const LEVELS = new Set(['testing', 'internal', 'pilot', 'production']);
const BLOCKED = 'This program is protected. Change protection level before making destructive changes.';

function normalizeLevel(value) {
  const normalized = String(value || '').trim().toLowerCase();
  return LEVELS.has(normalized) ? normalized : 'testing';
}

function protectionDecision(program, action) {
  const level = normalizeLevel(program?.protection_level);
  const capabilities = {
    testing: { archive: true, delete: true },
    internal: { archive: true, delete: false },
    pilot: { archive: true, delete: false },
    production: { archive: false, delete: false },
  }[level];
  if (action === 'archive') {
    return { allowed: capabilities.archive, message: capabilities.archive ? null : BLOCKED };
  }
  if (action === 'delete') {
    return { allowed: capabilities.delete, message: capabilities.delete ? null : BLOCKED };
  }
  return { allowed: true, message: null };
}

module.exports = {
  protectionDecision,
};
