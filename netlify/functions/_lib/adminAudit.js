async function writeAdminAudit(supabase, { action, actor = 'admin', metadata = {} }) {
  const safeMetadata = { ...metadata };
  delete safeMetadata.pin;
  delete safeMetadata.accessCode;
  delete safeMetadata.facilitatorAccessCode;
  delete safeMetadata.familyAccessCode;
  delete safeMetadata.passcode;

  console.info('[SECURITY_AUDIT]', {
    event: action,
    actor,
    programCode: safeMetadata.programCode || null,
    participantId: safeMetadata.participantId || null,
  });

  if (!supabase) return;

  const isolatedInsert = await supabase.from('admin_audit_events').insert({
    actor,
    action,
    metadata: safeMetadata,
  });
  if (!isolatedInsert.error) return;

  await supabase.from('integration_logs').insert({
    source: 'admin',
    event_type: action,
    payload: { actor, ...safeMetadata },
  });
}

module.exports = {
  writeAdminAudit,
};
