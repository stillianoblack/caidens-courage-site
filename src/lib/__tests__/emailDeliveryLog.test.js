const { claimFailedDelivery, createDeliveryAttempt } = require('../../../netlify/functions/_lib/emailDeliveryLog');

describe('email delivery log', () => {
  test('treats a repeated delivery event key as an existing send', async () => {
    const supabase = {
      from: () => ({
        insert: () => ({
          select: () => ({
            maybeSingle: async () => ({ data: null, error: { code: '23505', message: 'duplicate key value' } }),
          }),
        }),
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { id: 'log-1', status: 'sent', provider_message_id: 'msg-old', retry_eligible: false },
              error: null,
            }),
          }),
        }),
      }),
    };

    const result = await createDeliveryAttempt(supabase, {
      recipientEmail: 'parent@example.com',
      deliveryEventKey: 'pilot-program:program-1:parent-welcome',
      correlationId: 'correlation-1',
    });

    expect(result).toMatchObject({
      duplicate: true,
      existing: { id: 'log-1', status: 'sent' },
    });
  });

  test('claims only a failed welcome row for one retry', async () => {
    const updates = [];
    const supabase = {
      from: () => ({
        update: (patch) => ({
          eq: (column, value) => ({
            eq: (statusColumn, status) => ({
              select: () => ({
                maybeSingle: async () => {
                  updates.push({ column, value, statusColumn, status, patch });
                  return status === 'failed'
                    ? { data: { id: value }, error: null }
                    : { data: null, error: null };
                },
              }),
            }),
          }),
        }),
      }),
    };

    const claimed = await claimFailedDelivery(supabase, 'log-failed');
    const missed = await claimFailedDelivery(supabase, '');

    expect(claimed).toEqual({ claimed: true, id: 'log-failed' });
    expect(updates[0]).toMatchObject({ column: 'id', value: 'log-failed', status: 'failed' });
    expect(JSON.stringify(updates[0].patch)).not.toMatch(/FAM-|FAC-|password/);
    expect(missed).toEqual({ claimed: false });
  });
});
